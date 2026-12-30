from datetime import date
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import (
    require_GET,
    require_POST,
    require_http_methods
)

from database import fetch_one, fetch_all
from views import error, read_json
from farm_views import get_farm_user, optional_text


def get_plot(plot_id, user):

    return fetch_one("""
        SELECT
            p.plot_id,
            p.plot_code,
            p.status AS plot_status,
            f.farm_name,
            f.status AS farm_status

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


def get_cycle(cycle_id, user):

    return fetch_one("""
        SELECT
            cc.*,
            p.status AS plot_status,
            f.status AS farm_status

        FROM crop_cycle cc

        JOIN plot p
            ON cc.plot_id = p.plot_id

        JOIN farm f
            ON p.farm_id = f.farm_id

        WHERE cc.cycle_id = %s
          AND (
              f.owner_user_id = %s
              OR %s = 'system_admin'
          )

        FOR UPDATE OF cc
    """, [
        cycle_id,
        user["user_id"],
        user["user_role"]
    ])


def validate_date(value, field):

    if not isinstance(value, str):

        raise ValueError(f"{field} is required.")

    try:

        return date.fromisoformat(value)

    except ValueError:

        raise ValueError(
            f"{field} must be a valid date."
        )


def validate_quantity(value):

    try:

        quantity = Decimal(str(value))

        if not quantity.is_finite():
            raise ValueError

        if quantity <= 0:
            raise ValueError

        if quantity > Decimal("9999999999.9999"):
            raise ValueError

        if quantity.as_tuple().exponent < -4:
            raise ValueError

        return quantity

    except (InvalidOperation, ValueError):

        raise ValueError(
            "Enter a positive quantity with up to four decimal places."
        )


def is_active(record):

    return (
        record["plot_status"] == "active"
        and record["farm_status"] == "active"
    )


# List the user's permitted plots.

@require_GET
def history_plots(request):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    plots = fetch_all("""
        SELECT
            p.plot_id,
            p.plot_code,
            p.area_hectares,
            p.status AS plot_status,
            f.farm_name,
            f.status AS farm_status

        FROM plot p

        JOIN farm f
            ON p.farm_id = f.farm_id

        WHERE f.owner_user_id = %s
           OR %s = 'system_admin'

        ORDER BY f.farm_name, p.plot_code
    """, [
        user["user_id"],
        user["user_role"]
    ])

    return JsonResponse({
        "plots": plots
    })


# Retrieve crop history or register a new crop cycle.

@require_http_methods(["GET", "POST"])
def crop_history(request, plot_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    plot = get_plot(plot_id, user)

    if plot is None:
        return error("Plot not found.", 404)

    if request.method == "GET":

        cycles = fetch_all("""
            SELECT
                cc.cycle_id,
                cc.crop_id,
                c.crop_name,
                c.crop_family,
                cc.season_name,
                cc.planting_date,
                cc.harvest_date,
                cc.cycle_status

            FROM crop_cycle cc

            JOIN crop c
                ON cc.crop_id = c.crop_id

            WHERE cc.plot_id = %s

            ORDER BY
                cc.planting_date DESC,
                cc.cycle_id DESC
        """, [plot_id])

        harvests = fetch_all("""
            SELECT
                h.harvest_id,
                h.cycle_id,
                h.harvested_quantity,
                h.quantity_unit,
                h.harvest_date,
                u.full_name AS recorded_by_name

            FROM harvest_record h

            JOIN crop_cycle cc
                ON h.cycle_id = cc.cycle_id

            JOIN app_user u
                ON h.recorded_by = u.user_id

            WHERE cc.plot_id = %s

            ORDER BY h.harvest_date DESC
        """, [plot_id])

        harvest_map = {}

        for harvest in harvests:

            harvest_map.setdefault(
                harvest["cycle_id"], []
            ).append(harvest)

        for cycle in cycles:

            cycle["harvests"] = harvest_map.get(
                cycle["cycle_id"], []
            )

        return JsonResponse({
            "plot": plot,
            "cycles": cycles
        })

    if user["user_role"] != "farmer":
        return error("Only farmers can register crop cycles.", 403)

    if not is_active(plot):
        return error("The farm or plot is inactive.")

    try:

        data = read_json(request)

        crop_id = data.get("crop_id")

        if type(crop_id) is not int or crop_id <= 0:

            raise ValueError("Select a valid crop.")

        season = optional_text(
            data, "season_name", 100
        )

        planting_date = validate_date(
            data.get("planting_date"),
            "Planting date"
        )

        status = data.get("cycle_status", "planned")

        if status not in ("planned", "active"):

            raise ValueError(
                "New crop cycles must be planned or active."
            )

        if (
            status == "active"
            and planting_date > timezone.localdate()
        ):

            raise ValueError(
                "An active cycle cannot have a future planting date."
            )

    except ValueError as exc:

        return error(str(exc))

    crop = fetch_one("""
        SELECT crop_id
        FROM crop
        WHERE crop_id = %s
    """, [crop_id])

    if crop is None:
        return error("Crop does not exist.", 404)

    try:

        cycle = fetch_one("""
            INSERT INTO crop_cycle (
                plot_id,
                crop_id,
                season_name,
                planting_date,
                cycle_status
            )

            VALUES (%s, %s, %s, %s, %s)

            RETURNING *
        """, [
            plot_id,
            crop_id,
            season,
            planting_date,
            status
        ])

    except IntegrityError:

        return error("Invalid crop cycle data.", 409)

    return JsonResponse({
        "message": "Crop cycle registered successfully.",
        "cycle": cycle
    }, status=201)


# Manage the crop cycle lifecycle.

@require_POST
def update_cycle_status(request, cycle_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    if user["user_role"] != "farmer":
        return error("Access denied.", 403)

    try:

        data = read_json(request)
        new_status = data.get("cycle_status")

    except ValueError as exc:

        return error(str(exc))

    transitions = {
        "planned": ("active", "cancelled"),
        "active": ("completed", "cancelled"),
        "completed": (),
        "cancelled": ()
    }

    with transaction.atomic():

        cycle = get_cycle(cycle_id, user)

        if cycle is None:
            return error("Crop cycle not found.", 404)

        if not is_active(cycle):
            return error("The farm or plot is inactive.")

        allowed = transitions.get(
            cycle["cycle_status"], ()
        )

        if new_status not in allowed:

            return error(
                "Invalid crop cycle status transition."
            )

        if (
            new_status == "active"
            and cycle["planting_date"] > timezone.localdate()
        ):

            return error("The planting date is in the future.")

        records = fetch_one("""
            SELECT

                EXISTS (
                    SELECT 1
                    FROM harvest_record
                    WHERE cycle_id = %s
                ) AS has_harvest,

                EXISTS (
                    SELECT 1
                    FROM application_record
                    WHERE cycle_id = %s
                ) AS has_application
        """, [cycle_id, cycle_id])

        if (
            new_status == "completed"
            and not records["has_harvest"]
        ):

            return error(
                "Record at least one harvest before completing the cycle."
            )

        if (
            new_status == "cancelled"
            and (
                records["has_harvest"]
                or records["has_application"]
            )
        ):

            return error(
                "A cycle with harvest or application records cannot be cancelled."
            )

        updated = fetch_one("""
            UPDATE crop_cycle

            SET cycle_status = %s

            WHERE cycle_id = %s

            RETURNING *
        """, [
            new_status,
            cycle_id
        ])

    return JsonResponse({
        "message": "Crop cycle status updated.",
        "cycle": updated
    })


# Record actual harvested quantities.

@require_POST
def record_harvest(request, cycle_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    if user["user_role"] != "farmer":
        return error("Access denied.", 403)

    try:

        data = read_json(request)

        quantity = validate_quantity(
            data.get("harvested_quantity")
        )

        unit = data.get("quantity_unit")

        if unit not in ("g", "kg", "t"):

            raise ValueError(
                "Quantity unit must be g, kg or t."
            )

        harvest_date = validate_date(
            data.get("harvest_date"),
            "Harvest date"
        )

        if harvest_date > timezone.localdate():

            raise ValueError(
                "Harvest date cannot be in the future."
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
                "active", "completed"
            ):

                return error(
                    "Harvests require an active or completed cycle."
                )

            if harvest_date < cycle["planting_date"]:

                return error(
                    "Harvest cannot occur before planting."
                )

            if (
                cycle["cycle_status"] == "completed"
                and cycle["harvest_date"] is not None
                and harvest_date > cycle["harvest_date"]
            ):

                return error(
                    "The harvest date exceeds the completed cycle's final harvest date."
                )

            harvest = fetch_one("""
                INSERT INTO harvest_record (
                    cycle_id,
                    harvested_quantity,
                    quantity_unit,
                    harvest_date,
                    recorded_by
                )

                VALUES (%s, %s, %s, %s, %s)

                RETURNING *
            """, [
                cycle_id,
                quantity,
                unit,
                harvest_date,
                user["user_id"]
            ])

            fetch_one("""
                UPDATE crop_cycle

                SET harvest_date = GREATEST(
                    COALESCE(harvest_date, %s),
                    %s
                )

                WHERE cycle_id = %s

                RETURNING cycle_id
            """, [
                harvest_date,
                harvest_date,
                cycle_id
            ])

    except IntegrityError:

        return error("Invalid harvest record.", 409)

    return JsonResponse({
        "message": "Harvest recorded successfully.",
        "harvest": harvest
    }, status=201)