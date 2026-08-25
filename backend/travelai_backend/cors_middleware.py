import os

from django.http import HttpResponse


class CorsMiddleware:
    """Lightweight CORS for JSON API (no extra pip package)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        raw = os.getenv("CORS_ALLOWED_ORIGINS", "*").strip()
        request_origin = request.headers.get("Origin")

        if raw == "*":
            allow_origin = "*"
        else:
            allowed = [o.strip() for o in raw.split(",") if o.strip()]
            if request_origin and request_origin in allowed:
                allow_origin = request_origin
            else:
                allow_origin = None

        if request.method == "OPTIONS":
            resp = HttpResponse(status=204)
            if allow_origin:
                resp["Access-Control-Allow-Origin"] = allow_origin
                resp["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
                resp["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
                resp["Access-Control-Max-Age"] = "86400"
            return resp

        response = self.get_response(request)
        if allow_origin:
            response["Access-Control-Allow-Origin"] = allow_origin
            response["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        return response
