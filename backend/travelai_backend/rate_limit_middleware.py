import time
from collections import defaultdict
from django.http import JsonResponse

class RateLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response
        self.requests = defaultdict(list)
        self.limit = 100  # requests per window
        self.window = 60  # seconds

    def __call__(self, request):
        client_ip = self.get_client_ip(request)
        
        # Clean old requests
        now = time.time()
        self.requests[client_ip] = [t for t in self.requests[client_ip] if now - t < self.window]
        
        # Check limit
        if len(self.requests[client_ip]) >= self.limit:
            return JsonResponse({"error": "Rate limit exceeded. Try again later."}, status=429)
        
        # Add current request
        self.requests[client_ip].append(now)
        
        return self.get_response(request)
    
    def get_client_ip(self, request):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip = x_forwarded_for.split(',')[0]
        else:
            ip = request.META.get('REMOTE_ADDR')
        return ip