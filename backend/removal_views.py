from decimal import Decimal, InvalidOperation

from django.db import IntegrityError
from django.http import JsonResponse
from django.utils import timezone

from django.views.decorators.http import (
    require_GET,
    require_http_methods
)

from database import fetch_one, fetch_all
from views import error, read_json

from farm_views import (
    get_farm_user,
    required_text
)

from crop_history_views import validate_date


NUTRIENTS = ("N", "P", "K")


def get_removal_cycle(cycle_id, user):

    return fetch_one("""
        SELECT
            cc.cycle_id,
            cc.crop_id,
            cc.plot_id,
            cc.season_name,
            cc.planting_date,
            cc.harvest_date,
            cc.cycle_status,
            c.crop_name,
            p.plot_code

        FROM crop_cycle cc

        JOIN crop c
            ON cc.crop_id = c.crop_id

        JOIN plot p
            ON cc.plot_id = p.plot_id

        JOIN farm f
            ON p.farm_id = f.farm_id

        WHERE cc.cycle_id = %s

          AND (
              f.owner_user_id = %s
              OR %s = 'system_admin'
          )
    """, [
        cycle_id,
        user["user_id"],
        user["user_role"]
    ])


# Reusable calculation function for FR06 and FR07.

def calculate_removal(cycle_id, crop_id, as_of=None):

    if as_of is None:

        as_of = timezone.localdate()

    # Convert all harvested quantities to kilograms.

    harvests = fetch_all("""
        SELECT
            harvest_id,
            harvested_quantity,
            quantity_unit,
            harvest_date,

            CASE

                WHEN LOWER(TRIM(quantity_unit)) = 'kg'
                    THEN harvested_quantity

                WHEN LOWER(TRIM(quantity_unit)) = 'g'
                    THEN harvested_quantity / 1000

                WHEN LOWER(TRIM(quantity_unit))
                     IN ('t', 'tonne', 'tonnes')
                    THEN harvested_quantity * 1000

                ELSE NULL

            END AS quantity_kg

        FROM harvest_record

        WHERE cycle_id = %s

        ORDER BY harvest_date
    """, [cycle_id])

    quantities = [
        harvest["quantity_kg"]
        for harvest in harvests
    ]

    if not quantities:

        total_harvest = None
        harvest_status = "missing_harvest"

    elif any(
        quantity is None
        for quantity in quantities
    ):

        total_harvest = None
        harvest_status = "unsupported_harvest_unit"

    else:

        total_harvest = sum(
            quantities,
            Decimal("0")
        )

        harvest_status = "complete"

    # Select the latest effective coefficient
    # version for each nutrient.

    coefficients = fetch_all("""
        SELECT DISTINCT ON (nutrient_code)

            coefficient_id,
            nutrient_code,
            coefficient_value,
            unit_basis,
            source_reference,
            version_date

        FROM nutrient_removal_coefficient

        WHERE crop_id = %s
          AND version_date <= %s

        ORDER BY
            nutrient_code,
            version_date DESC
    """, [
        crop_id,
        as_of
    ])

    coefficient_map = {

        coefficient["nutrient_code"]: coefficient

        for coefficient in coefficients
    }

    results = {}

    for nutrient in NUTRIENTS:

        coefficient = coefficient_map.get(nutrient)

        estimated_removal = None

        if harvest_status != "complete":

            status = harvest_status

        elif coefficient is None:

            status = "missing_coefficient"

        elif (
            coefficient["unit_basis"].strip().lower()
            != "kg/kg"
        ):

            status = "unsupported_coefficient_unit"

        else:

            estimated_removal = (
                total_harvest
                * coefficient["coefficient_value"]
            )

            status = "calculated"

        results[nutrient] = {

            "coefficient_id": (
                coefficient["coefficient_id"]
                if coefficient else None
            ),

            "coefficient_value": (
                coefficient["coefficient_value"]
                if coefficient else None
            ),

            "unit_basis": (
                coefficient["unit_basis"]
                if coefficient else None
            ),

            "source_reference": (
                coefficient["source_reference"]
                if coefficient else None
            ),

            "version_date": (
                coefficient["version_date"]
                if coefficient else None
            ),

            "estimated_removal_kg": estimated_removal,

            "status": status

        }

    complete = all(

        result["status"] == "calculated"

        for result in results.values()
    )

    return {

        "harvests": harvests,

        "total_harvest_kg": total_harvest,

        "nutrients": results,

        "coefficient_as_of": as_of,

        "status": (
            "complete" if complete else "incomplete"
        ),

        "note": (
            "Estimated removal based on recorded harvests "
            "and the latest effective crop coefficients. "
            "Active crop cycles may have additional future harvests."
        )

    }


# FR06 API: Calculate nutrient removal.

@require_GET
def nutrient_removal(request, cycle_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    cycle = get_removal_cycle(cycle_id, user)

    if cycle is None:

        return error("Crop cycle not found.", 404)

    result = calculate_removal(
        cycle_id,
        cycle["crop_id"]
    )

    return JsonResponse({
        "cycle": cycle,
        **result
    })


def validate_coefficient(value):

    try:

        coefficient = Decimal(str(value))

        if not coefficient.is_finite():
            raise ValueError

        if not 0 <= coefficient <= 1:
            raise ValueError

        if coefficient.as_tuple().exponent < -6:
            raise ValueError

        return coefficient

    except (InvalidOperation, ValueError):

        raise ValueError(
            "Enter a coefficient between 0 and 1, "
            "with up to six decimal places."
        )


# Coefficient catalogue and version registration.

@require_http_methods(["GET", "POST"])
def removal_coefficients(request):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    if request.method == "GET":

        coefficients = fetch_all("""
            SELECT
                nrc.coefficient_id,
                nrc.crop_id,
                c.crop_name,
                nrc.nutrient_code,
                nrc.coefficient_value,
                nrc.unit_basis,
                nrc.source_reference,
                nrc.version_date

            FROM nutrient_removal_coefficient nrc

            JOIN crop c
                ON nrc.crop_id = c.crop_id

            ORDER BY
                c.crop_name,
                nrc.nutrient_code,
                nrc.version_date DESC
        """)

        return JsonResponse({
            "coefficients": coefficients
        })

    if user["user_role"] != "system_admin":

        return error(
            "Only administrators can register coefficients.",
            403
        )

    try:

        data = read_json(request)

        crop_id = data.get("crop_id")

        if type(crop_id) is not int or crop_id <= 0:

            raise ValueError("Select a valid crop.")

        nutrient = data.get("nutrient_code")

        if nutrient not in NUTRIENTS:

            raise ValueError("Invalid nutrient code.")

        coefficient = validate_coefficient(
            data.get("coefficient_value")
        )

        source = required_text(
            data,
            "source_reference",
            1000
        )

        version_date = validate_date(
            data.get("version_date"),
            "Version date"
        )

        if version_date > timezone.localdate():

            raise ValueError(
                "Version date cannot be in the future."
            )

    except ValueError as exc:

        return error(str(exc))

    crop = fetch_one("""
        SELECT crop_id
        FROM crop
        WHERE crop_id = %s
    """, [crop_id])

    if crop is None:

        return error("Crop not found.", 404)

    try:

        record = fetch_one("""
            INSERT INTO nutrient_removal_coefficient (
                crop_id,
                nutrient_code,
                coefficient_value,
                unit_basis,
                source_reference,
                version_date
            )

            VALUES (
                %s, %s, %s, %s, %s, %s
            )

            RETURNING *
        """, [
            crop_id,
            nutrient,
            coefficient,
            "kg/kg",
            source,
            version_date
        ])

    except IntegrityError:

        return error(
            "A coefficient for this crop, nutrient "
            "and version date already exists.",
            409
        )

    return JsonResponse({

        "message": "Coefficient version registered successfully.",

        "coefficient": record

    }, status=201)