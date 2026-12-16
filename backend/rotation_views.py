from django.http import JsonResponse

from django.views.decorators.http import (
    require_GET,
    require_POST
)

from database import fetch_all

from views import (
    error,
    read_json,
    get_current_user
)


@require_GET
def crop_catalogue(request):

    user = get_current_user(request)

    if user is None:

        return error("Authentication required.", 401)

    crops = fetch_all("""
        SELECT
            crop_id,
            crop_name,
            crop_family,
            crop_group

        FROM crop

        ORDER BY crop_name
    """)

    return JsonResponse({
        "crops": crops
    })


@require_POST
def check_rotation(request):

    user = get_current_user(request)

    if user is None:

        return error("Authentication required.", 401)


    try:
        data = read_json(request)

    except ValueError as exc:

        return error(str(exc))


    crop_ids = data.get("crop_ids")

    if not isinstance(crop_ids, list):

        return error("A crop sequence is required.")


    if not 2 <= len(crop_ids) <= 20:

        return error("Select between 2 and 20 crops.")


    if any(
        type(crop_id) is not int or crop_id <= 0
        for crop_id in crop_ids
    ):

        return error("Invalid crop IDs.")


    crops = fetch_all("""
        SELECT
            crop_id,
            crop_name
        FROM crop
    """)

    crop_map = {
        crop["crop_id"]: crop["crop_name"]
        for crop in crops
    }


    for crop_id in crop_ids:

        if crop_id not in crop_map:

            return error("One or more crops do not exist.")


    results = []

    summary = {
        "recommendation": 0,
        "warning": 0,
        "unknown": 0
    }


    # Evaluate consecutive pairs in the proposed sequence.

    for index in range(len(crop_ids) - 1):

        previous_id = crop_ids[index]

        next_id = crop_ids[index + 1]


        rules = fetch_all("""
            SELECT
                rr.rule_id,

                previous_crop.crop_name AS previous_crop,

                next_crop.crop_name AS next_crop,

                rr.rule_type,
                rr.rule_description,
                rr.severity,
                rr.source_note

            FROM rotation_rule rr

            JOIN crop previous_crop

                ON rr.previous_crop_id =
                   previous_crop.crop_id

            JOIN crop next_crop

                ON rr.next_crop_id =
                   next_crop.crop_id

            WHERE rr.previous_crop_id = %s
              AND rr.next_crop_id = %s

            ORDER BY rr.rule_id
        """, [
            previous_id,
            next_id
        ])


        if not rules:

            status = "unknown"

        elif any(
            rule["rule_type"] == "warning"
            for rule in rules
        ):

            status = "warning"

        else:

            status = "recommendation"


        summary[status] += 1


        results.append({
            "previous_crop": crop_map[previous_id],
            "next_crop": crop_map[next_id],
            "status": status,
            "rules": rules
        })


    return JsonResponse({
        "crop_sequence": [
            crop_map[crop_id]
            for crop_id in crop_ids
        ],
        "results": results,
        "summary": summary,
        "note": "Results are based on stored rotation rules, not guaranteed agricultural outcomes."
    })