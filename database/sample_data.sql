BEGIN;

-- =====================================================
-- SAFETY CHECK
-- Only run this script against a fresh, empty database.
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM app_user)
        OR EXISTS (SELECT 1 FROM crop)
        OR EXISTS (SELECT 1 FROM input_product)
    THEN
        RAISE EXCEPTION
            'Sample data must be inserted into an empty database.';
    END IF;
END;
$$;


-- =====================================================
-- 1. USERS
-- Subclass records are automatically created by triggers.
--
-- Demo password for all accounts: SoilDemo!2026
-- Passwords are stored as salted PBKDF2 hashes.
-- These accounts are for local demonstrations only.
-- =====================================================

INSERT INTO app_user (
    user_id,
    full_name,
    email,
    password_hash,
    user_role
)
OVERRIDING SYSTEM VALUE
VALUES
(
    1,
    'Abdul Karim',
    'farmer1@soilmemory.example',
    'pbkdf2_sha256$600000$vVXz3WOKw6aEIoGSjNAG3j$EhRbOFXhVrnIq7zgGJUkTE0qSkXcmyx9U/qjdVida6g=',
    'farmer'
),
(
    2,
    'Hasan Ali',
    'farmer2@soilmemory.example',
    'pbkdf2_sha256$600000$80z8Ei1UGCysmUqVFTKsEX$ovWa0qchCfFUxmyVHtCrs3yafmBx633MBqRxs2F/UyI=',
    'farmer'
),
(
    3,
    'Nusrat Jahan',
    'lab@soilmemory.example',
    'pbkdf2_sha256$600000$c4ff6WApr8tFMYAR1W8ub2$Jcfqlty6JPKlfFBx2kA8q0DEE11DOZYAQSPKUDkdO5Q=',
    'soil_lab_user'
),
(
    4,
    'Mahmud Rahman',
    'advisor@soilmemory.example',
    'pbkdf2_sha256$600000$5PmOqE77oC88m5PI2LSBPu$yXFluWdFf3gCk95cnWU3HBhQCQrpKL2KKwnK0rz+wYQ=',
    'agricultural_advisor'
),
(
    5,
    'Sadia Islam',
    'researcher@soilmemory.example',
    'pbkdf2_sha256$600000$JStmR5oGwyP9FMmolTzxsz$7kP1MQfz3dGAyYwy/aBq0nPqMevKKzZc2diyGEcS0kE=',
    'researcher'
),
(
    6,
    'System Administrator',
    'admin@soilmemory.example',
    'pbkdf2_sha256$600000$5xVuY9UX3PFW0gCxkCEmvA$FYongUFJ+vw1pgWiKXG6xMqhFhH+VKLgTiiFv+3vHSI=',
    'system_admin'
);


-- =====================================================
-- 2. FARMS
-- =====================================================

INSERT INTO farm (
    farm_id,
    owner_user_id,
    farm_name,
    location
)
OVERRIDING SYSTEM VALUE
VALUES
(1, 1, 'Green Valley Farm', 'Gazipur, Bangladesh'),
(2, 2, 'Sunrise Agricultural Farm', 'Bogura, Bangladesh');


-- =====================================================
-- 3. PLOTS
-- =====================================================

INSERT INTO plot (
    plot_id,
    farm_id,
    plot_code,
    area_hectares,
    soil_type,
    location_description
)
OVERRIDING SYSTEM VALUE
VALUES
(1, 1, 'GV-001', 1.50, 'Loamy', 'Northern field'),
(2, 1, 'GV-002', 0.80, 'Clay loam', 'Southern field'),
(3, 2, 'SA-001', 2.00, 'Sandy loam', 'Eastern field');


-- =====================================================
-- 4. SOIL SAMPLES
-- All measurements in this script are synthetic.
-- =====================================================

INSERT INTO soil_sample (
    sample_id,
    plot_id,
    sample_code,
    sampling_date,
    depth_cm,
    laboratory_name,
    submitted_by
)
OVERRIDING SYSTEM VALUE
VALUES
(1, 1, 'SM-2025-001', '2025-05-15', 15, 'Demo Soil Lab', 3),
(2, 1, 'SM-2026-001', '2026-04-02', 15, 'Demo Soil Lab', 3),
(3, 2, 'SM-2026-002', '2026-06-20', 15, 'Demo Soil Lab', 3),
(4, 3, 'SM-2026-003', '2026-10-28', 15, 'Demo Soil Lab', 3);


-- =====================================================
-- 5. SOIL TEST RESULTS
-- =====================================================

INSERT INTO soil_test_result (
    sample_id,
    parameter_name,
    measured_value,
    unit,
    test_method,
    tested_at
)
VALUES

-- Plot GV-001: First soil sample
(1, 'pH', 6.2, 'pH', 'Demo Method', '2025-05-18 10:00:00+06'),
(1, 'Nitrogen', 45, 'mg/kg', 'Demo Method', '2025-05-18 10:00:00+06'),
(1, 'Phosphorus', 18, 'mg/kg', 'Demo Method', '2025-05-18 10:00:00+06'),
(1, 'Potassium', 125, 'mg/kg', 'Demo Method', '2025-05-18 10:00:00+06'),
(1, 'Organic Matter', 2.4, '%', 'Demo Method', '2025-05-18 10:00:00+06'),
(1, 'Electrical Conductivity', 0.35, 'dS/m', 'Demo Method', '2025-05-18 10:00:00+06'),

-- Plot GV-001: Second soil sample
(2, 'pH', 6.5, 'pH', 'Demo Method', '2026-04-05 10:00:00+06'),
(2, 'Nitrogen', 42, 'mg/kg', 'Demo Method', '2026-04-05 10:00:00+06'),
(2, 'Phosphorus', 20, 'mg/kg', 'Demo Method', '2026-04-05 10:00:00+06'),
(2, 'Potassium', 118, 'mg/kg', 'Demo Method', '2026-04-05 10:00:00+06'),
(2, 'Organic Matter', 2.6, '%', 'Demo Method', '2026-04-05 10:00:00+06'),
(2, 'Electrical Conductivity', 0.38, 'dS/m', 'Demo Method', '2026-04-05 10:00:00+06'),

-- Plot GV-002
(3, 'pH', 5.8, 'pH', 'Demo Method', '2026-06-23 10:00:00+06'),
(3, 'Nitrogen', 35, 'mg/kg', 'Demo Method', '2026-06-23 10:00:00+06'),
(3, 'Phosphorus', 15, 'mg/kg', 'Demo Method', '2026-06-23 10:00:00+06'),
(3, 'Potassium', 105, 'mg/kg', 'Demo Method', '2026-06-23 10:00:00+06'),
(3, 'Organic Matter', 1.9, '%', 'Demo Method', '2026-06-23 10:00:00+06'),

-- Plot SA-001
(4, 'pH', 6.8, 'pH', 'Demo Method', '2026-10-30 10:00:00+06'),
(4, 'Nitrogen', 50, 'mg/kg', 'Demo Method', '2026-10-30 10:00:00+06'),
(4, 'Phosphorus', 22, 'mg/kg', 'Demo Method', '2026-10-30 10:00:00+06'),
(4, 'Potassium', 140, 'mg/kg', 'Demo Method', '2026-10-30 10:00:00+06'),
(4, 'Organic Matter', 2.8, '%', 'Demo Method', '2026-10-30 10:00:00+06');


-- =====================================================
-- 6. CROP CATALOGUE
-- =====================================================

INSERT INTO crop (
    crop_id,
    crop_name,
    crop_family,
    crop_group,
    description
)
OVERRIDING SYSTEM VALUE
VALUES
(1, 'Rice', 'Poaceae', 'Cereal', 'Rice crop'),
(2, 'Wheat', 'Poaceae', 'Cereal', 'Wheat crop'),
(3, 'Mung Bean', 'Fabaceae', 'Legume', 'Mung bean crop');


-- =====================================================
-- 7. CROP CYCLES
-- =====================================================

INSERT INTO crop_cycle (
    cycle_id,
    plot_id,
    crop_id,
    season_name,
    planting_date,
    harvest_date,
    cycle_status
)
OVERRIDING SYSTEM VALUE
VALUES
(1, 1, 1, '2025 Rice Season', '2025-06-01', '2025-10-15', 'completed'),
(2, 1, 2, '2025-26 Wheat Season', '2025-11-15', '2026-03-20', 'completed'),
(3, 1, 3, '2026 Mung Bean Season', '2026-10-01', NULL, 'active'),
(4, 2, 1, '2026 Rice Season', '2026-07-01', '2026-10-20', 'completed'),
(5, 3, 2, '2026-27 Wheat Season', '2026-11-15', NULL, 'active');


-- =====================================================
-- 8. HARVEST RECORDS
-- =====================================================

INSERT INTO harvest_record (
    cycle_id,
    harvested_quantity,
    quantity_unit,
    harvest_date,
    recorded_by
)
VALUES
(1, 3000, 'kg', '2025-10-15', 1),
(2, 2400, 'kg', '2026-03-20', 1);


-- =====================================================
-- 9. FERTILISER PRODUCTS
-- Fictional compositions for software demonstrations.
-- Percentages represent elemental N, P and K by mass.
-- =====================================================

INSERT INTO input_product (
    product_id,
    product_name,
    product_type,
    nitrogen_pct,
    phosphorus_pct,
    potassium_pct,
    composition_basis,
    supplier_or_source
)
OVERRIDING SYSTEM VALUE
VALUES
(
    1, 'Demo Nitrogen Mix', 'Fertiliser',
    25, 0, 0,
    'Elemental NPK, mass percent',
    'Synthetic demonstration data'
),
(
    2, 'Demo Balanced Mix', 'Fertiliser',
    20, 10, 10,
    'Elemental NPK, mass percent',
    'Synthetic demonstration data'
),
(
    3, 'Demo Potassium Mix', 'Fertiliser',
    0, 0, 20,
    'Elemental NPK, mass percent',
    'Synthetic demonstration data'
);


-- =====================================================
-- 10. FERTILISER APPLICATION RECORDS
-- =====================================================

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

-- Rice cycle
(1, 1, 2, 100, 'kg', '2025-06-15', 1),
(1, 1, 1, 80, 'kg', '2025-07-15', 1),

-- Wheat cycle
(1, 2, 2, 120, 'kg', '2025-12-01', 1),
(1, 2, 3, 40, 'kg', '2026-01-15', 1),

-- Active mung bean cycle
(1, 3, 2, 30, 'kg', '2026-10-15', 1),

-- Rice cycle with missing harvest record
(2, 4, 2, 90, 'kg', '2026-07-15', 1);


-- =====================================================
-- 11. NUTRIENT REMOVAL COEFFICIENTS
-- Synthetic values used only to test our calculations.
-- Unit: kg of nutrient removed per kg of harvested crop.
-- Do not use these as agronomic recommendations.
-- =====================================================

INSERT INTO nutrient_removal_coefficient (
    crop_id,
    nutrient_code,
    coefficient_value,
    unit_basis,
    source_reference,
    version_date
)
VALUES

-- Rice
(1, 'N', 0.012, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),
(1, 'P', 0.003, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),
(1, 'K', 0.004, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),

-- Wheat
(2, 'N', 0.015, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),
(2, 'P', 0.004, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),
(2, 'K', 0.006, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),

-- Mung bean
(3, 'N', 0.030, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),
(3, 'P', 0.005, 'kg/kg', 'Synthetic demonstration data', '2025-01-01'),
(3, 'K', 0.010, 'kg/kg', 'Synthetic demonstration data', '2025-01-01');


-- =====================================================
-- 12. NUTRIENT BUDGETS
-- Net balance is automatically generated.
-- =====================================================

INSERT INTO nutrient_budget (
    cycle_id,
    nutrient_code,
    estimated_input,
    estimated_removal,
    coefficient_version
)
VALUES

-- Rice
(1, 'N', 40, 36, '2025-01-01'),
(1, 'P', 10, 9, '2025-01-01'),
(1, 'K', 10, 12, '2025-01-01'),

-- Wheat
(2, 'N', 24, 36, '2025-01-01'),
(2, 'P', 12, 9.6, '2025-01-01'),
(2, 'K', 20, 14.4, '2025-01-01');


-- =====================================================
-- 13. ROTATION RULES
-- Illustrative rules for demonstrating database queries.
-- Not verified agricultural recommendations.
-- =====================================================

INSERT INTO rotation_rule (
    previous_crop_id,
    next_crop_id,
    rule_type,
    rule_description,
    source_note,
    severity
)
VALUES
(
    1, 3, 'recommendation',
    'Demonstration cereal-to-legume rotation rule.',
    'Synthetic demonstration rule',
    'info'
),
(
    2, 3, 'recommendation',
    'Demonstration wheat-to-legume rotation rule.',
    'Synthetic demonstration rule',
    'info'
),
(
    3, 1, 'recommendation',
    'Demonstration legume-to-cereal rotation rule.',
    'Synthetic demonstration rule',
    'info'
),
(
    1, 1, 'warning',
    'Demonstration warning for consecutive rice cultivation.',
    'Synthetic demonstration rule',
    'medium'
),
(
    2, 2, 'warning',
    'Demonstration warning for consecutive wheat cultivation.',
    'Synthetic demonstration rule',
    'medium'
);


-- =====================================================
-- 14. ROTATION SCENARIOS
-- =====================================================

INSERT INTO rotation_scenario (
    scenario_id,
    plot_id,
    created_by,
    scenario_name,
    baseline_cycle_id,
    status
)
OVERRIDING SYSTEM VALUE
VALUES
(
    1, 1, 1,
    'Mung Bean and Rice Alternative',
    2,
    'draft'
),
(
    2, 1, 1,
    'Repeated Wheat Comparison',
    2,
    'evaluated'
);


-- =====================================================
-- 15. SCENARIO CROPS
-- =====================================================

INSERT INTO scenario_crop (
    scenario_id,
    crop_id,
    sequence_number,
    planned_season,
    planned_start,
    planned_end
)
VALUES

-- Scenario 1
(1, 3, 1, '2027 Mung Bean', '2027-01-01', '2027-04-01'),
(1, 1, 2, '2027 Rice', '2027-06-01', '2027-10-15'),

-- Scenario 2
(2, 2, 1, '2027-28 Wheat', '2027-11-15', '2028-03-20'),
(2, 2, 2, '2028-29 Wheat', '2028-11-15', '2029-03-20');


-- =====================================================
-- 16. SCENARIO RESULTS
-- Rule-only example with no fabricated nutrient estimates.
-- =====================================================

INSERT INTO scenario_result (
    scenario_id,
    warnings_summary,
    assumptions_note
)
VALUES
(
    2,
    'Consecutive wheat crops matched the demonstration warning rule.',
    'Rule-only evaluation. Future input and harvest quantities have not been provided.'
);


-- =====================================================
-- 17. RESET IDENTITY COUNTERS
-- Required because selected identity IDs were inserted
-- explicitly for predictable demonstration relationships.
-- =====================================================

ALTER TABLE app_user
ALTER COLUMN user_id RESTART WITH 7;

ALTER TABLE farm
ALTER COLUMN farm_id RESTART WITH 3;

ALTER TABLE plot
ALTER COLUMN plot_id RESTART WITH 4;

ALTER TABLE soil_sample
ALTER COLUMN sample_id RESTART WITH 5;

ALTER TABLE crop
ALTER COLUMN crop_id RESTART WITH 4;

ALTER TABLE crop_cycle
ALTER COLUMN cycle_id RESTART WITH 6;

ALTER TABLE input_product
ALTER COLUMN product_id RESTART WITH 4;

ALTER TABLE rotation_scenario
ALTER COLUMN scenario_id RESTART WITH 3;


COMMIT;