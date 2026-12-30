import os
from pathlib import Path
import certifi
from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent

load_dotenv(
    BASE_DIR / ".env",
    interpolate=False
)


SECRET_KEY = os.environ["SECRET_KEY"]

DEBUG = os.getenv("DEBUG", "False").lower() == "true"

ALLOWED_HOSTS = [
    "localhost",
    "127.0.0.1"
]


ROOT_URLCONF = "urls"


# We are not using Django ORM models.
INSTALLED_APPS = []


MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "api_errors.ApiIntegrityMiddleware",
]


# PostgreSQL connection
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ["DB_NAME"],
        "USER": os.environ["DB_USER"],
        "PASSWORD": os.environ["DB_PASSWORD"],
        "HOST": os.environ["DB_HOST"],
        "PORT": os.environ["DB_PORT"],

        "OPTIONS": {
            "connect_timeout": 5
        }
    }
}


# Local development cache
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "soilmemory-sessions"
    }
}


# Server-side sessions without ORM tables
SESSION_ENGINE = "django.contrib.sessions.backends.cache"

SESSION_COOKIE_NAME = "soilmemory_session"

SESSION_COOKIE_HTTPONLY = True

SESSION_COOKIE_SAMESITE = "Lax"

SESSION_COOKIE_AGE = 28800


# CSRF protection
CSRF_COOKIE_HTTPONLY = True

CSRF_COOKIE_SAMESITE = "Lax"

CSRF_FAILURE_VIEW = "views.csrf_failure"

CSRF_TRUSTED_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173"
]

# Bangladesh timezone
TIME_ZONE = "Asia/Dhaka"

USE_TZ = True

LANGUAGE_CODE = "en-us"

# =====================================================
# ONLINE HOSTING CONFIGURATION
# =====================================================

HOSTED = os.getenv("RENDER", "").lower() == "true"

if HOSTED:

    DEBUG = False

    hostname = os.environ["RENDER_EXTERNAL_HOSTNAME"]

    ALLOWED_HOSTS = [hostname]

    CSRF_TRUSTED_ORIGINS = [
        f"https://{hostname}"
    ]

    SECURE_PROXY_SSL_HEADER = (
        "HTTP_X_FORWARDED_PROTO",
        "https"
    )

    SECURE_SSL_REDIRECT = True

    SESSION_COOKIE_SECURE = True

    CSRF_COOKIE_SECURE = True

    DATABASES["default"]["OPTIONS"].update({

    "sslmode": "verify-full",

    "sslrootcert": certifi.where()

})

    MIDDLEWARE.insert(
        1,
        "whitenoise.middleware.WhiteNoiseMiddleware"
    )

    STATIC_URL = "/assets/"

    WHITENOISE_ROOT = (
        BASE_DIR.parent / "frontend" / "dist"
    )