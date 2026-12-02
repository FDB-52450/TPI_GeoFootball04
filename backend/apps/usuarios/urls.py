# backend/apps/usuarios/urls.py
from django.urls import path
from . import views

urlpatterns = [
    path("csrf/", views.csrf_token, name="csrf-token"),
    path("login/", views.login_view, name="login"),
    path("logout/", views.logout_view, name="logout"),
    path("session/", views.session_view, name="session"),
    path("register/", views.register_view, name="register")
]