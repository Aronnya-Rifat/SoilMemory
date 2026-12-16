import json

from django.contrib.auth.hashers import check_password
from django.db import DatabaseError
from django.http import JsonResponse
from django.middleware.csrf import get_token, rotate_token

from django.views.decorators.http import (
    require_GET,
    require_POST
)

from database import fetch_one


def error(message, status=400):

    return JsonResponse(
        {"error": message},
        status=status
    )


def read_json(request):

    try:
        data = json.loads(request.body)

    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ValueError("Invalid JSON request.")

    if not isinstance(data, dict):
        raise ValueError("JSON object required.")

    return data


def csrf_failure(request, reason=""):

    return error(
        "CSRF validation failed.",
        403
    )


@require_GET
def health(request):

    try:
        result = fetch_one("""
            SELECT CURRENT_DATABASE() AS database_name
        """)

        return JsonResponse({
            "status": "running",
            "database": "connected",
            "database_name": result["database_name"]
        })

    except DatabaseError as exc:
        print(f"Database error: {exc}", flush=True)

        return error(
            "Database connection failed.",
            503
        )


@require_GET
def csrf_token(request):

    return JsonResponse({
        "csrf_token": get_token(request)
    })


def get_current_user(request):

    user_id = request.session.get("user_id")

    if not user_id:
        return None

    user = fetch_one("""
        SELECT
            user_id,
            full_name,
            email,
            user_role,
            account_status
        FROM app_user
        WHERE user_id = %s
          AND account_status = 'active'
    """, [user_id])

    if user is None:
        request.session.flush()

    return user


@require_POST
def login(request):

    try:
        data = read_json(request)

    except ValueError as exc:

        return error(str(exc))

    email = data.get("email")

    password = data.get("password")

    if not isinstance(email, str):

        return error("Email is required.")

    if not isinstance(password, str):

        return error("Password is required.")

    email = email.strip().lower()

    if not email or not password:

        return error("Email and password are required.")

    if len(email) > 255 or len(password) > 256:

        return error("Invalid credentials.", 401)


    user = fetch_one("""
        SELECT
            user_id,
            full_name,
            email,
            user_role,
            account_status,
            password_hash
        FROM app_user
        WHERE email = %s
    """, [email])


    if user is None:
        print("LOGIN FAILED: Account not found.", flush=True)
        return error("Invalid credentials.", 401)


    stored_hash = user["password_hash"]

    algorithm = stored_hash.split("$", 1)[0]

    if algorithm not in (
        "pbkdf2_sha256",
        "pbkdf2_sha1",
        "argon2",
        "bcrypt_sha256",
        "scrypt"
    ):
        algorithm = "unrecognized"


    print(
        f"LOGIN: User ID={user['user_id']}, "
        f"Algorithm={algorithm}, "
        f"Hash length={len(stored_hash)}",
        flush=True
    )


    if not check_password(password, stored_hash):
        print("LOGIN FAILED: Password verification failed.", flush=True)
        return error("Invalid credentials.", 401)


    if user["account_status"] != "active":
        print("LOGIN FAILED: Account inactive.", flush=True)
        return error("Account is inactive.", 403)


    print("LOGIN SUCCESSFUL", flush=True)

    # Remove any previous session.
    request.session.flush()

    request.session["user_id"] = user["user_id"]

    rotate_token(request)

    # Never send the password hash to the frontend.
    user.pop("password_hash")

    return JsonResponse({
        "message": "Login successful.",
        "user": user,
        "csrf_token": get_token(request)
    })


@require_GET
def me(request):

    user = get_current_user(request)

    if user is None:

        return error("Authentication required.", 401)

    return JsonResponse({
        "user": user
    })


@require_POST
def logout(request):

    request.session.flush()

    rotate_token(request)

    return JsonResponse({
        "message": "Logout successful.",
        "csrf_token": get_token(request)
    })