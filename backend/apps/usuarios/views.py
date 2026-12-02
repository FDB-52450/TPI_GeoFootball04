# backend/apps/usuarios/views.py
import json

from django.contrib.auth import login as auth_login, logout as auth_logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.http import require_GET, require_POST

from . import services

def _parametro_texto(data: dict, campo: str) -> str:
    valor = data.get(campo)

    if not isinstance(valor, str) or not valor.strip():
        return ""
    
    return valor

def _datos_usuario(user) -> dict:
    return {
        "id": user.pk,
        "username": user.get_username(),
        "email": user.email,
    }

@require_GET
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})

#region Login/Logout
@require_POST
def login_view(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Expected a JSON object."}, status=400)

    username = _parametro_texto(data, 'username')
    password = _parametro_texto(data, 'password')

    if not username or not password:
        return JsonResponse({"detail": "Username and password are required."}, status=400)

    try:
        user = services.autenticar(request, username, password)
    except services.CredencialesInvalidas:
        return JsonResponse({"detail": "Invalid username or password."}, status=401)

    auth_login(request, user)

    return JsonResponse({
        "user": _datos_usuario(user),
        "csrfToken": get_token(request),
    })

@require_POST
def logout_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False, "user": None}, status = 401)
    
    auth_logout(request)

    return JsonResponse({"detail": "Logged out.", "csrfToken": get_token(request)})
#endregion

#region Registro
@require_POST
def register_view(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Expected a JSON object."}, status=400)

    username = _parametro_texto(data, "username").strip()
    password = _parametro_texto(data, "password")
    email = _parametro_texto(data, "email").strip()

    if not username or not password:
        return JsonResponse({"detail": "Username and password are required."}, status=400)

    try:
        user = services.crear_usuario(username, password, email)
    except services.ContrasenaInvalida as exc:
        return JsonResponse({"errors": exc.mensajes}, status=400)
    except services.UsernameOcupado:
        return JsonResponse({"detail": "That username is already taken."}, status=409)

    auth_login(request, user)
    
    return JsonResponse({
        "user": _datos_usuario(user),
        "csrfToken": get_token(request),
    }, status=201)
#endregion

@require_GET
def session_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False, "user": None})

    return JsonResponse({
        "authenticated": True,
        "user": _datos_usuario(request.user),
    })