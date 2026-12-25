import os
from urllib.parse import urlsplit

from aiogram.utils.token import TokenValidationError, validate_token
from dotenv import load_dotenv


def settings():
    load_dotenv()
    token = os.getenv("BOT_TOKEN", "").strip()
    url = os.getenv("WEBAPP_URL", "").strip()
    try:
        validate_token(token)
    except TokenValidationError:
        raise ValueError("Укажите BOT_TOKEN из @BotFather в .env") from None
    try:
        parts = urlsplit(url)
        _ = parts.port
        if (parts.scheme != "https" or not parts.hostname or parts.username
                or parts.hostname in {"localhost", "127.0.0.1", "::1"}
                or any(c.isspace() for c in url)):
            raise ValueError
    except ValueError:
        raise ValueError("Укажите публичный HTTPS-адрес WEBAPP_URL в .env") from None
    return token, url
