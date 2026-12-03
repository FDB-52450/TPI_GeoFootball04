from django.utils import timezone
from django.conf import settings
from django.db.models import Q
from celery import shared_task

from apps.ingesta import sync
from apps.ingesta import sync_mock
from ..partidos.models import Partido

def sincronizar_catalogo():
    comp_ids = None
    season_ids = None
    team_ids = None
    # 126 (not found) / 138, 144, 145 (country mismatch) / 194 (name mismatch)

    if settings.USE_MOCK_DATA:
        comp_ids = ['15']  # Premier League
        season_ids = ['103535']  # Season 2026/2027 (Premier League)
        team_ids = ['57']  # Arsenal FC (Premier League)

    sync.sync_confederations()
    sync.sync_countries()
    sync.sync_leagues()
    sync.sync_seasons(comp_ids)
    sync.sync_teams(comp_ids, season_ids)
    sync.sync_team_data_and_venues(team_ids)


def sincronizar_partidos():
    comp_ids = None
    season_ids = None
    match_ids = None
    player_ids = None
    semanas = None
    load_full_team_data = True

    if settings.USE_MOCK_DATA:
        comp_ids = ['15']  # Premier League
        season_ids = ['103535']  # Season 2026/2027 (Premier League)
        match_ids = ['']
        player_ids = None
        semanas = [1]
        load_full_team_data = False

    sync.sync_matches(comp_ids, season_ids, load_full_team_data)
    sync.sync_match_detail(match_ids, comp_ids, season_ids, semanas)
    sync.sync_player_detail(player_ids)

def sincronizar_usuarios_mock():
    match_id = 121
    excluded_user_id = None

    if settings.USE_MOCK_DATA:
        match_id = None
        excluded_user_id = None

    sync_mock.sync_mock_users()
    sync_mock.sync_mock_predictions(match_id, excluded_user_id)


# Tasks utilizadas para sincronizar datos automaticamente (Celery)
@shared_task
def refrescar_partidos_del_dia():
    """Corre una vez al día: trae el calendario de partidos."""
    return sync.refresh_current_matches()


@shared_task
def sondear_partidos_en_vivo():
    """Refresh when matches are due/live and detail-sync live matches that disappear."""

    ahora = timezone.now()
    hoy = timezone.localdate()

    estados_en_vivo = (
        Partido.Estado.EN_JUEGO,
        Partido.Estado.MEDIO_TIEMPO,
    )
    partidos_que_requieren_sondeo = list(
        Partido.objects.filter(fecha__date=hoy)
        .filter(
            Q(estado__in=estados_en_vivo)
            | Q(estado=Partido.Estado.PROGRAMADO, fecha__lte=ahora)
        )
        .only("api_id", "estado")
    )

    if not partidos_que_requieren_sondeo:
        return {"refrescado": False, "detalles_sincronizados": 0}

    ids_en_vivo_anteriores = {
        partido.api_id
        for partido in partidos_que_requieren_sondeo
        if partido.estado in estados_en_vivo
    }

    ids_en_vivo_actuales = set(refrescar_partidos_del_dia())
    ids_que_salieron_de_vivo = ids_en_vivo_anteriores - ids_en_vivo_actuales

    if ids_que_salieron_de_vivo:
        sync.sync_match_detail(match_ids=sorted(ids_que_salieron_de_vivo))
        sync.update_prediction_scores(ids_que_salieron_de_vivo)

    return {
        "refrescado": True,
        "detalles_sincronizados": len(ids_que_salieron_de_vivo),
    }
