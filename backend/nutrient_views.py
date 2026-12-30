from decimal import Decimal

from django.http import JsonResponse
from django.views.decorators.http import require_GET

from database import fetch_one, fetch_all
from views import error, get_current_user


def authorized_user(request):

    user = get_current_user(request)

    if user is None:
        return None, error("Authentication required.", 401)

    if user["user_role"] not in ("farmer", "system_admin"):
        return None, error("Access denied.", 403)

    return user, None


@require_GET
def crop_cycles(request, plot_id):

    user, denied = authorized_user(request)

    if denied is not None:
        return denied

    plot = fetch_one("""
        SELECT p.plot_id
        FROM plot p
        JOIN farm f ON p.farm_id = f.farm_id
        WHERE p.plot_id = %s
          AND (
              f.owner_user_id = %s
              OR %s = 'system_admin'
          )
    """, [
        plot_id,
        user["user_id"],
        user["user_role"]
    ])

    if plot is None:
        return error("Plot not found.", 404)

    cycles = fetch_all("""
        SELECT
            cc.cycle_id,
            c.crop_name,
            cc.season_name,
            cc.planting_date,
            cc.harvest_date,
            cc.cycle_status

        FROM crop_cycle cc

        JOIN crop c
            ON cc.crop_id = c.crop_id

        WHERE cc.plot_id = %s

        ORDER BY cc.planting_date DESC
    """, [plot_id])

    return JsonResponse({
        "cycles": cycles
    })


@require_GET
def nutrient_inputs(request, cycle_id):

    user, denied = authorized_user(request)

    if denied is not None:
        return denied

    cycle = fetch_one("""
        SELECT
            cc.cycle_id,
            c.crop_name,
            cc.season_name,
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

    if cycle is None:
        return error("Crop cycle not found.", 404)

    return JsonResponse({
        "cycle": cycle,
        **calculate_inputs(cycle_id)
    })


def calculate_inputs(cycle_id):

    # Retrieve fertiliser applications and convert quantities to kg.
    applications = fetch_all("""
        WITH application_data AS (

            SELECT
                ar.application_id,
                ar.application_date,
                ar.applied_quantity,
                ar.quantity_unit,

                ip.product_name,
                ip.nitrogen_pct,
                ip.phosphorus_pct,
                ip.potassium_pct,
                ip.composition_basis,

                CASE
                    WHEN LOWER(TRIM(ar.quantity_unit)) = 'kg'
                        THEN ar.applied_quantity

                    WHEN LOWER(TRIM(ar.quantity_unit)) = 'g'
                        THEN ar.applied_quantity / 1000

                    WHEN LOWER(TRIM(ar.quantity_unit))
                         IN ('t', 'tonne', 'tonnes')
                        THEN ar.applied_quantity * 1000

                    ELSE NULL

                END AS quantity_kg

            FROM application_record ar

            JOIN input_product ip
                ON ar.product_id = ip.product_id

            WHERE ar.cycle_id = %s
        )

        SELECT
            *,

            CASE
                WHEN LOWER(TRIM(composition_basis))
                    = 'elemental npk, mass percent'

                THEN quantity_kg * nitrogen_pct / 100
            END AS nitrogen_kg,

            CASE
                WHEN LOWER(TRIM(composition_basis))
                    = 'elemental npk, mass percent'

                THEN quantity_kg * phosphorus_pct / 100
            END AS phosphorus_kg,

            CASE
                WHEN LOWER(TRIM(composition_basis))
                    = 'elemental npk, mass percent'

                THEN quantity_kg * potassium_pct / 100
            END AS potassium_kg

        FROM application_data

        ORDER BY application_date
    """, [cycle_id])


    totals = {}

    nutrient_fields = {
        "nitrogen": "nitrogen_kg",
        "phosphorus": "phosphorus_kg",
        "potassium": "potassium_kg"
    }

    for nutrient, field in nutrient_fields.items():

        values = [
            application[field]
            for application in applications
        ]

        # Missing data must not be treated as zero.

        if not values or any(value is None for value in values):

            totals[nutrient] = None

        else:

            totals[nutrient] = sum(
                values,
                Decimal("0")
            )


    complete = bool(applications) and all(
        value is not None
        for value in totals.values()
    )

    return {
        "applications": applications,
        "totals_kg": totals,
        "status": "complete" if complete else "incomplete",
        "note": "Estimated nutrient inputs based on recorded product compositions."
    
    }