# backend/apps/usuarios/urls.py
from django.urls import path
from . import views

urlpatterns = [
    path("csrf/", views.csrf_token, name="csrf-token"),
    path("login/", views.login_view, name="login"),
    path("logout/", views.logout_view, name="logout"),
    path("session/", views.session_view, name="session"),
    path("register/", views.register_view, name="register"),

    path("predicciones/", views.predictions_list, name="predictions_list"),
    path("predicciones/rankings/", views.predictions_rankings, name="predictions_rankings"),
    path("predicciones/partido/<int:partido_id>/", views.predictions_add_or_remove, name="predictions_add_or_update"),
    path("predicciones/<int:prediccion_id>/", views.predictions_remove, name="predictions_remove"),
]