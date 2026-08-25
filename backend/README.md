# TravelAI Buddy Backend (Django + MongoDB)

## Folder / file layout (kyun banaye)

| Path | Kaam |
|------|------|
| `manage.py` | Django CLI entry — `runserver`, checks, future migrations shell. **Zaroori.** |
| `travelai_backend/` | Project package: `settings.py` (config), `urls.py` (root routes), `wsgi.py` / `asgi.py` (server deploy). **Zaroori.** |
| `apps/` | Aapka business code modules mein split — `accounts` (auth), `core` (profile, plans, NLP, recommendations, admin). **Zaroori** taake code maintainable ho. |
| `apps/*/apps.py` | Django ko batata hai app ka naam / config. **Zaroori** (registered app). |
| `requirements.txt` | `pip install` ke liye Python packages list. **Zaroori.** |
| `.env.example` | Secret keys / Mongo URI ka **sample** — real `.env` git mein nahi dalte. **Best practice** (runtime par fazul nahi). |
| `README.md` | Run steps + API list + DB design summary. **Documentation** (project chalane ke liye zaroori nahi lekin team/FYP ke liye useful). |

This backend is aligned with your selected stack:
- Backend: Python (Django)
- Database: MongoDB
- AI/NLP: **spaCy** (`en_core_web_sm`) + rules; **scikit-learn** TF–IDF cosine for destination ranking; optional **TensorFlow** small MLP trained on synthetic pairs (skipped if TF not installed, e.g. Python 3.13+).
- Integrations: **Google Maps** (Geocoding + Places), **Open-Meteo** + optional **OpenWeather**, **Amadeus** activities + Google Places fallback (`integrations_api.py`).

## 1) Setup

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m spacy download en_core_web_sm
```

Copy env template:

```bash
copy .env.example .env
```

### Admin user (CLI)

```bash
python manage.py create_admin admin@example.com YourStrongPassword --name "Admin"
```

Creates a user with `role: admin`, or promotes an existing account and resets its password.

### CORS

Set `CORS_ALLOWED_ORIGINS` in `.env` (see `.env.example`). Default `*` is for local HTML/Live Server only; use explicit origins in production.

Fill optional keys in `.env` for live Maps / OpenWeather / Amadeus (see `.env.example`). Without keys, **weather** still works via Open-Meteo (city or coordinates); **travel** uses Google Places when `GOOGLE_MAPS_API_KEY` is set.

## 2) Run server

```bash
python manage.py runserver
```

Server default:
- `http://127.0.0.1:8000`

## 3) API Endpoints

### Register
- `POST /api/auth/register/`
- Body:
```json
{
  "name": "Ali Khan",
  "email": "ali@example.com",
  "password": "strongpass123"
}
```

### Login
- `POST /api/auth/login/`
- Body:
```json
{
  "email": "ali@example.com",
  "password": "strongpass123"
}
```

### Logout
- `POST /api/auth/logout/`
- Header:
  - `Authorization: Bearer <token>`

### Current User
- `GET /api/auth/me/`
- Header:
  - `Authorization: Bearer <token>`

### Profile
- `GET /api/profile/`
- `PUT /api/profile/`

### Planner (public; no auth)
- `POST /api/planner/generate/`
- Body:
```json
{
  "destination": "Istanbul",
  "days": 5,
  "budget": "mid",
  "style": "culture"
}
```
- Response: `{ "plan": { "title", "meta", "destination", "days", "budget", "style", "itinerary", "createdAt" } }`

### Plans
- `GET /api/plans/`
- `POST /api/plans/`
- `GET /api/plans/<plan_id>/`

### Feedback
- `POST /api/feedback/`

### NLP
- `POST /api/nlp/parse/`

### Recommendations
- `POST /api/recommendations/`
- Uses rule engine + **scikit-learn** TF–IDF re-ranking; adds **TensorFlow** bonus when `tensorflow-cpu` is installed.

### Integrations (JSON POST; no auth required)
- `POST /api/integrations/maps/geocode/` — body `{ "address": "Hunza, Pakistan" }` — needs `GOOGLE_MAPS_API_KEY`.
- `POST /api/integrations/maps/places/` — body `{ "query": "museums in Lahore", "region": "pk" }` — Google Places Text Search.
- `POST /api/integrations/weather/` — body `{ "lat": 24.86, "lon": 67.01 }` or `{ "city": "Karachi" }` — Open-Meteo by default; OpenWeather when key set.
- `POST /api/integrations/travel/` — body `{ "lat": ..., "lon": ... }` and/or `{ "city": "Istanbul" }` — Amadeus activities if configured, else Google Places.

Responses are `{ "ok": true|false, "source": "...", "data": {...}, "message": "..." }`.

### Destinations
- `GET /api/destinations/`
- `GET /api/destinations/<slug>/`

### Admin (requires admin role)
- `GET /api/admin/summary/`
- `GET /api/admin/feedback/`
- `GET /api/admin/plans/`

## 4) MongoDB collections (design)

Django yahan sirf API chalata hai; data **MongoDB collections** mein store hota hai.

### `users`
- `_id`, `name`, `email` (unique), `password_hash`, `role` (`user` | `admin`), `is_active`, `created_at`, `updated_at`

### `sessions`
- `_id`, `token` (unique), `user_id`, `created_at`, `expires_at` (TTL index for auto cleanup)

### `travel_profiles`
- `_id`, `user_id` (unique), `styles[]`, `budget`, `regions[]`, `duration`, `updated_at`

### `saved_plans`
- `_id`, `user_id`, `title`, `meta`, `destination`, `days`, `budget`, `style`, `itinerary[]` (`day`, `text`), `created_at`, `updated_at`

### `feedback`
- `_id`, `user_id` (optional), `name`, `email`, `type`, `message`, `created_at`

### `destinations` (optional future: admin-managed catalog)
- `_id`, `slug` (unique), `title`, `meta`, `description`, `region`, `styles[]`, `budget_range[]`, `rating`, `price_hint`, `image_url`, etc.

Auth header jahan zaroor ho: `Authorization: Bearer <token>`
