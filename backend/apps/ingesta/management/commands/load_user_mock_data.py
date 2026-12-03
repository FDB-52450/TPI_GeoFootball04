from django.core.management.base import BaseCommand

from apps.ingesta import tasks

class Command(BaseCommand):
    help = "Guardar informacion mock sobre usuarios y predicciones"

    def handle(self, *args, **options):
        tasks.sincronizar_usuarios_mock()

        self.stdout.write(self.style.SUCCESS("Carga de datos mock completa"))