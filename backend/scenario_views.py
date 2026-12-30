import json

from decimal import Decimal, InvalidOperation

from django.core.serializers.json import DjangoJSONEncoder
from django.db import IntegrityError, transaction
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
    required_text,
    optional_text
)

from crop_history_views import (
    get_plot,
    is_active,
    validate_date
)

from removal_views import get_removal_cycle

from budget_views import (
    calculate_budget,
    round_mass,
    MAX_BUDGET_VALUE
)


NUTRIENTS = ("N", "P", "K")


def optional_amount(value, field):

    if value is None or value == "":
        return None

    try:

        amount = Decimal(str(value))

        if not amount.is_finite():
            raise ValueError

        if not 0 <= amount <= MAX_BUDGET_VALUE:
            raise ValueError

        if amount.as_tuple().exponent < -4:
            raise ValueError

        return amount

    except (InvalidOperation, ValueError):

        raise ValueError(
            f"{field} must be a non-negative quantity "
            "with up to four decimal places."
        )


def optional_date(value, field):

    if value is None or value == "":
        return None

    return validate_date(value, field)


# Evaluate consecutive crop pairs against stored rules.

def evaluate_rotation(crop_ids, crop_map):

    summary = {
        "recommendation": 0,
        "warning": 0,
        "unknown": 0
    }

    results = []

    if len(crop_ids) >= 2:

        rules = fetch_all("""
            SELECT
                rule_id,
                previous_crop_id,
                next_crop_id,
                rule_type,
                rule_description,
                source_note,
                severity

            FROM rotation_rule

            WHERE previous_crop_id = ANY(%s)
              AND next_crop_id = ANY(%s)

            ORDER BY rule_id
        """, [
            crop_ids,
            crop_ids
        ])

        rule_map = {}

        for rule in rules:

            key = (
                rule["previous_crop_id"],
                rule["next_crop_id"]
            )

            rule_map.setdefault(key, []).append(rule)

        for previous_id, next_id in zip(
            crop_ids,
            crop_ids[1:]
        ):

            matched = rule_map.get(
                (previous_id, next_id),
                []
            )

            if not matched:

                status = "unknown"

            elif any(
                rule["rule_type"] == "warning"
                for rule in matched
            ):

                status = "warning"

            else:

                status = "recommendation"

            summary[status] += 1

            results.append({

                "previous_crop": crop_map[previous_id],

                "next_crop": crop_map[next_id],

                "status": status,

                "rules": matched

            })

    return {

        "sequence": [
            crop_map[crop_id]
            for crop_id in crop_ids
        ],

        "results": results,

        "summary": summary

    }


# Calculate projected nutrient balances.

def project_nutrients(plans):

    today = timezone.localdate()

    crop_ids = [
        plan["crop_id"]
        for plan in plans
    ]

    coefficients = fetch_all("""
        SELECT DISTINCT ON (
            crop_id,
            nutrient_code
        )

            crop_id,
            nutrient_code,
            coefficient_value,
            unit_basis,
            source_reference,
            version_date

        FROM nutrient_removal_coefficient

        WHERE crop_id = ANY(%s)
          AND version_date <= %s

        ORDER BY

            crop_id,
            nutrient_code,
            version_date DESC

    """, [
        crop_ids,
        today
    ])

    coefficient_map = {

        (
            coefficient["crop_id"],
            coefficient["nutrient_code"]
        ): coefficient

        for coefficient in coefficients
    }

    for plan in plans:

        plan["removal_details"] = {}

        for code in NUTRIENTS:

            coefficient = coefficient_map.get(
                (plan["crop_id"], code)
            )

            removal = None

            if (
                plan["harvest_kg"] is not None
                and coefficient is not None
                and coefficient["unit_basis"].strip().lower()
                    == "kg/kg"
            ):

                removal = (
                    plan["harvest_kg"]
                    * coefficient["coefficient_value"]
                )

            plan["removal_details"][code] = {

                "coefficient": coefficient,

                "estimated_removal_kg": removal

            }

    projections = {}

    for code in NUTRIENTS:

        input_values = [

            plan["inputs"][code]

            for plan in plans
        ]

        removal_values = [

            plan["removal_details"][code][
                "estimated_removal_kg"
            ]

            for plan in plans
        ]

        estimated_input = None
        estimated_removal = None
        balance = None

        if all(
            value is not None
            for value in input_values
        ):

            estimated_input = round_mass(
                sum(input_values, Decimal("0"))
            )

        if all(
            value is not None
            for value in removal_values
        ):

            estimated_removal = round_mass(
                sum(removal_values, Decimal("0"))
            )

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

        projections[code] = {

            "estimated_input_kg": estimated_input,

            "estimated_removal_kg": estimated_removal,

            "net_balance_kg": balance,

            "status": status

        }

    return projections


# List or evaluate scenarios for a selected plot.

@require_http_methods(["GET", "POST"])
def scenarios(request, plot_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    plot = get_plot(plot_id, user)

    if plot is None:

        return error("Plot not found.", 404)

    if request.method == "GET":

        records = fetch_all("""
            SELECT
                scenario_id,
                scenario_name,
                baseline_cycle_id,
                created_at,
                status

            FROM rotation_scenario

            WHERE plot_id = %s

            ORDER BY created_at DESC, scenario_id DESC
        """, [plot_id])

        return JsonResponse({

            "scenarios": records

        })

    if user["user_role"] != "farmer":

        return error(
            "Only farmers can create scenarios.",
            403
        )

    if not is_active(plot):

        return error("The farm or plot is inactive.")

    crops = fetch_all("""
        SELECT crop_id, crop_name
        FROM crop
    """)

    crop_map = {

        crop["crop_id"]: crop["crop_name"]

        for crop in crops
    }

    try:

        data = read_json(request)

        name = required_text(
            data, "scenario_name", 150
        )

        baseline_id = data.get("baseline_cycle_id")

        baseline = None

        if baseline_id is not None:

            if type(baseline_id) is not int:

                raise ValueError("Invalid baseline cycle.")

            baseline = get_removal_cycle(
                baseline_id,
                user
            )

            if (
                baseline is None
                or baseline["plot_id"] != plot_id
                or baseline["cycle_status"] != "completed"
            ):

                raise ValueError(
                    "Select a completed baseline cycle "
                    "belonging to this plot."
                )

        rows = data.get("crops")

        if not isinstance(rows, list):

            raise ValueError("A planned crop sequence is required.")

        if not 1 <= len(rows) <= 10:

            raise ValueError("Select between 1 and 10 planned crops.")

        if baseline is None and len(rows) < 2:

            raise ValueError(
                "Select at least two crops when no baseline is chosen."
            )

        plans = []

        previous_end = (
            baseline["harvest_date"]
            if baseline else None
        )

        for index, row in enumerate(rows, start=1):

            if not isinstance(row, dict):

                raise ValueError("Invalid crop sequence.")

            crop_id = row.get("crop_id")

            if (
                type(crop_id) is not int
                or crop_id not in crop_map
            ):

                raise ValueError(
                    f"Select a valid crop in position {index}."
                )

            start = optional_date(
                row.get("planned_start"),
                "Planned start"
            )

            end = optional_date(
                row.get("planned_end"),
                "Planned end"
            )

            if start and end and end < start:

                raise ValueError(
                    "Planned end cannot precede planned start."
                )

            if (
                start
                and previous_end
                and start <= previous_end
            ):

                raise ValueError(
                    "Planned crop periods must follow "
                    "the preceding known harvest or end date."
                )

            if end:
                previous_end = end

            plans.append({

                "crop_id": crop_id,

                "crop_name": crop_map[crop_id],

                "sequence_number": index,

                "planned_season": optional_text(
                    row, "planned_season", 100
                ),

                "planned_start": start,

                "planned_end": end,

                "harvest_kg": optional_amount(
                    row.get("harvest_kg"),
                    "Expected harvest"
                ),

                "inputs": {

                    "N": optional_amount(
                        row.get("input_n"), "Nitrogen input"
                    ),

                    "P": optional_amount(
                        row.get("input_p"), "Phosphorus input"
                    ),

                    "K": optional_amount(
                        row.get("input_k"), "Potassium input"
                    )

                }

            })

    except ValueError as exc:

        return error(str(exc))

    planned_ids = [
        plan["crop_id"]
        for plan in plans
    ]

    if baseline:

        proposed_ids = [
            baseline["crop_id"],
            *planned_ids
        ]

    else:

        proposed_ids = planned_ids

    # Retrieve actual completed crop history.

    recorded_cycles = fetch_all("""
        SELECT
            cycle_id,
            crop_id,
            season_name,
            planting_date,
            harvest_date

        FROM crop_cycle

        WHERE plot_id = %s
          AND cycle_status = 'completed'

        ORDER BY planting_date, cycle_id
    """, [plot_id])

    recorded_ids = []

    for cycle in recorded_cycles:

        recorded_ids.append(cycle["crop_id"])

        if baseline_id == cycle["cycle_id"]:
            break

    recorded_rotation = evaluate_rotation(
        recorded_ids,
        crop_map
    )

    proposed_rotation = evaluate_rotation(
        proposed_ids,
        crop_map
    )

    projections = project_nutrients(plans)

    baseline_budget = None

    if baseline:

        baseline_budget = {

            "cycle": baseline,

            "budget": calculate_budget(baseline)

        }

    summary = proposed_rotation["summary"]

    warnings_summary = (
        f"{summary['recommendation']} recommendations; "
        f"{summary['warning']} warning transitions; "
        f"{summary['unknown']} unknown transitions."
    )

    # Store the evaluation snapshot and all assumptions
    # inside the existing assumptions_note column.

    metadata = {

        "format_version": 1,

        "plans": plans,

        "baseline": baseline_budget,

        "recorded_rotation": recorded_rotation,

        "proposed_rotation": proposed_rotation,

        "projections": projections,

        "coefficient_as_of": timezone.localdate(),

        "note": (
            "Projected inputs and harvests are user assumptions. "
            "Missing assumptions remain unknown. "
            "Scenario totals may cover multiple crop cycles, "
            "while the baseline budget covers one cycle."
        )

    }

    try:

        with transaction.atomic():

            scenario = fetch_one("""
                INSERT INTO rotation_scenario (
                    plot_id,
                    created_by,
                    scenario_name,
                    baseline_cycle_id,
                    status
                )

                VALUES (
                    %s, %s, %s, %s, 'evaluated'
                )

                RETURNING scenario_id
            """, [
                plot_id,
                user["user_id"],
                name,
                baseline_id
            ])

            scenario_id = scenario["scenario_id"]

            for plan in plans:

                fetch_one("""
                    INSERT INTO scenario_crop (
                        scenario_id,
                        crop_id,
                        sequence_number,
                        planned_season,
                        planned_start,
                        planned_end
                    )

                    VALUES (
                        %s, %s, %s, %s, %s, %s
                    )

                    RETURNING scenario_crop_id
                """, [
                    scenario_id,
                    plan["crop_id"],
                    plan["sequence_number"],
                    plan["planned_season"],
                    plan["planned_start"],
                    plan["planned_end"]
                ])

            # Rule-only result also preserves the report metadata.

            fetch_one("""
                INSERT INTO scenario_result (
                    scenario_id,
                    warnings_summary,
                    assumptions_note
                )

                VALUES (%s, %s, %s)

                RETURNING scenario_result_id
            """, [
                scenario_id,
                warnings_summary,
                json.dumps(
                    metadata,
                    cls=DjangoJSONEncoder
                )
            ])

            # Save complete nutrient projections separately.

            for code, values in projections.items():

                if values["status"] != "calculated":
                    continue

                fetch_one("""
                    INSERT INTO scenario_result (
                        scenario_id,
                        nutrient_code,
                        estimated_input,
                        estimated_removal
                    )

                    VALUES (
                        %s, %s, %s, %s
                    )

                    RETURNING scenario_result_id
                """, [
                    scenario_id,
                    code,
                    values["estimated_input_kg"],
                    values["estimated_removal_kg"]
                ])

    except IntegrityError:

        return error("Could not save scenario.", 409)

    return JsonResponse({

        "message": "Scenario evaluated and saved successfully.",

        "scenario_id": scenario_id

    }, status=201)


# Retrieve a saved scenario report.

@require_GET
def scenario_detail(request, scenario_id):

    user, denied = get_farm_user(request)

    if denied is not None:
        return denied

    scenario = fetch_one("""
        SELECT
            rs.*,
            p.plot_code,
            f.farm_name,
            u.full_name AS created_by_name

        FROM rotation_scenario rs

        JOIN plot p
            ON rs.plot_id = p.plot_id

        JOIN farm f
            ON p.farm_id = f.farm_id

        JOIN app_user u
            ON rs.created_by = u.user_id

        WHERE rs.scenario_id = %s

          AND (
              f.owner_user_id = %s
              OR %s = 'system_admin'
          )
    """, [
        scenario_id,
        user["user_id"],
        user["user_role"]
    ])

    if scenario is None:

        return error("Scenario not found.", 404)

    crops = fetch_all("""
        SELECT
            sc.*,
            c.crop_name

        FROM scenario_crop sc

        JOIN crop c
            ON sc.crop_id = c.crop_id

        WHERE sc.scenario_id = %s

        ORDER BY sc.sequence_number
    """, [scenario_id])

    results = fetch_all("""
        SELECT *
        FROM scenario_result
        WHERE scenario_id = %s

        ORDER BY scenario_result_id
    """, [scenario_id])

    metadata = None

    for result in results:

        if (
            result["nutrient_code"] is None
            and result["assumptions_note"]
        ):

            try:

                parsed = json.loads(
                    result["assumptions_note"]
                )

                if (
                    isinstance(parsed, dict)
                    and parsed.get("format_version") == 1
                ):

                    metadata = parsed
                    break

            except (ValueError, TypeError):

                # Older demonstration records contain plain text.

                continue

    return JsonResponse({

        "scenario": scenario,

        "crops": crops,

        "results": results,

        "metadata": metadata

    })