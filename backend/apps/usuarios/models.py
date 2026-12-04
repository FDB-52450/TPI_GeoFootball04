# apps/usuarios/models.py
from django.conf import settings
from django.db import models

from apps.catalogo.models import Equipo, Competicion
from apps.partidos.models import Partido

class PreferenciasNotificacion(models.Model):
    usuario = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="preferencias")

    notif_jornada = models.BooleanField(default=True)
    notif_resumen_diario = models.BooleanField(default=True)
    notif_previa = models.BooleanField(default=False)
    notif_inicio = models.BooleanField(default=True)
    notif_gol = models.BooleanField(default=True)
    notif_fin = models.BooleanField(default=True)


class FavoritoEquipo(models.Model):
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favoritos_equipo")
    equipo = models.ForeignKey(Equipo, on_delete=models.CASCADE, related_name="favoritos")
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["usuario", "equipo"],
                name="unico_favorito_equipo",
            )
        ]


class FavoritoCompeticion(models.Model):
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favoritos_competicion")
    competicion = models.ForeignKey(Competicion, on_delete=models.CASCADE, related_name="favoritos")
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["usuario", "competicion"],
                name="unico_favorito_competicion",
            )
        ]


class Notificacion(models.Model):
    class Tipo(models.TextChoices):
        JORNADA = "JORNADA", "Inicio de jornada"
        RESUMEN = "RESUMEN", "Resumen del día"
        PREVIA = "PREVIA", "Partido por comenzar"
        INICIO = "INICIO", "Inicio del partido"
        GOL = "GOL", "Gol"
        FIN = "FIN", "Final del partido"

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notificaciones")
    tipo = models.CharField(max_length=10, choices=Tipo.choices)
    clave = models.CharField(max_length=120)  # p. ej. "gol:3759090335:1-0"
    mensaje = models.CharField(max_length=255)
    creada_en = models.DateTimeField(auto_now_add=True)
    leida = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["usuario", "clave"], name="unica_notificacion_por_clave"),
        ]


class PartidoPrediccion(models.Model):
    class Resultado(models.TextChoices):
        LOCAL = "L", "Gana local"
        EMPATE = "E", "Empate"
        VISITANTE = "V", "Gana visitante"

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="predicciones")
    partido = models.ForeignKey(Partido, on_delete=models.CASCADE, related_name="predicciones")
    goles_local = models.PositiveSmallIntegerField(null=True, blank=True)
    goles_vis = models.PositiveSmallIntegerField(null=True, blank=True)

    puntos = models.PositiveSmallIntegerField(null=True, blank=True, default=None)
    creada_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["usuario", "partido"], name="unica_prediccion_por_partido"),
            models.CheckConstraint(
                condition=(
                    models.Q(goles_local__isnull=True, goles_vis__isnull=True)
                    | models.Q(goles_local__isnull=False, goles_vis__isnull=False)
                ),
                name="marcador_completo_o_vacio",
            ),
        ]

    def _asignar_puntos(self):
        if self.partido.estado != "FINALIZADO":
            return None

        if self.resultado == self.partido.resultado:
            if self.partido.goles_local == self.goles_local and self.partido.goles_vis == self.goles_vis:
                self.puntos = 3
            else:
                self.puntos = 1
        else:
            self.puntos = 0

    @property
    def resultado(self):        
        if self.goles_vis == self.goles_local:
            return self.Resultado.EMPATE
        elif self.goles_local > self.goles_vis:
            return self.Resultado.LOCAL
        elif self.goles_vis > self.goles_local:
            return self.Resultado.VISITANTE
