from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
    database_url: str = "sqlite+aiosqlite:///./autofit.db"
    env: str = "dev"
    admin_api_key: str | None = None
    cors_origins: str = DEFAULT_ORIGINS
    cart_ttl_days: int = 30
    max_cart_item_qty: int = 20
    docs_enabled: bool = True
    auto_create_tables: bool = True
    log_level: str = "INFO"

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def validate_runtime(self) -> None:
        if self.env not in {"dev", "prod"}:
            raise ValueError("ENV должен быть dev или prod")
        if self.env == "prod":
            if not self.admin_api_key or len(self.admin_api_key) < 32 or self.admin_api_key == "change-me":
                raise ValueError("В production требуется надёжный ADMIN_API_KEY длиной не менее 32 символов")
            if "*" in self.allowed_origins:
                raise ValueError("Wildcard CORS запрещён в production")

@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.validate_runtime()
    return settings
