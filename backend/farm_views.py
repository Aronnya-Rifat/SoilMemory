from decimal import Decimal, InvalidOperation

from django.db import IntegrityError
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods

from database import fetch_one, fetch_all

from views import (
    error,
    read_json,
    get_current_user
)


def get_farm_user(request):

    user = get_current_user(request)

    if user is None:
        return None, error("Authentication required.", 401)

    if user["user_role"] not in (
        "farmer",
        "system_admin"
    ):
        return None, error("Access denied.", 403)

    return user, None


def required_text(data, field, max_length):

    value = data.get(field)

    if not isinstance(value, str) or not value.strip():

        raise ValueError(
            f"{field} is required."
        )

    value = value.strip()

    if len(value) > max_length:

        raise ValueError(
            f"{field} is too long."
        )

    return value


def optional_text(data, field, max_length):

    value = data.get(field)

    if value is None or value == "":
        return None

    if not isinstance(value, str):

        raise ValueError(
            f"{field} must be text."
        )

    value = value.strip()

    if len(value) > max_length:

        raise ValueError(
            f"{field} is too long."
        )

    return value or None


def validate_status(data):

    status = data.get("status", "active")

    if status not in ("active", "inactive"):

        raise ValueError("Invalid status.")

    return status


def validate_area(data):

    try:
        area = Decimal(
            str(data.get("area_hectares"))
        )

        if not area.is_finite():
            raise ValueError

        if area <= 0 or area > Decimal("99999999.9999"):
            raise ValueError

        if area.as_tuple().exponent < -4:
            raise ValueError

    except (InvalidOperation, ValueError):

        raise ValueError(
            "Enter a valid positive plot area with up to four decimal places."
        )

    return area


def get_farm(farm_id, user):

    return fetch_one("""
        SELECT *
        FROM farm
        WHERE farm_id = %s
          AND (
              owner_user_id = %s
              OR %s = 'system_admin'
          )
    """, [
        farm_id,
        user["user_id"],
        user["user_role"]
    ])


@require_http_methods(["GET", "POST"])
def farms(request):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied


    # Retrieve farms
    if request.method == "GET":

        records = fetch_all("""
            SELECT
                f.farm_id,
                f.farm_name,
                f.location,
                f.registration_date,
                f.status,
                u.full_name AS owner_name

            FROM farm f

            JOIN app_user u
                ON f.owner_user_id = u.user_id

            WHERE f.owner_user_id = %s
               OR %s = 'system_admin'

            ORDER BY f.farm_id
        """, [
            user["user_id"],
            user["user_role"]
        ])

        return JsonResponse({
            "farms": records
        })


    # Only farmers can register their own farms.
    if user["user_role"] != "farmer":

        return error("Only farmers can register farms.", 403)


    try:
        data = read_json(request)

        farm_name = required_text(
            data, "farm_name", 150
        )

        location = required_text(
            data, "location", 500
        )

    except ValueError as exc:

        return error(str(exc))


    farm = fetch_one("""
        INSERT INTO farm (
            owner_user_id,
            farm_name,
            location
        )
        VALUES (%s, %s, %s)

        RETURNING *
    """, [
        user["user_id"],
        farm_name,
        location
    ])

    return JsonResponse({
        "message": "Farm registered successfully.",
        "farm": farm
    }, status=201)


@require_http_methods(["GET", "PUT"])
def farm_detail(request, farm_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    farm = get_farm(farm_id, user)

    if farm is None:
        return error("Farm not found.", 404)


    if request.method == "GET":

        return JsonResponse({
            "farm": farm
        })


    if user["user_role"] != "farmer":

        return error("Access denied.", 403)


    try:
        data = read_json(request)

        name = required_text(data, "farm_name", 150)

        location = required_text(data, "location", 500)

        status = validate_status(data)

    except ValueError as exc:

        return error(str(exc))


    updated = fetch_one("""
        UPDATE farm

        SET farm_name = %s,
            location = %s,
            status = %s

        WHERE farm_id = %s
          AND owner_user_id = %s

        RETURNING *
    """, [
        name,
        location,
        status,
        farm_id,
        user["user_id"]
    ])

    return JsonResponse({
        "message": "Farm updated successfully.",
        "farm": updated
    })


@require_http_methods(["GET", "POST"])
def farm_plots(request, farm_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied


    farm = get_farm(farm_id, user)

    if farm is None:

        return error("Farm not found.", 404)


    # Retrieve every plot belonging to the farm.
    if request.method == "GET":

        plots = fetch_all("""
            SELECT *
            FROM plot
            WHERE farm_id = %s
            ORDER BY plot_code
        """, [farm_id])

        return JsonResponse({
            "plots": plots
        })


    if user["user_role"] != "farmer":

        return error("Access denied.", 403)


    if farm["status"] != "active":

        return error("Cannot add plots to an inactive farm.")


    try:
        data = read_json(request)

        plot_code = required_text(
            data, "plot_code", 50
        )

        area = validate_area(data)

        soil_type = optional_text(
            data, "soil_type", 100
        )

        location = optional_text(
            data, "location_description", 500
        )

    except ValueError as exc:

        return error(str(exc))


    try:

        plot = fetch_one("""
            INSERT INTO plot (
                farm_id,
                plot_code,
                area_hectares,
                soil_type,
                location_description
            )

            VALUES (%s, %s, %s, %s, %s)

            RETURNING *
        """, [
            farm_id,
            plot_code,
            area,
            soil_type,
            location
        ])

    except IntegrityError:

        return error(
            "Duplicate plot code or invalid plot data.",
            409
        )


    return JsonResponse({
        "message": "Plot registered successfully.",
        "plot": plot
    }, status=201)


@require_http_methods(["GET", "PUT"])
def plot_detail(request, plot_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied


    plot = fetch_one("""
        SELECT p.*

        FROM plot p

        JOIN farm f
            ON p.farm_id = f.farm_id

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


    if request.method == "GET":

        return JsonResponse({
            "plot": plot
        })


    if user["user_role"] != "farmer":

        return error("Access denied.", 403)


    try:

        data = read_json(request)

        code = required_text(data, "plot_code", 50)

        area = validate_area(data)

        soil_type = optional_text(data, "soil_type", 100)

        location = optional_text(
            data, "location_description", 500
        )

        status = validate_status(data)

    except ValueError as exc:

        return error(str(exc))


    try:

        updated = fetch_one("""
            UPDATE plot

            SET plot_code = %s,
                area_hectares = %s,
                soil_type = %s,
                location_description = %s,
                status = %s

            WHERE plot_id = %s

            RETURNING *
        """, [
            code,
            area,
            soil_type,
            location,
            status,
            plot_id
        ])

    except IntegrityError:

        return error(
            "Duplicate plot code or invalid plot data.",
            409
        )


    return JsonResponse({
        "message": "Plot updated successfully.",
        "plot": updated
    })