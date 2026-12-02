# apps/usuarios/services.py
from django.contrib.auth import get_user_model
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.contrib.auth.models import User

from .models import PreferenciasNotificacion

Usuario = get_user_model()

class CredencialesInvalidas(Exception):
    pass

class ContrasenaInvalida(Exception):
    def __init__(self, mensajes: list[str]):
        self.mensajes = mensajes
        super().__init__("; ".join(mensajes))

class UsernameOcupado(Exception):
    pass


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