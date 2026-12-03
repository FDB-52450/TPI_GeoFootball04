from django.core.management.base import BaseCommand

from apps.ingesta import sync_mock

class Command(BaseCommand):
    help = "Borrar registros de usuarios mock, junto con sus predicciones y otras entidades relacionadas"

    def handle(self, *args, **options):
        sync_mock.delete_mock_users()

        self.stdout.write(self.style.SUCCESS("Eliminacion completa"))