from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.utils import timezone

from django.views.decorators.http import (
    require_GET,
    require_POST,
    require_http_methods
)

from database import fetch_one, fetch_all, execute
from views import error, read_json, get_current_user
from farm_views import required_text, optional_text


# =====================================================
# AUTHORIZATION
# =====================================================

def soil_user(request):

    user = get_current_user(request)

    if user is None:
        return None, error("Authentication required.", 401)

    if user["user_role"] not in (
        "farmer", "soil_lab_user", "system_admin"
    ):
        return None, error("Access denied.", 403)

    return user, None


# =====================================================
# VALIDATION
# =====================================================

def decimal_value(value, label, maximum, places):

    try:
        number = Decimal(str(value))

        if (
            not number.is_finite()
            or number < 0
            or number > Decimal(maximum)
            or number.as_tuple().exponent < -places
        ):
            raise ValueError

    except (ValueError, InvalidOperation):
        raise ValueError(f"Invalid {label}.")

    return number


def parse_results(data, sample_date):

    results = data.get("results")

    if not isinstance(results, list) or not 1 <= len(results) <= 20:
        raise ValueError("Enter between 1 and 20 test results.")

    cleaned = []

    for item in results:

        if not isinstance(item, dict):
            raise ValueError("Invalid test result.")

        parameter = required_text(
            item, "parameter_name", 100
        )

        value = decimal_value(
            item.get("measured_value"),
            "measured value",
            "9999999999.9999",
            4
        )

        if parameter.lower() == "ph" and value > 14:
            raise ValueError("pH must be between 0 and 14.")

        unit = required_text(item, "unit", 50)

        method = optional_text(
            item, "test_method", 150
        )

        try:
            tested_at = datetime.fromisoformat(
                item.get("tested_at", "")
            )

            if timezone.is_naive(tested_at):
                tested_at = timezone.make_aware(
                    tested_at,
                    timezone.get_default_timezone()
                )

        except (ValueError, TypeError):
            raise ValueError("Invalid test date and time.")

        if (
            timezone.localtime(tested_at).date() < sample_date
            or tested_at > timezone.now()
        ):
            raise ValueError("Invalid laboratory test date.")

        cleaned.append([
            parameter,
            value,
            unit,
            method,
            tested_at
        ])

    return cleaned


# =====================================================
# LIST ACCESSIBLE PLOTS
# =====================================================

@require_GET
def soil_plots(request):

    user, denied = soil_user(request)

    if denied is not None:
        return denied

    plots = fetch_all("""
        SELECT
            p.plot_id,
            p.plot_code,
            p.status,
            f.farm_name,
            f.status AS farm_status

        FROM plot p

        JOIN farm f
            ON p.farm_id = f.farm_id

        WHERE
            %s = 'system_admin'

            OR f.owner_user_id = %s

            OR (
                %s = 'soil_lab_user'
                AND (
                    (p.status = 'active' AND f.status = 'active')
                    OR EXISTS (
                        SELECT 1
                        FROM soil_sample s
                        WHERE s.plot_id = p.plot_id
                          AND s.submitted_by = %s
                    )
                )
            )

        ORDER BY f.farm_name, p.plot_code

    """, [
        user["user_role"],
        user["user_id"],
        user["user_role"],
        user["user_id"]
    ])

    return JsonResponse({"plots": plots})


# =====================================================
# VIEW AND REGISTER SOIL SAMPLES
# =====================================================

@require_http_methods(["GET", "POST"])
def soil_samples(request, plot_id):

    user, denied = soil_user(request)

    if denied is not None:
        return denied

    role = user["user_role"]

    plot = fetch_one("""
        SELECT
            p.plot_id,
            p.status,
            f.owner_user_id,
            f.status AS farm_status

        FROM plot p

        JOIN farm f ON p.farm_id = f.farm_id

        WHERE p.plot_id = %s

          AND (
              %s = 'system_admin'

              OR f.owner_user_id = %s

              OR (
                  %s = 'soil_lab_user'
                  AND (
                      (p.status = 'active' AND f.status = 'active')
                      OR EXISTS (
                          SELECT 1
                          FROM soil_sample s
                          WHERE s.plot_id = p.plot_id
                            AND s.submitted_by = %s
                      )
                  )
              )
          )

    """, [
        plot_id,
        role,
        user["user_id"],
        role,
        user["user_id"]
    ])

    if plot is None:
        return error("Plot not found.", 404)


    # Retrieve historical samples

    if request.method == "GET":

        samples = fetch_all("""
            SELECT
                s.*,
                u.full_name AS submitted_by_name

            FROM soil_sample s

            JOIN app_user u
                ON s.submitted_by = u.user_id

            WHERE s.plot_id = %s

              AND (
                  %s <> 'soil_lab_user'
                  OR s.submitted_by = %s
              )

            ORDER BY s.sampling_date DESC,
                     s.sample_id DESC

        """, [
            plot_id,
            role,
            user["user_id"]
        ])

        for sample in samples:

            sample["results"] = fetch_all("""
                SELECT *
                FROM soil_test_result
                WHERE sample_id = %s
                ORDER BY tested_at DESC, result_id DESC

            """, [sample["sample_id"]])

        return JsonResponse({"samples": samples})


    # Only laboratory users can register samples

    if role != "soil_lab_user":
        return error("Access denied.", 403)

    if (
        plot["status"] != "active"
        or plot["farm_status"] != "active"
    ):
        return error("This plot or farm is inactive.")


    try:
        data = read_json(request)

        sample_code = required_text(
            data, "sample_code", 50
        )

        laboratory_name = required_text(
            data, "laboratory_name", 150
        )

        sampling_date = date.fromisoformat(
            data.get("sampling_date", "")
        )

        if sampling_date > timezone.localdate():
            raise ValueError("Sampling date cannot be in the future.")

        depth_cm = decimal_value(
            data.get("depth_cm"),
            "sampling depth",
            "999999.99",
            2
        )

        if depth_cm <= 0:
            raise ValueError("Sampling depth must be positive.")

        results = parse_results(data, sampling_date)

    except (ValueError, TypeError) as exc:
        return error(str(exc))


    try:

        with transaction.atomic():

            sample = fetch_one("""
                INSERT INTO soil_sample (
                    plot_id,
                    sample_code,
                    sampling_date,
                    depth_cm,
                    laboratory_name,
                    submitted_by
                )
                VALUES (%s, %s, %s, %s, %s, %s)

                RETURNING sample_id

            """, [
                plot_id,
                sample_code,
                sampling_date,
                depth_cm,
                laboratory_name,
                user["user_id"]
            ])

            for result in results:

                execute("""
                    INSERT INTO soil_test_result (
                        sample_id,
                        parameter_name,
                        measured_value,
                        unit,
                        test_method,
                        tested_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s)

                """, [
                    sample["sample_id"],
                    *result
                ])

    except IntegrityError:
        return error("Duplicate sample code or invalid sample.", 409)

    return JsonResponse({
        "message": "Soil sample registered successfully.",
        "sample_id": sample["sample_id"]
    }, status=201)


# =====================================================
# ADD RESULTS TO AN EXISTING SAMPLE
# =====================================================

@require_POST
def add_test_results(request, sample_id):

    user, denied = soil_user(request)

    if denied is not None:
        return denied

    if user["user_role"] != "soil_lab_user":
        return error("Access denied.", 403)

    sample = fetch_one("""
        SELECT sample_id, sampling_date
        FROM soil_sample

        WHERE sample_id = %s
          AND submitted_by = %s

    """, [
        sample_id,
        user["user_id"]
    ])

    if sample is None:
        return error("Sample not found.", 404)

    try:

        data = read_json(request)

        results = parse_results(
            data, sample["sampling_date"]
        )

    except ValueError as exc:
        return error(str(exc))

    try:

        with transaction.atomic():

            for result in results:

                execute("""
                    INSERT INTO soil_test_result (
                        sample_id,
                        parameter_name,
                        measured_value,
                        unit,
                        test_method,
                        tested_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s)

                """, [
                    sample_id,
                    *result
                ])

    except IntegrityError:
        return error("Invalid test result.", 409)

    return JsonResponse({
        "message": "Additional test results saved."
    }, status=201)