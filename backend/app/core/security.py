import asyncio
import re
import secrets
import time
import uuid
from collections import defaultdict, deque
from fastapi import Header, Request
from app.core.config import get_settings
from app.core.errors import AppError

_admin_failures: dict[str, deque[float]] = defaultdict(deque)
_admin_failure_lock = asyncio.Lock()

async def require_session(x_session_id: str | None = Header(default=None)) -> str:
    try:
        parsed = uuid.UUID(x_session_id or "")
        if parsed.version != 4:
            raise ValueError
        return str(parsed)
    except ValueError:
        raise AppError(400, "SESSION_REQUIRED", "Требуется корректный идентификатор сессии")

async def require_admin(
    request: Request,
    x_admin_key: str | None = Header(default=None),
) -> None:
    expected = get_settings().admin_api_key
    if not expected:
        raise AppError(503, "ADMIN_FORBIDDEN", "Администрирование не настроено")
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    async with _admin_failure_lock:
        attempts = _admin_failures[ip]
        while attempts and attempts[0] <= now - 60:
            attempts.popleft()
        if len(attempts) >= 5:
            retry = max(1, int(60 - (now - attempts[0])))
            raise AppError(
                429, "RATE_LIMITED", "Слишком много попыток, повторите позже",
                headers={"Retry-After": str(retry)},
            )
    if not x_admin_key or not secrets.compare_digest(x_admin_key, expected):
        async with _admin_failure_lock:
            attempts = _admin_failures[ip]
            while attempts and attempts[0] <= time.monotonic() - 60:
                attempts.popleft()
            attempts.append(time.monotonic())
        raise AppError(403, "ADMIN_FORBIDDEN", "Доступ запрещён")

def normalize_phone(value: str) -> str:
    cleaned = re.sub(r"[\\s()\\-]", "", value)
    digits = re.sub(r"\\D", "", cleaned)
    if not re.fullmatch(r"\\+?\\d{10,15}", cleaned) or not 10 <= len(digits) <= 15:
        raise AppError(422, "VALIDATION_ERROR", "Укажите корректный номер телефона")
    return ("+" if cleaned.startswith("+") else "") + digits
