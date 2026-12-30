from decimal import Decimal, ROUND_HALF_UP

from django.db import IntegrityError, transaction
from django.http import JsonResponse

from django.views.decorators.http import (
    require_GET,
    require_http_methods
)

from database import fetch_one, fetch_all
from views import error
from farm_views import get_farm_user

from crop_history_views import (
    get_plot,
    get_cycle,
    is_active
)

from nutrient_views import calculate_inputs

from removal_views import (
    calculate_removal,
    get_removal_cycle
)


NUTRIENT_FIELDS = {
    "N": "nitrogen",
    "P": "phosphorus",
    "K": "potassium"
}

MAX_BUDGET_VALUE = Decimal("9999999999.9999")


def round_mass(value):

    if value is None:
        return None

    return value.quantize(
        Decimal("0.0001"),
        rounding=ROUND_HALF_UP
    )


# Reusable nutrient budget calculation.

def calculate_budget(cycle):

    inputs = calculate_inputs(
        cycle["cycle_id"]
    )

    removal = calculate_removal(
        cycle["cycle_id"],
        cycle["crop_id"]
    )

    nutrients = {}

    for code, field in NUTRIENT_FIELDS.items():

        estimated_input = round_mass(
            inputs["totals_kg"][field]
        )

        removal_data = removal["nutrients"][code]

        estimated_removal = round_mass(
            removal_data["estimated_removal_kg"]
        )

        balance = None

        if (
            estimated_input is None
            or estimated_removal is None
        ):

            status = "incomplete"

        else:

            balance = estimated_input - estimated_removal

            if (
                estimated_input > MAX_BUDGET_VALUE
                or estimated_removal > MAX_BUDGET_VALUE
            ):

                status = "exceeds_storage_limit"

            else:

                status = "calculated"

        nutrients[code] = {

            "estimated_input_kg": estimated_input,

            "estimated_removal_kg": estimated_removal,

            "net_balance_kg": balance,

            "coefficient_version": removal_data["version_date"],

            "source_reference": removal_data["source_reference"],

            "input_status": (
                "unknown"
                if estimated_input is None
                else "calculated"
            ),

            "removal_status": removal_data["status"],

            "status": status

        }

    complete = all(

        nutrient["status"] == "calculated"

        for nutrient in nutrients.values()
    )

    return {

        "nutrients": nutrients,

        "status": (
            "complete" if complete else "incomplete"
        ),

        "coefficient_as_of": removal["coefficient_as_of"],

        "note": (
            "Estimated balance based on recorded applications "
            "and harvests. This does not measure actual "
            "nutrient stocks in the soil."
        )

    }


# Retrieve previous saved calculations.

def get_budget_history(cycle_id):

    return fetch_all("""
        SELECT
            budget_id,
            nutrient_code,
            estimated_input,
            estimated_removal,
            net_estimated_balance,
            calculation_date,
            coefficient_version

        FROM nutrient_budget

        WHERE cycle_id = %s

        ORDER BY
            calculation_date DESC,
            nutrient_code
    """, [cycle_id])


# GET: preview budget.
# POST: save a completed budget.

@require_http_methods(["GET", "POST"])
def nutrient_budget(request, cycle_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    if request.method == "GET":

        cycle = get_removal_cycle(cycle_id, user)

        if cycle is None:

            return error("Crop cycle not found.", 404)

        budget = calculate_budget(cycle)

        history = get_budget_history(cycle_id)

        return JsonResponse({

            "cycle": cycle,

            **budget,

            "history": history

        })

    if user["user_role"] != "farmer":

        return error(
            "Only farmers can save nutrient budgets.",
            403
        )

    try:

        with transaction.atomic():

            cycle = get_cycle(cycle_id, user)

            if cycle is None:

                return error("Crop cycle not found.", 404)

            if not is_active(cycle):

                return error("The farm or plot is inactive.")

            if cycle["cycle_status"] != "completed":

                return error(
                    "Complete the crop cycle before saving its budget."
                )

            budget = calculate_budget(cycle)

            if budget["status"] != "complete":

                return error(
                    "Cannot save an incomplete nutrient budget."
                )

            saved_records = []

            # All three records are inserted in one
            # database transaction.

            for code, values in budget["nutrients"].items():

                record = fetch_one("""
                    INSERT INTO nutrient_budget (
                        cycle_id,
                        nutrient_code,
                        estimated_input,
                        estimated_removal,
                        coefficient_version
                    )

                    VALUES (
                        %s, %s, %s, %s, %s
                    )

                    RETURNING *
                """, [
                    cycle_id,
                    code,
                    values["estimated_input_kg"],
                    values["estimated_removal_kg"],
                    values["coefficient_version"]
                ])

                saved_records.append(record)

    except IntegrityError:

        return error("Could not save nutrient budget.", 409)

    return JsonResponse({

        "message": "Nutrient budget saved successfully.",

        "budgets": saved_records

    }, status=201)


# Compare the latest saved budget across crop cycles.

@require_GET
def plot_budget_comparison(request, plot_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    plot = get_plot(plot_id, user)

    if plot is None:

        return error("Plot not found.", 404)

    comparison = fetch_all("""
        WITH selected_cycles AS (

            SELECT
                cc.cycle_id,
                c.crop_name,
                cc.season_name,
                cc.planting_date,
                cc.cycle_status

            FROM crop_cycle cc

            JOIN crop c
                ON cc.crop_id = c.crop_id

            WHERE cc.plot_id = %s
        ),

        latest_snapshot AS (

            SELECT
                nb.cycle_id,
                MAX(nb.calculation_date) AS calculation_date

            FROM nutrient_budget nb

            JOIN selected_cycles sc
                ON nb.cycle_id = sc.cycle_id

            GROUP BY nb.cycle_id
        )

        SELECT
            sc.cycle_id,
            sc.crop_name,
            sc.season_name,
            sc.planting_date,
            sc.cycle_status,

            ls.calculation_date,

            MAX(nb.net_estimated_balance)
                FILTER (
                    WHERE nb.nutrient_code = 'N'
                ) AS nitrogen_balance,

            MAX(nb.net_estimated_balance)
                FILTER (
                    WHERE nb.nutrient_code = 'P'
                ) AS phosphorus_balance,

            MAX(nb.net_estimated_balance)
                FILTER (
                    WHERE nb.nutrient_code = 'K'
                ) AS potassium_balance

        FROM selected_cycles sc

        LEFT JOIN latest_snapshot ls
            ON sc.cycle_id = ls.cycle_id

        LEFT JOIN nutrient_budget nb

            ON sc.cycle_id = nb.cycle_id

            AND ls.calculation_date = nb.calculation_date

        GROUP BY

            sc.cycle_id,
            sc.crop_name,
            sc.season_name,
            sc.planting_date,
            sc.cycle_status,
            ls.calculation_date

        ORDER BY
            sc.planting_date DESC,
            sc.cycle_id DESC

    """, [plot_id])

    return JsonResponse({

        "plot": plot,

        "comparison": comparison

    })