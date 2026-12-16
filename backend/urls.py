from django.urls import path, re_path
import frontend_view
import views
import farm_views
import nutrient_views
import rotation_views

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
    
    re_path(
        r"^(?:farms|nutrients|rotation)?/?$",
        frontend_view.index
    ),
]