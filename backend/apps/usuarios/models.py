# apps/usuarios/models.py
from django.conf import settings
from django.db import models

class PreferenciasNotificacion(models.Model):
    usuario = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="preferencias")

    notif_jornada = models.BooleanField(default=True)
    notif_resumen_diario = models.BooleanField(default=True)
    notif_previa = models.BooleanField(default=False)
    notif_inicio = models.BooleanField(default=True)
    notif_gol = models.BooleanField(default=True)
    notif_fin = models.BooleanField(default=True)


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