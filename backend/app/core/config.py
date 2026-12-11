from pathlib import Path
from typing import ClassVar

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    db_host: str
    db_port: int
    db_user: str
    db_password: str
    db_name: str
    DATABASE_URL: str
    TEST_DATABASE_URL: str | None

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int

    MAIL_USERNAME: str
    MAIL_PASSWORD: str
    MAIL_FROM: str
    MAIL_PORT: int = 587
    MAIL_SERVER: str = "smtp.gmail.com"
    MAIL_STARTTLS: bool = True
    MAIL_SSL_TLS: bool = False

    REFRESH_COOKIE_NAME: ClassVar[str] = "refresh_token"
    REFRESH_COOKIE_PATH: ClassVar[str] = "/api/v1/auth"
    REFRESH_COOKIE_MAX_AGE: ClassVar[int] = 7 * 24 * 60 * 60

    COOKIE_SECURE: ClassVar[bool] = False
    COOKIE_SAMESITE: ClassVar[str] = "lax"

    ADMIN_EMAIL: str | None = None
    ADMIN_USERNAME: str | None = None
    ADMIN_PASSWORD: str | None = None

    RECRUITER_EMAIL: str | None = None
    RECRUITER_USERNAME: str | None = None
    RECRUITER_PASSWORD: str | None = None

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


setting = Settings()
