from django.urls import path

from .views import (
    admin_feedback_view,
    admin_plans_view,
    admin_summary_view,
    destination_detail_view,
    destinations_view,
    feedback_view,
    integrations_geocode_view,
    integrations_places_view,
    integrations_travel_view,
    integrations_weather_view,
    nlp_parse_view,
    plan_detail_view,
    planner_generate_view,
    plans_view,
    profile_view,
    recommendations_view,
)

urlpatterns = [
    path("planner/generate/", planner_generate_view, name="planner-generate"),
    path("profile/", profile_view, name="profile"),
    path("plans/", plans_view, name="plans"),
    path("plans/<str:plan_id>/", plan_detail_view, name="plan-detail"),
    path("feedback/", feedback_view, name="feedback"),
    path("destinations/", destinations_view, name="destinations"),
    path("destinations/<slug:slug>/", destination_detail_view, name="destination-detail"),
    path("nlp/parse/", nlp_parse_view, name="nlp-parse"),
    path("recommendations/", recommendations_view, name="recommendations"),
    path("integrations/maps/geocode/", integrations_geocode_view, name="integrations-geocode"),
    path("integrations/maps/places/", integrations_places_view, name="integrations-places"),
    path("integrations/weather/", integrations_weather_view, name="integrations-weather"),
    path("integrations/travel/", integrations_travel_view, name="integrations-travel"),
    path("admin/summary/", admin_summary_view, name="admin-summary"),
    path("admin/feedback/", admin_feedback_view, name="admin-feedback"),
    path("admin/plans/", admin_plans_view, name="admin-plans"),
]
