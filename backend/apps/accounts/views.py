import os
from datetime import datetime, timezone

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from .services import (
    authenticate_user,
    create_password_reset_token,
    create_session,
    delete_session,
    get_or_create_google_user,
    get_user_from_token,
    register_user,
    reset_password,
    sanitize_user,
)
from .validators import extract_bearer_token, parse_json_request, validate_register_payload

GOOGLE_CLIENT_ID = os.getenv(
    "GOOGLE_CLIENT_ID",
    "345231865260-4133ph3064fbllnrc042q42ljb5uubjp.apps.googleusercontent.com",
)


@csrf_exempt
@require_POST
def register_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response

    data, err = validate_register_payload(payload)
    if err:
        return JsonResponse({"error": err}, status=400)

    user, err = register_user(data["name"], data["email"], data["password"])
    if err:
        return JsonResponse({"error": err}, status=409)

    token, expires_at = create_session(user["id"])
    return JsonResponse(
        {
            "message": "Registration successful.",
            "user": user,
            "token": token,
            "expires_at": expires_at.isoformat(),
        },
        status=201,
    )


@csrf_exempt
@require_POST
def login_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response

    email = (payload.get("email") or "").strip()
    password = payload.get("password") or ""
    if not email or not password:
        return JsonResponse({"error": "Email and password are required."}, status=400)

    user = authenticate_user(email, password)
    if not user:
        return JsonResponse({"error": "Invalid credentials."}, status=401)

    token, expires_at = create_session(str(user["_id"]))
    return JsonResponse(
        {
            "message": "Login successful.",
            "user": sanitize_user(user),
            "token": token,
            "expires_at": expires_at.isoformat(),
        }
    )


@csrf_exempt
@require_POST
def google_login_view(request):
    """
    Accepts a Google ID token (from the frontend Google Identity Services button),
    verifies it with Google's servers, then finds-or-creates a local account and
    issues our own session token — so the rest of the app (Authorization: Bearer
    <token>) works identically for Google and password users.
    """
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response

    credential = (payload.get("credential") or "").strip()
    if not credential:
        return JsonResponse({"error": "Google credential is required."}, status=400)

    try:
        idinfo = google_id_token.verify_oauth2_token(
            credential, google_requests.Request(), GOOGLE_CLIENT_ID
        )
    except Exception:
        return JsonResponse({"error": "Invalid or expired Google credential."}, status=401)

    email = idinfo.get("email")
    email_verified = idinfo.get("email_verified", False)
    name = idinfo.get("name") or (email.split("@")[0] if email else "")

    if not email or not email_verified:
        return JsonResponse({"error": "Google account email is not verified."}, status=401)

    user, err = get_or_create_google_user(email, name)
    if err:
        return JsonResponse({"error": err}, status=403)

    token, expires_at = create_session(user["id"])
    return JsonResponse(
        {
            "message": "Google sign-in successful.",
            "user": user,
            "token": token,
            "expires_at": expires_at.isoformat(),
        }
    )


@csrf_exempt
@require_POST
def logout_view(request):
    token = extract_bearer_token(request)
    if not token:
        return JsonResponse({"error": "Authorization token required."}, status=401)
    deleted = delete_session(token)
    if not deleted:
        return JsonResponse({"error": "Session not found."}, status=404)
    return JsonResponse({"message": "Logged out successfully."})


@require_GET
def me_view(request):
    token = extract_bearer_token(request)
    if not token:
        return JsonResponse({"error": "Authorization token required."}, status=401)
    user = get_user_from_token(token)
    if not user:
        return JsonResponse({"error": "Invalid or expired token."}, status=401)
    return JsonResponse({"user": user})


@csrf_exempt
@require_POST
def forgot_password_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    email = (payload.get("email") or "").strip().lower()
    if not email:
        return JsonResponse({"error": "Email is required."}, status=400)

    token, err = create_password_reset_token(email)
    if err:
        # Don't reveal if user exists or not for security
        return JsonResponse({"message": "If the email exists, a reset link has been sent."})

    from django.core.mail import send_mail

    frontend_url = os.getenv("FRONTEND_URL", "http://127.0.0.1:5501").rstrip("/")
    reset_url = f"{frontend_url}/reset-password.html?token={token}"

    try:
        send_mail(
            "TravelAI Buddy — Password Reset Request",
            f"Hi,\n\nWe received a request to reset your password.\n\n"
            f"Click the link below to set a new password (valid for 1 hour):\n{reset_url}\n\n"
            f"If you didn't request this, you can safely ignore this email.\n\n"
            f"— TravelAI Buddy",
            None,  # From email set in settings (DEFAULT_FROM_EMAIL)
            [email],
            fail_silently=False,
        )
    except Exception as e:
        print("EMAIL SEND ERROR:", e)  # visible in terminal for debugging

    return JsonResponse({"message": "If the email exists, a reset link has been sent."})


@csrf_exempt
@require_POST
def reset_password_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    token = (payload.get("token") or "").strip()
    new_password = payload.get("new_password", "")
    if not token or not new_password:
        return JsonResponse({"error": "Token and new password are required."}, status=400)

    success, err = reset_password(token, new_password)
    if not success:
        return JsonResponse({"error": err}, status=400)

    return JsonResponse({"message": "Password reset successfully."})


@csrf_exempt
@require_POST
def delete_account_view(request):
    token = extract_bearer_token(request)
    if not token:
        return JsonResponse({"error": "Authorization token required."}, status=401)
    user = get_user_from_token(token)
    if not user:
        return JsonResponse({"error": "Invalid or expired token."}, status=401)

    from bson import ObjectId
    from .services import get_db

    db = get_db()
    user_id = ObjectId(user["id"])

    # Delete related data
    db.sessions.delete_many({"user_id": user_id})
    db.travel_profiles.delete_one({"user_id": user_id})
    db.saved_plans.delete_many({"user_id": user_id})
    db.feedback.delete_many({"user_id": user_id})
    db.password_resets.delete_many({"user_id": user_id})

    # Deactivate user instead of hard delete
    db.users.update_one(
        {"_id": user_id},
        {"$set": {"is_active": False, "updated_at": datetime.now(timezone.utc)}}
    )

    return JsonResponse({"message": "Account deleted successfully."})