import re
import secrets
import uuid
from fastapi import Header
from app.core.config import get_settings
from app.core.errors import AppError

async def require_session(x_session_id: str | None = Header(default=None)) -> str:
    try:
        parsed = uuid.UUID(x_session_id or "")
        if parsed.version != 4:
            raise ValueError
        return str(parsed)
    except ValueError:
        raise AppError(400, "SESSION_REQUIRED", "Требуется корректный идентификатор сессии")

async def require_admin(x_admin_key: str | None = Header(default=None)) -> None:
    expected = get_settings().admin_api_key
    if not expected:
        raise AppError(503, "ADMIN_FORBIDDEN", "Администрирование не настроено")
    if not x_admin_key or not secrets.compare_digest(x_admin_key, expected):
        raise AppError(403, "ADMIN_FORBIDDEN", "Неверный ключ администратора")

def normalize_phone(value: str) -> str:
    cleaned = re.sub(r"[\s()\-]", "", value)
    digits = re.sub(r"\D", "", cleaned)
    if not re.fullmatch(r"\+?\d{10,15}", cleaned) or not 10 <= len(digits) <= 15:
        raise AppError(422, "VALIDATION_ERROR", "Укажите корректный номер телефона")
    return ("+" if cleaned.startswith("+") else "") + digits
