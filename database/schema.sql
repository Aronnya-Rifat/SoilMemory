BEGIN;

-- =====================================================
-- MODULE 1: USER MANAGEMENT
-- =====================================================

CREATE TABLE app_user (
    user_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    phone VARCHAR(30),

    user_role VARCHAR(30) NOT NULL
        CHECK (user_role IN (
            'farmer',
            'soil_lab_user',
            'agricultural_advisor',
            'researcher',
            'system_admin'
        )),

    account_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (account_status IN (
            'active', 'inactive', 'suspended'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- User subclasses

CREATE TABLE farmer (
    user_id INTEGER PRIMARY KEY
        REFERENCES app_user(user_id) ON DELETE CASCADE
);

CREATE TABLE soil_lab_user (
    user_id INTEGER PRIMARY KEY
        REFERENCES app_user(user_id) ON DELETE CASCADE
);

CREATE TABLE agricultural_advisor (
    user_id INTEGER PRIMARY KEY
        REFERENCES app_user(user_id) ON DELETE CASCADE
);

CREATE TABLE researcher (
    user_id INTEGER PRIMARY KEY
        REFERENCES app_user(user_id) ON DELETE CASCADE
);

CREATE TABLE system_admin (
    user_id INTEGER PRIMARY KEY
        REFERENCES app_user(user_id) ON DELETE CASCADE
);


-- =====================================================
-- MODULE 2: FARM AND PLOT MANAGEMENT
-- =====================================================

CREATE TABLE farm (
    farm_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    owner_user_id INTEGER NOT NULL
        REFERENCES farmer(user_id),

    farm_name VARCHAR(150) NOT NULL,
    location TEXT NOT NULL,
    registration_date DATE NOT NULL DEFAULT CURRENT_DATE,

    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive'))
);


CREATE TABLE plot (
    plot_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    farm_id INTEGER NOT NULL
        REFERENCES farm(farm_id),

    plot_code VARCHAR(50) NOT NULL,

    area_hectares NUMERIC(12, 4) NOT NULL
        CHECK (area_hectares > 0),

    soil_type VARCHAR(100),
    location_description TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),

    UNIQUE (farm_id, plot_code)
);


-- =====================================================
-- MODULE 3: SOIL HISTORY MANAGEMENT
-- =====================================================

CREATE TABLE soil_sample (
    sample_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    plot_id INTEGER NOT NULL
        REFERENCES plot(plot_id),

    sample_code VARCHAR(50) NOT NULL UNIQUE,
    sampling_date DATE NOT NULL,

    depth_cm NUMERIC(8, 2) NOT NULL
        CHECK (depth_cm > 0),

    laboratory_name VARCHAR(150) NOT NULL,

    submitted_by INTEGER NOT NULL
        REFERENCES soil_lab_user(user_id)
);


CREATE TABLE soil_test_result (
    result_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    sample_id INTEGER NOT NULL
        REFERENCES soil_sample(sample_id),

    parameter_name VARCHAR(100) NOT NULL,
    measured_value NUMERIC(14, 4) NOT NULL,
    unit VARCHAR(50) NOT NULL,
    test_method VARCHAR(150),
    tested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Validate soil pH
    CHECK (
        LOWER(TRIM(parameter_name)) <> 'ph'
        OR measured_value BETWEEN 0 AND 14
    ),

    -- Nutrient concentrations cannot be negative
    CHECK (
        LOWER(TRIM(parameter_name)) NOT IN (
            'nitrogen',
            'phosphorus',
            'potassium',
            'organic matter'
        )
        OR measured_value >= 0
    )
);


-- =====================================================
-- MODULE 4: CROP HISTORY MANAGEMENT
-- =====================================================

CREATE TABLE crop (
    crop_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    crop_name VARCHAR(100) NOT NULL UNIQUE,
    crop_family VARCHAR(100),
    crop_group VARCHAR(100),
    description TEXT
);


CREATE TABLE crop_cycle (
    cycle_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    plot_id INTEGER NOT NULL
        REFERENCES plot(plot_id),

    crop_id INTEGER NOT NULL
        REFERENCES crop(crop_id),

    season_name VARCHAR(100),
    planting_date DATE NOT NULL,
    harvest_date DATE,

    cycle_status VARCHAR(20) NOT NULL DEFAULT 'planned'
        CHECK (cycle_status IN (
            'planned',
            'active',
            'completed',
            'cancelled'
        )),

    CHECK (
        harvest_date IS NULL
        OR harvest_date >= planting_date
    ),

    UNIQUE (cycle_id, plot_id)
);


CREATE TABLE harvest_record (
    harvest_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    cycle_id INTEGER NOT NULL
        REFERENCES crop_cycle(cycle_id),

    harvested_quantity NUMERIC(14, 4) NOT NULL
        CHECK (harvested_quantity > 0),

    quantity_unit VARCHAR(30) NOT NULL,
    harvest_date DATE NOT NULL,

    recorded_by INTEGER NOT NULL
        REFERENCES app_user(user_id)
);


-- =====================================================
-- MODULE 5: NUTRIENT MANAGEMENT
-- =====================================================

CREATE TABLE input_product (
    product_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    product_name VARCHAR(150) NOT NULL,
    product_type VARCHAR(100) NOT NULL,

    nitrogen_pct NUMERIC(5, 2)
        CHECK (nitrogen_pct BETWEEN 0 AND 100),

    phosphorus_pct NUMERIC(5, 2)
        CHECK (phosphorus_pct BETWEEN 0 AND 100),

    potassium_pct NUMERIC(5, 2)
        CHECK (potassium_pct BETWEEN 0 AND 100),

    composition_basis VARCHAR(100) NOT NULL,
    supplier_or_source VARCHAR(150)
);


CREATE TABLE application_record (
    application_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    plot_id INTEGER NOT NULL
        REFERENCES plot(plot_id),

    cycle_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL
        REFERENCES input_product(product_id),

    applied_quantity NUMERIC(14, 4) NOT NULL
        CHECK (applied_quantity > 0),

    quantity_unit VARCHAR(30) NOT NULL,
    application_date DATE NOT NULL,

    recorded_by INTEGER NOT NULL
        REFERENCES app_user(user_id),

    -- The crop cycle must belong to the selected plot
    FOREIGN KEY (cycle_id, plot_id)
        REFERENCES crop_cycle(cycle_id, plot_id)
);


CREATE TABLE nutrient_removal_coefficient (
    coefficient_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    crop_id INTEGER NOT NULL
        REFERENCES crop(crop_id),

    nutrient_code VARCHAR(10) NOT NULL
        CHECK (nutrient_code IN ('N', 'P', 'K')),

    coefficient_value NUMERIC(14, 6) NOT NULL
        CHECK (coefficient_value >= 0),

    unit_basis VARCHAR(100) NOT NULL,
    source_reference TEXT NOT NULL,
    version_date DATE NOT NULL,

    UNIQUE (crop_id, nutrient_code, version_date)
);


CREATE TABLE nutrient_budget (
    budget_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    cycle_id INTEGER NOT NULL
        REFERENCES crop_cycle(cycle_id),

    nutrient_code VARCHAR(10) NOT NULL
        CHECK (nutrient_code IN ('N', 'P', 'K')),

    estimated_input NUMERIC(14, 4) NOT NULL
        CHECK (estimated_input >= 0),

    estimated_removal NUMERIC(14, 4) NOT NULL
        CHECK (estimated_removal >= 0),

    net_estimated_balance NUMERIC(14, 4)
        GENERATED ALWAYS AS (
            estimated_input - estimated_removal
        ) STORED,

    calculation_date TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    coefficient_version DATE NOT NULL
);


-- =====================================================
-- MODULE 6: CROP ROTATION MANAGEMENT
-- =====================================================

CREATE TABLE rotation_rule (
    rule_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    previous_crop_id INTEGER NOT NULL
        REFERENCES crop(crop_id),

    next_crop_id INTEGER NOT NULL
        REFERENCES crop(crop_id),

    rule_type VARCHAR(30) NOT NULL
        CHECK (rule_type IN ('recommendation', 'warning')),

    rule_description TEXT NOT NULL,
    source_note TEXT,

    severity VARCHAR(20) NOT NULL
        CHECK (severity IN ('info', 'low', 'medium', 'high'))
);


CREATE TABLE rotation_scenario (
    scenario_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    plot_id INTEGER NOT NULL
        REFERENCES plot(plot_id),

    created_by INTEGER NOT NULL
        REFERENCES app_user(user_id),

    scenario_name VARCHAR(150) NOT NULL,
    baseline_cycle_id INTEGER,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'evaluated')),

    -- Optional baseline cycle must belong to the same plot
    FOREIGN KEY (baseline_cycle_id, plot_id)
        REFERENCES crop_cycle(cycle_id, plot_id)
);


CREATE TABLE scenario_crop (
    scenario_crop_id INTEGER
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    scenario_id INTEGER NOT NULL
        REFERENCES rotation_scenario(scenario_id),

    crop_id INTEGER NOT NULL
        REFERENCES crop(crop_id),

    sequence_number INTEGER NOT NULL
        CHECK (sequence_number > 0),

    planned_season VARCHAR(100),
    planned_start DATE,
    planned_end DATE,

    UNIQUE (scenario_id, sequence_number),

    CHECK (
        planned_end IS NULL
        OR planned_start IS NULL
        OR planned_end >= planned_start
    )
);


CREATE TABLE scenario_result (
    scenario_result_id INTEGER
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    scenario_id INTEGER NOT NULL
        REFERENCES rotation_scenario(scenario_id),

    nutrient_code VARCHAR(10)
        CHECK (nutrient_code IN ('N', 'P', 'K')),

    estimated_input NUMERIC(14, 4)
        CHECK (estimated_input >= 0),

    estimated_removal NUMERIC(14, 4)
        CHECK (estimated_removal >= 0),

    net_estimated_balance NUMERIC(14, 4)
        GENERATED ALWAYS AS (
            estimated_input - estimated_removal
        ) STORED,

    warnings_summary TEXT,
    assumptions_note TEXT,

    calculated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    -- Allow rule-only evaluations without nutrient estimates
    CHECK (
        (
            nutrient_code IS NULL
            AND estimated_input IS NULL
            AND estimated_removal IS NULL
            AND warnings_summary IS NOT NULL
        )
        OR
        (
            nutrient_code IS NOT NULL
            AND estimated_input IS NOT NULL
            AND estimated_removal IS NOT NULL
        )
    )
);


-- =====================================================
-- USER SPECIALIZATION TRIGGERS
-- =====================================================

-- Automatically create the appropriate subclass record.

CREATE FUNCTION create_user_subtype()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    CASE NEW.user_role
        WHEN 'farmer' THEN
            INSERT INTO farmer(user_id)
            VALUES (NEW.user_id);

        WHEN 'soil_lab_user' THEN
            INSERT INTO soil_lab_user(user_id)
            VALUES (NEW.user_id);

        WHEN 'agricultural_advisor' THEN
            INSERT INTO agricultural_advisor(user_id)
            VALUES (NEW.user_id);

        WHEN 'researcher' THEN
            INSERT INTO researcher(user_id)
            VALUES (NEW.user_id);

        WHEN 'system_admin' THEN
            INSERT INTO system_admin(user_id)
            VALUES (NEW.user_id);
    END CASE;

    RETURN NEW;
END;
$$;


CREATE TRIGGER trg_create_user_subtype
AFTER INSERT ON app_user
FOR EACH ROW
EXECUTE FUNCTION create_user_subtype();


-- Prevent changing an existing user's specialization.

CREATE FUNCTION prevent_user_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.user_role IS DISTINCT FROM OLD.user_role THEN
        RAISE EXCEPTION
            'An existing user role cannot be changed directly.';
    END IF;

    RETURN NEW;
END;
$$;


CREATE TRIGGER trg_prevent_role_change
BEFORE UPDATE OF user_role ON app_user
FOR EACH ROW
EXECUTE FUNCTION prevent_user_role_change();


-- Prevent users from belonging to incorrect subclasses.

CREATE FUNCTION validate_user_subtype()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    actual_role TEXT;
BEGIN

    IF TG_OP = 'DELETE' THEN
        IF EXISTS (
            SELECT 1
            FROM app_user
            WHERE user_id = OLD.user_id
        ) THEN
            RAISE EXCEPTION
                'Cannot delete the subclass of an existing user.';
        END IF;

        RETURN OLD;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
            RAISE EXCEPTION
                'Cannot change a subclass user ID.';
        END IF;
    END IF;

    SELECT user_role
    INTO actual_role
    FROM app_user
    WHERE user_id = NEW.user_id;

    IF actual_role IS DISTINCT FROM TG_TABLE_NAME::TEXT THEN
        RAISE EXCEPTION
            'User role does not match the selected subclass.';
    END IF;

    RETURN NEW;

END;
$$;


CREATE TRIGGER trg_validate_farmer
BEFORE INSERT OR UPDATE OR DELETE ON farmer
FOR EACH ROW
EXECUTE FUNCTION validate_user_subtype();

CREATE TRIGGER trg_validate_soil_lab_user
BEFORE INSERT OR UPDATE OR DELETE ON soil_lab_user
FOR EACH ROW
EXECUTE FUNCTION validate_user_subtype();

CREATE TRIGGER trg_validate_agricultural_advisor
BEFORE INSERT OR UPDATE OR DELETE ON agricultural_advisor
FOR EACH ROW
EXECUTE FUNCTION validate_user_subtype();

CREATE TRIGGER trg_validate_researcher
BEFORE INSERT OR UPDATE OR DELETE ON researcher
FOR EACH ROW
EXECUTE FUNCTION validate_user_subtype();

CREATE TRIGGER trg_validate_system_admin
BEFORE INSERT OR UPDATE OR DELETE ON system_admin
FOR EACH ROW
EXECUTE FUNCTION validate_user_subtype();
CREATE OR REPLACE FUNCTION validate_completed_cycle_applications()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    IF NEW.cycle_status = 'completed'
       AND NEW.harvest_date IS NOT NULL
       AND EXISTS (
           SELECT 1
           FROM application_record
           WHERE cycle_id = NEW.cycle_id
             AND application_date > NEW.harvest_date
       )
    THEN

        RAISE EXCEPTION
            'Input application occurs after final harvest.'
        USING
            ERRCODE = '23514',
            CONSTRAINT = 'ck_completed_cycle_application_dates';

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS
    trg_validate_completed_cycle_applications
ON crop_cycle;


CREATE TRIGGER trg_validate_completed_cycle_applications
BEFORE UPDATE OF cycle_status, harvest_date
ON crop_cycle
FOR EACH ROW
EXECUTE FUNCTION validate_completed_cycle_applications();

COMMIT;