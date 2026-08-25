from django.http import JsonResponse

from apps.accounts.services import get_user_from_token
from apps.accounts.validators import extract_bearer_token


def require_user(request):
    token = extract_bearer_token(request)
    if not token:
        return None, JsonResponse({"error": "Authorization token required."}, status=401)
    user = get_user_from_token(token)
    if not user:
        return None, JsonResponse({"error": "Invalid or expired token."}, status=401)
    return user, None


def require_admin(request):
    user, err = require_user(request)
    if err:
        return None, err
    if user.get("role") != "admin":
        return None, JsonResponse({"error": "Admin access required."}, status=403)
    return user, None
