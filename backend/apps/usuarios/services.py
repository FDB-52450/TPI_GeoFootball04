# apps/usuarios/services.py
from django.contrib.auth import get_user_model
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, F, IntegerField, Q, Sum, Value, When
from django.contrib.auth.models import User

from .models import PreferenciasNotificacion, PartidoPrediccion
from apps.partidos.models import Partido

Usuario = get_user_model()

class CredencialesInvalidas(Exception):
    pass

class ContrasenaInvalida(Exception):
    def __init__(self, mensajes: list[str]):
        self.mensajes = mensajes
        super().__init__("; ".join(mensajes))

class UsernameOcupado(Exception):
    pass

class ResourceNotFound(Exception):
    def __init__(self, resource: str, resource_id: int):
        self.resource = resource
        self.resource_id = resource_id
        super().__init__(f"{resource} with id {resource_id} was not found")

class PartidoCerrado(Exception):
    pass

class AccesoDenegado(Exception):
    pass

#region Usuarios
def autenticar(request, username: str, password: str):
    user = authenticate(request, username=username, password=password)

    if user is None:
        raise CredencialesInvalidas()
    
    return user


def crear_usuario(username: str, password: str, email: str) -> User:
    candidato = Usuario(username=username, email=email)

    try:
        validate_password(password, user=candidato)
    except ValidationError as exc:
        raise ContrasenaInvalida(exc.messages) from exc

    try:
        with transaction.atomic():
            user = Usuario.objects.create_user(
                username=username, email=email, password=password,
            )
            PreferenciasNotificacion.objects.create(usuario=user)
    except IntegrityError as exc:
        if Usuario.objects.filter(username=username).exists():
            raise UsernameOcupado() from exc
        raise

    return user
#endregion

#region Predicciones
def get_predictions(usuario: User, count: int | None):
    predicciones = (
        PartidoPrediccion.objects
        .filter(usuario=usuario)
        .select_related(
            "partido", "partido__equipo_local", "partido__equipo_visitante"
        )
        .order_by(
            "-partido__fecha", "partido__minuto_actual", "partido__minuto_etiqueta", "partido__id"
        )
    )

    ultimas_predicciones = predicciones[:count] if count is not None else predicciones

    return {
        'total_predicciones': predicciones.count(),
        'total_puntos': predicciones.aggregate(total=Sum("puntos"))["total"] or 0,
        'ultimas_predicciones': [
            {
                'id': predic.id,
                'partido': {
                    'id': predic.partido.id,
                    'equipo_local': {
                        'id': predic.partido.equipo_local.id,
                        'nombre': predic.partido.equipo_local.nombre,
                        'imagen': predic.partido.equipo_local.escudo_url
                    },
                    'equipo_visitante': {
                        'id': predic.partido.equipo_visitante.id,
                        'nombre': predic.partido.equipo_visitante.nombre,
                        'imagen': predic.partido.equipo_visitante.escudo_url
                    },
                    'goles_local': predic.partido.goles_local,
                    'goles_visitante': predic.partido.goles_vis,
                    'estado': predic.partido.estado,
                    'fecha': predic.partido.fecha
                },
                'resultado': predic.resultado,
                'goles_local': predic.goles_local,
                'goles_visitante': predic.goles_vis,
                'puntos': predic.puntos
            }

            for predic in ultimas_predicciones
        ]
    }

def get_predictions_ranking(
    temporada_id: int | None = None, competicion_id: int | None = None,
    count: int | None = 20, min_predicciones: int = 10
) -> list[dict]:
    predicciones = PartidoPrediccion.objects.filter(puntos__isnull=False)

    if min_predicciones is None:
        min_predicciones = 10

    if temporada_id is not None:
        predicciones = predicciones.filter(partido__temporada_id=temporada_id)

    if competicion_id is not None:
        predicciones = predicciones.filter(
            partido__temporada__competicion_id=competicion_id
        )

    resultado_correcto = (
        Q(
            goles_local__gt=F("goles_vis"),
            partido__goles_local__gt=F("partido__goles_vis"),
        )
        | Q(
            goles_local=F("goles_vis"),
            partido__goles_local=F("partido__goles_vis"),
        )
        | Q(
            goles_local__lt=F("goles_vis"),
            partido__goles_local__lt=F("partido__goles_vis"),
        )
    )
    marcador_correcto = Q(
        goles_local=F("partido__goles_local"),
        goles_vis=F("partido__goles_vis"),
    )

    rankings = list(
        predicciones.values("usuario_id", "usuario__username")
        .annotate(
            puntos_totales=Sum("puntos"),
            predicciones_totales=Count("id"),
            resultados_correctos=Sum(
                Case(
                    When(resultado_correcto, then=Value(1)),
                    default=Value(0),
                    output_field=IntegerField(),
                )
            ),
            marcadores_correctos=Count("id", filter=marcador_correcto),
        )
        .order_by("-puntos_totales", "usuario_id")
    )

    if count is not None:
        rankings = rankings[:count]

    resultado = []
    posicion = 0
    puntos_anteriores = None

    for indice, ranking in enumerate(rankings, start=1):
        if ranking["puntos_totales"] != puntos_anteriores:
            posicion = indice
            puntos_anteriores = ranking["puntos_totales"]

        total_predicciones = ranking["predicciones_totales"]

        if total_predicciones >= min_predicciones:
            resultado.append(
                {
                    "posicion": posicion,
                    "usuario": {
                        "id": ranking["usuario_id"],
                        "username": ranking["usuario__username"],
                    },
                    "puntos_totales": ranking["puntos_totales"],
                    "predicciones_totales": total_predicciones,
                    "precision_resultado": round(
                        ranking["resultados_correctos"] / total_predicciones * 100,
                        2,
                    ),
                    "precision_marcador": round(
                        ranking["marcadores_correctos"] / total_predicciones * 100,
                        2,
                    ),
                }
            )

    return {
        'total_predicciones': len(predicciones),
        'total_puntos': sum(p.puntos for p in predicciones if p.puntos is not None),
        'total_partidos_predecidos': len({p.partido for p in predicciones}),
        'posiciones': resultado
    }



def crear_o_actualizar_prediccion(usuario: User, partido_id: int, goles_local: int, goles_vis: int):
    partido = Partido.objects.filter(pk=partido_id).first()

    if partido is None:
        raise ResourceNotFound("partido", partido_id)

    if partido.estado != Partido.Estado.PROGRAMADO:
        raise PartidoCerrado()
    
    prediccion, creada = PartidoPrediccion.objects.update_or_create(
        usuario=usuario,
        partido=partido,
        defaults={"goles_local": goles_local, "goles_vis": goles_vis},
    )

    return {
        'id': prediccion.id,
        'partido': {
            'id': prediccion.partido.id
        },
        'resultado': prediccion.resultado,
        'goles_local': prediccion.goles_local,
        'goles_vis': prediccion.goles_vis,
        'puntos': prediccion.puntos,
        'creada': creada
    }

def borrar_prediccion(usuario: User, prediccion_id: int):
    prediccion = PartidoPrediccion.objects.filter(pk=prediccion_id, usuario=usuario).first()

    if prediccion is None:
        raise ResourceNotFound("prediccion", prediccion_id)

    if prediccion.partido.estado != Partido.Estado.PROGRAMADO:
        raise PartidoCerrado()

    prediccion.delete()
#endregion