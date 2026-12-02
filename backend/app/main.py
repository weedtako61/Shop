import asyncio
import json
import logging
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError

from app.api.health import router as health_router
from app.api.v1 import admin_extended as admin, cart, catalog, orders
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.logging import configure_logging
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.seed import seed_database
from app.services.store import cleanup_carts

settings = get_settings()
configure_logging(settings.log_level)
logger = logging.getLogger("autofit")
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

async def cleanup_loop(stop_event: asyncio.Event) -> None:
    while not stop_event.is_set():
        try:
            async with SessionLocal() as session:
                await cleanup_carts(session, settings.cart_ttl_days)
        except Exception as exc:
            logger.error(json.dumps({"event": "cart_cleanup_failed", "error_type": type(exc).__name__}, ensure_ascii=False))
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=86400)
        except TimeoutError:
            continue

@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.env == "dev" and settings.auto_create_tables:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
    await seed_database()
    stop_event = asyncio.Event()
    task = asyncio.create_task(cleanup_loop(stop_event))
    app.state.cleanup_task = task
    try:
        yield
    finally:
        stop_event.set()
        await task
        await engine.dispose()

def create_app() -> FastAPI:
    app = FastAPI(
        title="AUTOFIT API",
        version="1.0.0",
        docs_url="/docs" if settings.docs_enabled else None,
        redoc_url="/redoc" if settings.docs_enabled else None,
        openapi_url="/openapi.json" if settings.docs_enabled else None,
        lifespan=lifespan,
    )
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Session-ID", "X-Admin-Key", "Idempotency-Key"],
        expose_headers=["X-Request-ID"],
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.url.path.startswith("/static/"):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        if request.url.path.startswith("/api/v1/admin"):
            response.headers["Cache-Control"] = "no-store"
        logger.info(json.dumps({
            "event": "request", "request_id": request_id,
            "method": request.method, "path": request.url.path,
            "status": response.status_code,
        }, ensure_ascii=False))
        return response

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        content = {"detail": exc.detail, "code": exc.code, "errors": None}
        if exc.items is not None:
            content["items"] = exc.items
        return JSONResponse(status_code=exc.status_code, headers=exc.headers, content=content)

    @app.exception_handler(HTTPException)
    async def http_error_handler(request: Request, exc: HTTPException):
        return JSONResponse(status_code=exc.status_code, headers=exc.headers, content={
            "detail": str(exc.detail), "code": "HTTP_ERROR", "errors": None,
        })

    @app.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError):
        details = []
        for error in exc.errors():
            field = ".".join(str(part) for part in error.get("loc", []) if part not in {"body", "query", "path", "header"})
            message = "Обязательное поле" if error.get("type") == "missing" else "Некорректное значение"
            details.append({"field": field, "message": message})
        return JSONResponse(status_code=422, content={
            "detail": "Проверьте корректность заполнения полей",
            "code": "VALIDATION_ERROR", "errors": details,
        })

    @app.exception_handler(IntegrityError)
    async def integrity_handler(request: Request, exc: IntegrityError):
        return JSONResponse(status_code=409, content={
            "detail": "Операция конфликтует с существующими данными",
            "code": "SLUG_CONFLICT", "errors": None,
        })

    @app.exception_handler(Exception)
    async def internal_handler(request: Request, exc: Exception):
        request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
        logger.error(json.dumps({
            "event": "unhandled_error", "request_id": request_id,
            "error_type": type(exc).__name__,
        }, ensure_ascii=False))
        return JSONResponse(status_code=500, content={
            "detail": "Внутренняя ошибка сервера", "code": "INTERNAL_ERROR",
            "errors": None, "request_id": request_id,
        })

    app.include_router(health_router)
    app.include_router(catalog.router, prefix="/api/v1")
    app.include_router(cart.router, prefix="/api/v1")
    app.include_router(orders.router, prefix="/api/v1")
    app.include_router(admin.router, prefix="/api/v1")
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
    return app

app = create_app()
