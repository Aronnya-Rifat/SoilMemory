BEGIN;

-- Additional synthetic crops

INSERT INTO crop (
    crop_name, crop_family, crop_group, description
)
VALUES
(
    'Maize', 'Poaceae', 'Cereal',
    'Synthetic demonstration crop'
),
(
    'Lentil', 'Fabaceae', 'Legume',
    'Synthetic demonstration crop'
)
ON CONFLICT (crop_name) DO NOTHING;


-- Additional fictional fertilizer

INSERT INTO input_product (
    product_name,
    product_type,
    nitrogen_pct,
    phosphorus_pct,
    potassium_pct,
    composition_basis,
    supplier_or_source
)
SELECT
    'SM Demo Balanced 15-5-10',
    'Fertiliser',
    15, 5, 10,
    'Elemental NPK, mass percent',
    'Synthetic demonstration data'
WHERE NOT EXISTS (
    SELECT 1
    FROM input_product
    WHERE product_name = 'SM Demo Balanced 15-5-10'
);


-- Synthetic nutrient removal coefficients

INSERT INTO nutrient_removal_coefficient (
    crop_id,
    nutrient_code,
    coefficient_value,
    unit_basis,
    source_reference,
    version_date
)
SELECT
    c.crop_id,
    v.nutrient,
    v.coefficient,
    'kg/kg',
    'Synthetic demonstration data',
    DATE '2026-01-01'
FROM (
    VALUES
        ('Maize', 'N', 0.014),
        ('Maize', 'P', 0.004),
        ('Maize', 'K', 0.006),
        ('Lentil', 'N', 0.028),
        ('Lentil', 'P', 0.005),
        ('Lentil', 'K', 0.009)
) AS v(crop_name, nutrient, coefficient)
JOIN crop c ON c.crop_name = v.crop_name
ON CONFLICT (
    crop_id, nutrient_code, version_date
) DO NOTHING;


-- Additional rotation rules

INSERT INTO rotation_rule (
    previous_crop_id,
    next_crop_id,
    rule_type,
    rule_description,
    source_note,
    severity
)
SELECT
    c1.crop_id,
    c2.crop_id,
    v.rule_type,
    v.description,
    'Synthetic demonstration rule',
    v.severity
FROM (
    VALUES
        ('Maize', 'Lentil', 'recommendation',
         'Demonstration cereal-to-legume rotation.',
         'info'),

        ('Lentil', 'Maize', 'recommendation',
         'Demonstration legume-to-cereal rotation.',
         'info'),

        ('Maize', 'Maize', 'warning',
         'Demonstration warning for repeated maize cultivation.',
         'medium')
) AS v(previous_crop, next_crop, rule_type, description, severity)
JOIN crop c1 ON c1.crop_name = v.previous_crop
JOIN crop c2 ON c2.crop_name = v.next_crop
WHERE NOT EXISTS (
    SELECT 1
    FROM rotation_rule r
    WHERE r.previous_crop_id = c1.crop_id
      AND r.next_crop_id = c2.crop_id
      AND r.rule_type = v.rule_type
);


-- Additional farm histories for both farmers

DO $$
DECLARE
    v_i INTEGER;
    v_j INTEGER;

    v_owner INTEGER;
    v_lab INTEGER;
    v_farm INTEGER;
    v_plot INTEGER;
    v_sample INTEGER;
    v_maize INTEGER;
    v_lentil INTEGER;
    v_product INTEGER;
    v_cycle1 INTEGER;
    v_cycle2 INTEGER;
    v_scenario INTEGER;

    v_farm_name TEXT;
    v_sample_date DATE;

BEGIN

    SELECT user_id INTO STRICT v_lab
    FROM app_user
    WHERE email = 'lab@soilmemory.example';

    SELECT crop_id INTO STRICT v_maize
    FROM crop WHERE crop_name = 'Maize';

    SELECT crop_id INTO STRICT v_lentil
    FROM crop WHERE crop_name = 'Lentil';

    SELECT product_id INTO STRICT v_product
    FROM input_product
    WHERE product_name = 'SM Demo Balanced 15-5-10';

    FOR v_i IN 1..2 LOOP

        SELECT user_id INTO STRICT v_owner
        FROM app_user
        WHERE email = FORMAT(
            'farmer%s@soilmemory.example', v_i
        );

        v_farm_name := CASE
            WHEN v_i = 1 THEN 'Meadow Research Farm'
            ELSE 'Riverbank Agricultural Farm'
        END;

        -- Prevent duplicate demonstration farms
        IF EXISTS (
            SELECT 1 FROM farm
            WHERE owner_user_id = v_owner
              AND farm_name = v_farm_name
        ) THEN
            CONTINUE;
        END IF;


        -- Farm

        INSERT INTO farm (
            owner_user_id, farm_name, location
        )
        VALUES (
            v_owner,
            v_farm_name,
            CASE
                WHEN v_i = 1 THEN 'Gazipur, Bangladesh'
                ELSE 'Rajshahi, Bangladesh'
            END
        )
        RETURNING farm_id INTO v_farm;


        -- Plot

        INSERT INTO plot (
            farm_id,
            plot_code,
            area_hectares,
            soil_type,
            location_description
        )
        VALUES (
            v_farm,
            'SM-FINAL-01',
            1.5 + v_i * 0.25,
            'Loamy',
            'Demonstration agricultural plot'
        )
        RETURNING plot_id INTO v_plot;


        -- Two soil samples per plot

        FOR v_j IN 1..2 LOOP

            v_sample_date := CASE
                WHEN v_j = 1 THEN DATE '2025-11-01'
                ELSE DATE '2026-10-01'
            END;

            INSERT INTO soil_sample (
                plot_id,
                sample_code,
                sampling_date,
                depth_cm,
                laboratory_name,
                submitted_by
            )
            VALUES (
                v_plot,
                FORMAT('SM-FINAL-%s-%s', v_i, v_j),
                v_sample_date,
                15,
                'Demo Soil Lab',
                v_lab
            )
            RETURNING sample_id INTO v_sample;


            INSERT INTO soil_test_result (
                sample_id,
                parameter_name,
                measured_value,
                unit,
                test_method,
                tested_at
            )
            VALUES
            (
                v_sample, 'pH',
                6.0 + v_j * 0.2,
                'pH', 'Demo Method', v_sample_date + 3
            ),
            (
                v_sample, 'Nitrogen',
                40 + v_j * 3,
                'mg/kg', 'Demo Method', v_sample_date + 3
            ),
            (
                v_sample, 'Phosphorus',
                18 + v_j,
                'mg/kg', 'Demo Method', v_sample_date + 3
            ),
            (
                v_sample, 'Potassium',
                120 + v_j * 5,
                'mg/kg', 'Demo Method', v_sample_date + 3
            ),
            (
                v_sample, 'Organic Matter',
                2.2 + v_j * 0.2,
                '%', 'Demo Method', v_sample_date + 3
            );

        END LOOP;


        -- Completed maize cycle

        INSERT INTO crop_cycle (
            plot_id, crop_id, season_name,
            planting_date, harvest_date, cycle_status
        )
        VALUES (
            v_plot, v_maize, '2025-26 Maize Season',
            '2025-12-01', '2026-04-01', 'completed'
        )
        RETURNING cycle_id INTO v_cycle1;


        -- Completed lentil cycle

        INSERT INTO crop_cycle (
            plot_id, crop_id, season_name,
            planting_date, harvest_date, cycle_status
        )
        VALUES (
            v_plot, v_lentil, '2026 Lentil Season',
            '2026-05-01', '2026-08-15', 'completed'
        )
        RETURNING cycle_id INTO v_cycle2;


        -- Current active cycle

        INSERT INTO crop_cycle (
            plot_id, crop_id, season_name,
            planting_date, cycle_status
        )
        VALUES (
            v_plot, v_maize, '2026-27 Maize Season',
            '2026-11-15', 'active'
        );


        -- Harvest records

        INSERT INTO harvest_record (
            cycle_id,
            harvested_quantity,
            quantity_unit,
            harvest_date,
            recorded_by
        )
        VALUES
        (
            v_cycle1, 2500, 'kg',
            '2026-04-01', v_owner
        ),
        (
            v_cycle2, 600, 'kg',
            '2026-08-15', v_owner
        );


        -- Fertilizer applications

        INSERT INTO application_record (
            plot_id,
            cycle_id,
            product_id,
            applied_quantity,
            quantity_unit,
            application_date,
            recorded_by
        )
        VALUES
        (
            v_plot, v_cycle1, v_product,
            200, 'kg', '2026-01-01', v_owner
        ),
        (
            v_plot, v_cycle2, v_product,
            120, 'kg', '2026-06-01', v_owner
        );


        -- Calculated nutrient budget snapshots
        -- Net balances are generated automatically.

        INSERT INTO nutrient_budget (
            cycle_id,
            nutrient_code,
            estimated_input,
            estimated_removal,
            coefficient_version
        )
        VALUES
        (v_cycle1, 'N', 30, 35, '2026-01-01'),
        (v_cycle1, 'P', 10, 10, '2026-01-01'),
        (v_cycle1, 'K', 20, 15, '2026-01-01'),

        (v_cycle2, 'N', 18, 16.8, '2026-01-01'),
        (v_cycle2, 'P', 6, 3, '2026-01-01'),
        (v_cycle2, 'K', 12, 5.4, '2026-01-01');


        -- Evaluated rotation scenario

        INSERT INTO rotation_scenario (
            plot_id,
            created_by,
            scenario_name,
            baseline_cycle_id,
            status
        )
        VALUES (
            v_plot,
            v_owner,
            'Maize Rotation Comparison',
            v_cycle2,
            'evaluated'
        )
        RETURNING scenario_id INTO v_scenario;


        INSERT INTO scenario_crop (
            scenario_id,
            crop_id,
            sequence_number,
            planned_season,
            planned_start,
            planned_end
        )
        VALUES
        (
            v_scenario, v_maize, 1,
            '2027 Maize',
            '2027-05-01', '2027-08-01'
        ),
        (
            v_scenario, v_maize, 2,
            '2027-28 Maize',
            '2027-11-01', '2028-03-01'
        );


        INSERT INTO scenario_result (
            scenario_id,
            warnings_summary,
            assumptions_note
        )
        VALUES (
            v_scenario,
            'Consecutive maize crops matched a demonstration warning rule.',
            'Rule-only evaluation using synthetic demonstration data.'
        );

    END LOOP;

END;
$$;

COMMIT;