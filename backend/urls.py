from django.urls import path, re_path
import frontend_view
import views
import farm_views
import nutrient_views
import rotation_views
import soil_views
import crop_history_views
import application_views
import removal_views
import budget_views
import scenario_views

urlpatterns = [

    # System health
    path(
        "api/health/",
        views.health
    ),

    # Authentication
    path(
        "api/auth/csrf/",
        views.csrf_token
    ),

    path(
        "api/auth/login/",
        views.login
    ),

    path(
        "api/auth/me/",
        views.me
    ),

    path(
        "api/auth/logout/",
        views.logout
    ),

    # Farm management
    path(
        "api/farms/",
        farm_views.farms
    ),

    path(
        "api/farms/<int:farm_id>/",
        farm_views.farm_detail
    ),

    # Plot management
    path(
        "api/farms/<int:farm_id>/plots/",
        farm_views.farm_plots
    ),

    path(
        "api/plots/<int:plot_id>/",
        farm_views.plot_detail
    ),
    
    # FR-05: Nutrient Input Calculation

    path(
        "api/plots/<int:plot_id>/crop-cycles/",
        nutrient_views.crop_cycles
    ),

    path(
        "api/crop-cycles/<int:cycle_id>/nutrient-inputs/",
        nutrient_views.nutrient_inputs
    ),

    # FR-08: Crop Rotation Rule Checking

    path(
        "api/crops/",
        rotation_views.crop_catalogue
    ),

    path(
        "api/rotation/check/",
        rotation_views.check_rotation
    ),
    # FR-02: Soil Sampling and Laboratory Tests

    path(
        "api/soil/plots/",
        soil_views.soil_plots
    ),

    path(
        "api/plots/<int:plot_id>/soil-samples/",
        soil_views.soil_samples
    ),

    path(
        "api/soil-samples/<int:sample_id>/results/",
        soil_views.add_test_results
    ),
        # FR-03: Crop Cycle and Harvest History

    path(
        "api/crop-history/plots/",
        crop_history_views.history_plots
    ),

    path(
        "api/plots/<int:plot_id>/crop-history/",
        crop_history_views.crop_history
    ),

    path(
        "api/crop-cycles/<int:cycle_id>/status/",
        crop_history_views.update_cycle_status
    ),

    path(
        "api/crop-cycles/<int:cycle_id>/harvests/",
        crop_history_views.record_harvest
    ),
    
        # FR-04: Fertiliser and Organic Amendments

    path(
        "api/input-products/",
        application_views.input_products
    ),

    path(
        "api/crop-cycles/<int:cycle_id>/applications/",
        application_views.applications
    ),
    
        # FR-06: Nutrient Removal Calculation

    path(
        "api/crop-cycles/<int:cycle_id>/nutrient-removal/",
        removal_views.nutrient_removal
    ),

    path(
        "api/nutrient-removal/coefficients/",
        removal_views.removal_coefficients
    ),
    
        # FR-07: Nutrient Budgets

    path(
        "api/crop-cycles/<int:cycle_id>/nutrient-budget/",
        budget_views.nutrient_budget
    ),

    path(
        "api/plots/<int:plot_id>/nutrient-budgets/",
        budget_views.plot_budget_comparison
    ),
    
        # FR-09: What-if Scenarios and Reporting

    path(
        "api/plots/<int:plot_id>/scenarios/",
        scenario_views.scenarios
    ),

    path(
        "api/scenarios/<int:scenario_id>/",
        scenario_views.scenario_detail
    ),
    re_path(
        r"^(?:farms|nutrients|rotation|soil|history|applications|removal|budget|scenarios)?/?$",
        frontend_view.index
    ),
]