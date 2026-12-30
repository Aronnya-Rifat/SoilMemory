from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.utils import timezone

from django.views.decorators.http import require_http_methods

from database import fetch_one, fetch_all

from views import error, read_json

from farm_views import (
    get_farm_user,
    required_text,
    optional_text
)

from crop_history_views import (
    get_cycle,
    is_active,
    validate_date,
    validate_quantity
)


ELEMENTAL_BASIS = "Elemental NPK, mass percent"

UNKNOWN_BASIS = "Unknown or non-elemental basis"


def validate_percentage(data, field):

    value = data.get(field)

    if value is None or value == "":
        return None

    try:

        percentage = Decimal(str(value))

        if not percentage.is_finite():
            raise ValueError

        if not 0 <= percentage <= 100:
            raise ValueError

        if percentage.as_tuple().exponent < -2:
            raise ValueError

        return percentage

    except (InvalidOperation, ValueError):

        raise ValueError(
            f"{field} must be between 0 and 100, "
            "with up to two decimal places."
        )


# FR04: Product catalogue.

@require_http_methods(["GET", "POST"])
def input_products(request):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    if request.method == "GET":

        products = fetch_all("""
            SELECT
                product_id,
                product_name,
                product_type,
                nitrogen_pct,
                phosphorus_pct,
                potassium_pct,
                composition_basis,
                supplier_or_source

            FROM input_product

            ORDER BY product_name
        """)

        return JsonResponse({
            "products": products
        })

    # The catalogue is shared by every farmer.

    if user["user_role"] != "system_admin":

        return error(
            "Only administrators can register products.",
            403
        )

    try:

        data = read_json(request)

        name = required_text(
            data, "product_name", 150
        )

        product_type = data.get("product_type")

        if product_type not in (
            "Fertiliser",
            "Organic amendment"
        ):

            raise ValueError("Invalid product type.")

        source = optional_text(
            data, "supplier_or_source", 150
        )

        basis = data.get("composition_basis")

        if basis not in (
            ELEMENTAL_BASIS,
            UNKNOWN_BASIS
        ):

            raise ValueError("Invalid composition basis.")

        nitrogen = validate_percentage(
            data, "nitrogen_pct"
        )

        phosphorus = validate_percentage(
            data, "phosphorus_pct"
        )

        potassium = validate_percentage(
            data, "potassium_pct"
        )

        percentages = [
            nitrogen,
            phosphorus,
            potassium
        ]

        known_total = sum(
            (
                value for value in percentages
                if value is not None
            ),
            Decimal("0")
        )

        if known_total > 100:

            raise ValueError(
                "Combined elemental nutrient percentages "
                "cannot exceed 100."
            )

        if (
            basis == UNKNOWN_BASIS
            and any(
                value is not None
                for value in percentages
            )
        ):

            raise ValueError(
                "Unknown compositions must not contain "
                "unverified elemental percentages."
            )

    except ValueError as exc:

        return error(str(exc))

    try:

        product = fetch_one("""
            INSERT INTO input_product (
                product_name,
                product_type,
                nitrogen_pct,
                phosphorus_pct,
                potassium_pct,
                composition_basis,
                supplier_or_source
            )

            VALUES (
                %s, %s, %s, %s, %s, %s, %s
            )

            RETURNING *
        """, [
            name,
            product_type,
            nitrogen,
            phosphorus,
            potassium,
            basis,
            source
        ])

    except IntegrityError:

        return error("Invalid product data.", 409)

    return JsonResponse({
        "message": "Product registered successfully.",
        "product": product
    }, status=201)


# FR04: Application history and registration.

@require_http_methods(["GET", "POST"])
def applications(request, cycle_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    if request.method == "GET":

        cycle = fetch_one("""
            SELECT
                cc.cycle_id,
                cc.plot_id,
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

        if cycle is None:

            return error("Crop cycle not found.", 404)

        records = fetch_all("""
            SELECT
                ar.application_id,
                ar.application_date,
                ar.applied_quantity,
                ar.quantity_unit,
                ip.product_name,
                ip.product_type,
                ip.nitrogen_pct,
                ip.phosphorus_pct,
                ip.potassium_pct,
                ip.composition_basis,
                u.full_name AS recorded_by_name

            FROM application_record ar

            JOIN input_product ip
                ON ar.product_id = ip.product_id

            JOIN app_user u
                ON ar.recorded_by = u.user_id

            WHERE ar.cycle_id = %s

            ORDER BY
                ar.application_date DESC,
                ar.application_id DESC
        """, [cycle_id])

        return JsonResponse({
            "cycle": cycle,
            "applications": records
        })

    if user["user_role"] != "farmer":

        return error(
            "Only farmers can register applications.",
            403
        )

    try:

        data = read_json(request)

        product_id = data.get("product_id")

        if type(product_id) is not int or product_id <= 0:

            raise ValueError("Select a valid product.")

        quantity = validate_quantity(
            data.get("applied_quantity")
        )

        unit = data.get("quantity_unit")

        if unit not in ("g", "kg", "t"):

            raise ValueError("Invalid quantity unit.")

        application_date = validate_date(
            data.get("application_date"),
            "Application date"
        )

        if application_date > timezone.localdate():

            raise ValueError(
                "Application date cannot be in the future."
            )

    except ValueError as exc:

        return error(str(exc))

    try:

        with transaction.atomic():

            cycle = get_cycle(cycle_id, user)

            if cycle is None:

                return error("Crop cycle not found.", 404)

            if not is_active(cycle):

                return error("The farm or plot is inactive.")

            if cycle["cycle_status"] not in (
                "active",
                "completed"
            ):

                return error(
                    "Applications require an active "
                    "or completed crop cycle."
                )

            if application_date < cycle["planting_date"]:

                return error(
                    "Application date cannot precede planting."
                )

            if (
                cycle["cycle_status"] == "completed"
                and cycle["harvest_date"] is not None
                and application_date > cycle["harvest_date"]
            ):

                return error(
                    "Application date cannot exceed "
                    "the completed cycle's final harvest date."
                )

            product = fetch_one("""
                SELECT product_id
                FROM input_product
                WHERE product_id = %s
            """, [product_id])

            if product is None:

                return error("Product not found.", 404)

            application = fetch_one("""
                INSERT INTO application_record (
                    plot_id,
                    cycle_id,
                    product_id,
                    applied_quantity,
                    quantity_unit,
                    application_date,
                    recorded_by
                )

                VALUES (
                    %s, %s, %s, %s, %s, %s, %s
                )

                RETURNING *
            """, [
                cycle["plot_id"],
                cycle_id,
                product_id,
                quantity,
                unit,
                application_date,
                user["user_id"]
            ])

    except IntegrityError:

        return error("Invalid application record.", 409)

    return JsonResponse({
        "message": "Application recorded successfully.",
        "application": application
    }, status=201)