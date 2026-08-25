"""
External APIs: Google Maps (Geocoding + Places), weather (Open-Meteo + optional OpenWeather),
travel activities (Amadeus Shopping Activities + Google Places fallback).
"""

import os
import time

import requests

_amadeus_cache = {"token": None, "expires_at": 0.0}


def _json_ok(payload):
    return {"ok": True, **payload}


def _json_err(source, message, data=None):
    return {"ok": False, "source": source, "message": message, "data": data}


def geocode_address(address: str):
    """Google Geocoding API."""
    key = (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip()
    address = (address or "").strip()
    if not address:
        return _json_err("google_geocoding", "address is required")
    if not key:
        return _json_err("google_geocoding", "GOOGLE_MAPS_API_KEY is not set")

    url = "https://maps.googleapis.com/maps/api/geocode/json"
    r = requests.get(url, params={"address": address, "key": key}, timeout=20)
    data = r.json()
    if data.get("status") != "OK" or not data.get("results"):
        return _json_err(
            "google_geocoding",
            data.get("error_message") or data.get("status") or "Geocoding failed",
            data,
        )
    loc = data["results"][0]["geometry"]["location"]
    return _json_ok(
        {
            "source": "google_geocoding",
            "data": {
                "lat": loc["lat"],
                "lng": loc["lng"],
                "formatted_address": data["results"][0].get("formatted_address", ""),
                "place_id": data["results"][0].get("place_id"),
            },
        }
    )


def places_text_search(query: str, region_bias: str | None = None):
    """Google Places API (New) Text Search."""
    key = (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip()
    query = (query or "").strip()

    if not query:
        return _json_err("google_places", "query is required")

    if not key:
        return _json_err(
            "google_places",
            "GOOGLE_MAPS_API_KEY is not set"
        )

    url = "https://places.googleapis.com/v1/places:searchText"

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": (
            "places.displayName,"
            "places.formattedAddress,"
            "places.rating,"
            "places.userRatingCount,"
            "places.location,"
            "places.id,"
            "places.types"
        ),
    }

    body = {
        "textQuery": query,
        "maxResultCount": 20,
    }

    try:
        r = requests.post(
            url,
            headers=headers,
            json=body,
            timeout=20
        )

        data = r.json()

    except Exception as exc:
        return _json_err(
            "google_places",
            f"Places request failed: {exc}"
        )

    if r.status_code != 200:
        return _json_err(
            "google_places",
            data.get("error", {}).get("message")
            or "Places search failed",
            data
        )

    results = []

    for p in data.get("places", []):
        display_name = p.get("displayName") or {}
        location = p.get("location") or {}

        results.append({
            "name": display_name.get("text"),
            "formatted_address": p.get("formattedAddress"),
            "rating": p.get("rating"),
            "user_ratings_total": p.get("userRatingCount"),
            "lat": location.get("latitude"),
            "lng": location.get("longitude"),
            "place_id": p.get("id"),
            "types": p.get("types", []),
        })

    return _json_ok({
        "source": "google_places",
        "data": {
            "results": results
        }
    })
def _open_meteo_geocode(city: str):
    r = requests.get(
        "https://geocoding-api.open-meteo.com/v1/search",
        params={"name": city.strip(), "count": 1},
        timeout=15,
    )
    j = r.json()
    rows = j.get("results") or []
    if not rows:
        return None
    h = rows[0]
    return float(h["latitude"]), float(h["longitude"]), h.get("name")


def open_meteo_forecast(lat: float, lon: float):
    """Free forecast (no API key)."""
    url = "https://api.open-meteo.com/v1/forecast"
    r = requests.get(
        url,
        params={
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
            "timezone": "auto",
        },
        timeout=20,
    )
    j = r.json()
    cur = j.get("current") or {}
    if not cur:
        return _json_err("open_meteo", "No current weather in response", j)
    return _json_ok(
        {
            "source": "open_meteo",
            "data": {
                "lat": lat,
                "lon": lon,
                "temperature_c": cur.get("temperature_2m"),
                "relative_humidity": cur.get("relative_humidity_2m"),
                "weather_code": cur.get("weather_code"),
                "wind_speed_kmh": cur.get("wind_speed_10m"),
                "time": cur.get("time"),
            },
        }
    )


def openweather_current(lat: float | None = None, lon: float | None = None, city: str | None = None):
    key = (os.getenv("OPENWEATHER_API_KEY") or "").strip()
    if not key:
        return None
    if lat is not None and lon is not None:
        url = "https://api.openweathermap.org/data/2.5/weather"
        params = {"lat": lat, "lon": lon, "appid": key, "units": "metric"}
    elif city:
        url = "https://api.openweathermap.org/data/2.5/weather"
        params = {"q": city.strip(), "appid": key, "units": "metric"}
    else:
        return None
    r = requests.get(url, params=params, timeout=20)
    j = r.json()
    cod = j.get("cod")
    if str(cod) != "200" and cod != 200:
        return _json_err("openweather", j.get("message", "OpenWeather error"), j)
    w = (j.get("weather") or [{}])[0]
    main = j.get("main") or {}
    coord = j.get("coord") or {}
    return _json_ok(
        {
            "source": "openweather",
            "data": {
                "lat": coord.get("lat"),
                "lon": coord.get("lon"),
                "city": j.get("name"),
                "temperature_c": main.get("temp"),
                "feels_like_c": main.get("feels_like"),
                "humidity": main.get("humidity"),
                "description": w.get("description"),
            },
        }
    )


def weather_lookup(lat=None, lon=None, city=None):
    """
    Prefer OpenWeather when OPENWEATHER_API_KEY is set (richer city search).
    Otherwise Open-Meteo (lat/lon or geocoded city, no key).
    """
    ow = None
    if lat is not None and lon is not None:
        ow = openweather_current(lat=float(lat), lon=float(lon))
    elif city and (os.getenv("OPENWEATHER_API_KEY") or "").strip():
        ow = openweather_current(city=city)
    if ow and ow.get("ok"):
        return ow

    if lat is not None and lon is not None:
        return open_meteo_forecast(float(lat), float(lon))

    if city:
        geo = _open_meteo_geocode(city)
        if not geo:
            return _json_err("open_meteo", f"Could not geocode city: {city}")
        la, lo, name = geo
        out = open_meteo_forecast(la, lo)
        if out.get("ok") and isinstance(out.get("data"), dict):
            out["data"]["resolved_name"] = name
        return out

    return _json_err("weather", "Provide lat+lon, or city, or OPENWEATHER_API_KEY with city")


def _amadeus_host():
    return (os.getenv("AMADEUS_API_HOST") or "test.api.amadeus.com").strip().rstrip("/")


def _amadeus_token():
    cid = (os.getenv("AMADEUS_CLIENT_ID") or "").strip()
    csec = (os.getenv("AMADEUS_CLIENT_SECRET") or "").strip()
    if not cid or not csec:
        return None

    now = time.time()
    if _amadeus_cache["token"] and _amadeus_cache["expires_at"] > now + 30:
        return _amadeus_cache["token"]

    url = f"https://{_amadeus_host()}/v1/security/oauth2/token"
    r = requests.post(
        url,
        data={
            "grant_type": "client_credentials",
            "client_id": cid,
            "client_secret": csec,
        },
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=20,
    )
    j = r.json()
    if r.status_code != 200 or "access_token" not in j:
        return None
    _amadeus_cache["token"] = j["access_token"]
    _amadeus_cache["expires_at"] = now + int(j.get("expires_in", 1700))
    return _amadeus_cache["token"]


def amadeus_activities(lat: float, lon: float, radius_km: float = 5.0):
    token = _amadeus_token()
    if not token:
        return _json_err("amadeus", "AMADEUS_CLIENT_ID / AMADEUS_CLIENT_SECRET not configured")

    url = f"https://{_amadeus_host()}/v1/shopping/activities"
    # Amadeus expects radius in kilometres (max depends on product; keep modest).
    r_km = max(1, min(int(radius_km), 50))
    r = requests.get(
        url,
        params={"latitude": lat, "longitude": lon, "radius": r_km},
        headers={"Authorization": f"Bearer {token}"},
        timeout=25,
    )
    j = r.json()
    if r.status_code != 200:
        return _json_err("amadeus", j.get("errors", [{}])[0].get("detail") if j.get("errors") else r.text, j)

    items = []
    for a in (j.get("data") or [])[:12]:
        geo = a.get("geoCode") or {}
        items.append(
            {
                "id": a.get("id"),
                "name": a.get("name"),
                "short_description": (a.get("shortDescription") or "")[:240],
                "booking_link": a.get("bookingLink"),
                "lat": geo.get("latitude"),
                "lng": geo.get("longitude"),
            }
        )
    return _json_ok({"source": "amadeus_activities", "data": {"activities": items}})


def travel_advisor_activities(lat: float | None = None, lon: float | None = None, city: str | None = None):
    """
    Travel-style POI list: Amadeus activities when keys present; else Google Places text search.
    """
    if lat is not None and lon is not None:
        am = amadeus_activities(float(lat), float(lon))
        if am.get("ok"):
            return am

    q_parts = []
    if city:
        q_parts.append(f"things to do in {city}")
    if lat is not None and lon is not None:
        q_parts.append(f"near {lat},{lon}")
    q = " ".join(q_parts).strip() or "popular tourist attractions"
    places = places_text_search(q)
    if places.get("ok"):
        return places
    if lat is not None and lon is not None:
        return amadeus_activities(float(lat), float(lon))
    return places
