# backend/apps/usuarios/views.py
import json

from django.contrib.auth import login as auth_login, logout as auth_logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from django.contrib.auth.decorators import login_required

from . import services

def _parametro_texto(data: dict, campo: str) -> str:
    valor = data.get(campo)

    if not isinstance(valor, str) or not valor.strip():
        return ""
    
    return valor

def _parametro_numero(data: dict, campo: str, solo_positivo: bool = True) -> int:
    valor = data.GET.get(campo)

    if not valor:
        return None
    try:
        num = int(valor)

        if solo_positivo:
            if num >= 0:
                return num
            else:
                raise ValueError(f"{campo} debe ser un entero positivo")
        else:
            return num
    except ValueError:
        raise ValueError(f"{campo} debe ser un entero.")


def _resource_not_found(error: services.ResourceNotFound) -> JsonResponse:
    return JsonResponse(
        {
            "error": {
                "code": "resource_not_found",
                "resource": error.resource,
                "id": error.resource_id,
            }
        },

        status=404,
    )

#region Usuarios
def _datos_usuario(user) -> dict:
    return {
        "id": user.pk,
        "username": user.get_username(),
        "email": user.email,
    }

@require_GET
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})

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

@require_GET
def session_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False, "user": None})

    return JsonResponse({
        "authenticated": True,
        "user": _datos_usuario(request.user),
    })
#endregion

#region Predicciones
@login_required
@require_GET
def predictions_list(request):
    # Returns a list of all recent predictions made by an user
    # Requieres authentication before being accessed
    # Parameters: count

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Expected a JSON object."}, status=400)

    try:
        count = _parametro_numero(request, 'count')
    except ValueError as exc:
        return JsonResponse({"detail": str(exc)}, status=400)

    predicciones = services.get_predictions(usuario = request.user, count = count)

    return JsonResponse(
        {
            "predicciones": predicciones,
            "pagination": None,
        }
    )

@require_GET
def predictions_rankings(request):
    # Returns a list of all global rankings regarding predictions
    # Doesn't requiere authentication
    # Parameters: competicion_id, temporada_id, count, min_predictions

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Expected a JSON object."}, status=400)

    try:
        competicion_id = _parametro_numero(request, 'competicion_id')
        temporada_id = _parametro_numero(request, 'temporada_id')
        count = _parametro_numero(request, 'count')
        min_predicciones = _parametro_numero(request, 'min_predicciones')
    except ValueError as exc:
        return JsonResponse({"detail": str(exc)}, status=400)

    rankings = services.get_predictions_ranking(
        competicion_id = competicion_id, temporada_id = temporada_id, count = count, min_predicciones = min_predicciones
    )

    return JsonResponse(
        {
            "rankings": rankings,
            "pagination": None,
        }
    )

@login_required
@require_http_methods(["PUT"])
def predictions_add_or_remove(request, partido_id: int):
    # Allows user to create a prediction for a match
    # Returns prediction created
    # Requieres authentication
    # Parameters: partido_id

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Expected a JSON object."}, status=400)

    try:
        goles_local = _parametro_numero(request, 'goles_local')
        goles_vis = _parametro_numero(request, 'goles_vis')
    except ValueError as exc:
        return JsonResponse({"detail": str(exc)}, status=400)

    if goles_local is None or goles_vis is None:
        return JsonResponse(
            {"detail": "Both home and away goals are required."},
            status=400,
        )

    try:
        prediccion = services.crear_o_actualizar_prediccion(request.user, partido_id, goles_local, goles_vis)
    except services.ResourceNotFound as error:
        return _resource_not_found(error)
    except services.PartidoCerrado:
        return JsonResponse({"detail": "No se pueden crear predicciones durante o luego del partido."}, status=409)

    return JsonResponse({"prediccion": prediccion}, status=201 if prediccion['creada'] else 200)

@login_required
@require_http_methods(["DELETE"])
def predictions_remove(request, prediccion_id: int):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"detail": "Expected a JSON object."}, status=400)

    try:
        services.borrar_prediccion(request.user, prediccion_id)
    except services.ResourceNotFound as error:
        return _resource_not_found(error)
    except services.PartidoCerrado:
        return JsonResponse({"detail": "No se pueden crear predicciones durante o luego del partido."}, status=409)

    return JsonResponse({"details": f'Prediccion {prediccion_id} borrada con exito.'}, status=200)

#endregion