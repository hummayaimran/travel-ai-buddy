import json

from django.core.validators import validate_email
from django.http import JsonResponse


def parse_json_request(request):
    try:
        return json.loads(request.body.decode("utf-8")), None
    except json.JSONDecodeError:
        return None, JsonResponse({"error": "Invalid JSON body."}, status=400)


def validate_register_payload(payload):
    name = (payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip()
    password = payload.get("password") or ""

    if not name:
        return None, "Name is required."
    if len(name) < 2:
        return None, "Name must be at least 2 characters."
    try:
        validate_email(email)
    except Exception:
        return None, "Valid email is required."
    if len(password) < 8:
        return None, "Password must be at least 8 characters."

    return {"name": name, "email": email, "password": password}, None


def extract_bearer_token(request):
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    return auth_header.replace("Bearer ", "", 1).strip()
