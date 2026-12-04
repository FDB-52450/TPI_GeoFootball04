import random

from django.contrib.auth import get_user_model
from django.db import transaction

from apps.partidos.models import Partido
from apps.usuarios.models import PartidoPrediccion, PreferenciasNotificacion

MOCK_USER_COUNT = 300
MOCK_USERNAME_PREFIX = "mock_user_"

def sync_mock_users() -> int:
    User = get_user_model()

    with transaction.atomic():
        for user_number in range(1, MOCK_USER_COUNT + 1):
            username = f"{MOCK_USERNAME_PREFIX}{user_number:02d}"
            email = f"{username}@example.invalid"
            user, created = User.objects.get_or_create(
                username=username,
                defaults={"email": email},
            )

            if created:
                user.set_unusable_password()
                user.save(update_fields=["password"])

            PreferenciasNotificacion.objects.get_or_create(usuario=user)


def sync_mock_predictions(match_ids: list[int], excluded_user_id: int | None = None) -> int:
    User = get_user_model()

    usuarios = User.objects.filter(username__startswith=MOCK_USERNAME_PREFIX).order_by("id")

    if excluded_user_id is not None:
        usuarios = usuarios.exclude(pk=excluded_user_id)

    with transaction.atomic():
        for match_id in match_ids:
            partido = Partido.objects.filter(pk=match_id).first()

            if partido is None:
                raise Partido.DoesNotExist(f"Partido with id {match_id} was not found")
            
            for usuario in usuarios:
                rng = random.Random(f"{partido.pk}:{usuario.pk}")
                goles_local = rng.randint(0, 5)
                goles_vis = rng.randint(0, 5)

                prediccion, _ = PartidoPrediccion.objects.get_or_create(
                    usuario = usuario,
                    partido = partido,
                    defaults = {
                        "goles_local": goles_local, "goles_vis": goles_vis,
                    },
                )

                if (
                    partido.estado == Partido.Estado.FINALIZADO
                    and partido.goles_local is not None and partido.goles_vis is not None
                    and prediccion.puntos is None
                ):
                    prediccion._asignar_puntos()
                    prediccion.save(update_fields=["puntos"])

def delete_mock_users():
    # This also deletes their predictions

    User = get_user_model()
    User.objects.filter(username__startswith="mock_user_").delete()