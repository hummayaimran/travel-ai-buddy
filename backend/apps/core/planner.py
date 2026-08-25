import math
import re
import time
from concurrent.futures import ThreadPoolExecutor

from .destinations import DESTINATIONS
from .integrations_api import geocode_address, places_text_search, weather_lookup

_CACHE_TTL_SECONDS = 600  # 10 minutes
_weather_cache = {}
_geocode_cache = {}


def _cached_weather(city):
    """Weather barely changes minute-to-minute — cache per city for a short window
    to avoid re-hitting the external API on every repeated planner request."""
    key = (city or "").strip().lower()
    now = time.time()
    cached = _weather_cache.get(key)
    if cached and now - cached[0] < _CACHE_TTL_SECONDS:
        return cached[1]
    result = weather_lookup(city=city)
    _weather_cache[key] = (now, result)
    return result


def _cached_geocode(address):
    """Destination coordinates never change — cache per address for a short window."""
    key = (address or "").strip().lower()
    now = time.time()
    cached = _geocode_cache.get(key)
    if cached and now - cached[0] < _CACHE_TTL_SECONDS:
        return cached[1]
    result = geocode_address(address)
    _geocode_cache[key] = (now, result)
    return result


def _interpret_weather(weather_data):
    """
    Returns (is_bad: bool, label: str).
    Handles both Open-Meteo (weather_code) and OpenWeather (description) formats.
    """
    if not weather_data:
        return False, ""

    code = weather_data.get("weather_code")
    description = (weather_data.get("description") or "").lower()

    bad_codes = {51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99}
    bad_keywords = ["rain", "storm", "thunderstorm", "snow", "drizzle", "hail"]

    if code is not None and code in bad_codes:
        return True, "rain or storm expected"

    if description:
        for kw in bad_keywords:
            if kw in description:
                return True, description

    return False, description or ""


def _slugify(text):
    return re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")


def _match_destination_entry(destination):
    """Fuzzy-match free-text destination input against the DESTINATIONS catalog."""
    dest_norm = _slugify(destination)
    if not dest_norm:
        return None
    for d in DESTINATIONS:
        d_slug = d.get("slug", "")
        d_title_norm = _slugify(d.get("title", ""))
        if dest_norm == d_slug or dest_norm == d_title_norm:
            return d
    for d in DESTINATIONS:
        d_slug = d.get("slug", "")
        d_title_norm = _slugify(d.get("title", ""))
        if dest_norm in d_slug or d_slug in dest_norm or dest_norm in d_title_norm or d_title_norm in dest_norm:
            return d
    return None


def _haversine_km(lat1, lon1, lat2, lon2):
    """Great-circle distance between two lat/lng points, in kilometres."""
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


AVERAGE_LOCAL_SPEED_KMH = 25  # accounts for city traffic, stops, and non-straight-line roads


def generate_plan(destination, days, budget, style):
    destination = (destination or "").strip()

    try:
        days = int(days)
    except (TypeError, ValueError):
        days = 0

    if not destination or days < 1:
        return None, "Destination and at least 1 day are required."

    if days > 30:
        return None, "Days must be 30 or fewer."

    budget = (budget or "standard").strip()
    style = (style or "culture").strip().lower()

    budget_amount = None

    try:
        budget_amount = float(
            budget.replace(",", "")
            .replace("PKR", "")
            .replace("k", "000")
            .strip()
        )
    except ValueError:
        pass

    # --- FR16: check if destination fits the chosen budget tier, adjust if not ---
    budget_warning = False
    budget_warning_message = None
    original_days = days

    matched_entry = _match_destination_entry(destination)
    if matched_entry:
        supported_tiers = [t.lower() for t in matched_entry.get("budgets", [])]
        if supported_tiers and budget.lower() not in supported_tiers:
            budget_warning = True
            adjusted_days = max(1, days - 1)
            nicer_tiers = " or ".join(t.capitalize() for t in supported_tiers)
            if adjusted_days < days:
                budget_warning_message = (
                    f"{matched_entry.get('title', destination)} is typically a {nicer_tiers} destination "
                    f"and may not comfortably fit a {budget.capitalize()} budget. "
                    f"We've trimmed your trip from {days} to {adjusted_days} day(s) to help keep costs "
                    "within your selected tier. You can also switch to a higher budget tier for the full experience."
                )
                days = adjusted_days
            else:
                budget_warning_message = (
                    f"{matched_entry.get('title', destination)} is typically a {nicer_tiers} destination "
                    f"and may not comfortably fit a {budget.capitalize()} budget, even at 1 day. "
                    "Consider switching to a higher budget tier for a better experience."
                )

    style_queries = {
        "adventure": "adventure tourist attractions",
        "nature": "nature scenic attractions",
        "culture": "cultural historical attractions",
        "family": "family friendly attractions",
        "relaxation": "relaxing scenic attractions",
    }

    style_query = style_queries.get(style, "tourist attractions")

    # --- Performance (NFR1): run the 3 independent external API calls concurrently
    # instead of one-after-another, so total wait time is ~max(calls) not sum(calls) ---
    weather_city = destination.replace("-", " ")
    geocode_query = f"{destination}, Pakistan"
    places_query = f"{style_query} in {destination}"

    with ThreadPoolExecutor(max_workers=3) as executor:
        places_future = executor.submit(places_text_search, places_query)
        weather_future = executor.submit(_cached_weather, weather_city)
        geocode_future = executor.submit(_cached_geocode, geocode_query)

        places_result = places_future.result()
        weather_result = weather_future.result()
        geo = geocode_future.result()

    places = []

    if isinstance(places_result, dict):
        data = places_result.get("data", {})
        if isinstance(data, dict):
            places = data.get("results", [])

    excluded_types = {
        "travel_agency",
        "tour_agency",
        "tour_operator",
        "tourist_information_center",
        "real_estate_agency",
        "car_dealer",
        "lodging",
        "hotel",
        "hostel",
    }

    excluded_keywords = {
        "travel agency",
        "travel & tours",
        "travel and tours",
        "tour agency",
        "tour operator",
        "tour guide",
        "adventure club",
        "adventure tourism",
        "rafting boats",
        "rafting",
    }

    preferred_types = {
        "tourist_attraction",
        "natural_feature",
        "park",
        "national_park",
        "lake",
        "museum",
        "historical_landmark",
        "historical_place",
        "monument",
        "scenic_spot",
        "viewpoint",
        "adventure_sports_center",
        "sports_activity_location",
    }

    clean_places = []

    for place in places:
        name = (place.get("name") or "").strip()
        name_lower = name.lower()
        types = set(place.get("types", []))

        if not name:
            continue

        if types.intersection(excluded_types):
            continue

        if any(keyword in name_lower for keyword in excluded_keywords):
            if name_lower != "naran river rafting":
                continue

        if not types.intersection(preferred_types):
            continue

        clean_places.append(place)

    unique_places = []
    seen = set()

    for place in clean_places:
        name = place["name"].strip()
        key = name.lower()

        if key in seen:
            continue

        seen.add(key)
        unique_places.append(place)

    unique_places.sort(
        key=lambda place: (
            float(place.get("rating") or 0),
            int(place.get("user_ratings_total") or 0),
        ),
        reverse=True,
    )

    # If we had to trim for budget fit, also trim places-per-day slightly (fewer paid activities)
    places_per_day = 1 if budget_warning else 2
    places = unique_places[: days * places_per_day]

    # Not enough attractions for a longer trip (common with narrow style filters) —
    # broaden the search and merge in extra results before falling back to repeats.
    # (Only fires occasionally, so it stays sequential rather than adding a 4th
    # concurrent call to every single request.)
    if len(places) < days:
        broader_result = places_text_search(f"top tourist attractions in {destination}")
        broader_places = []
        if isinstance(broader_result, dict):
            b_data = broader_result.get("data", {})
            if isinstance(b_data, dict):
                broader_places = b_data.get("results", [])

        for place in broader_places:
            name = (place.get("name") or "").strip()
            key = name.lower()
            if not name or key in seen:
                continue
            b_types = set(place.get("types", []))
            if b_types.intersection(excluded_types):
                continue
            if any(kw in key for kw in excluded_keywords) and key != "naran river rafting":
                continue
            if not b_types.intersection(preferred_types):
                continue
            seen.add(key)
            unique_places.append(place)

        unique_places.sort(
            key=lambda place: (
                float(place.get("rating") or 0),
                int(place.get("user_ratings_total") or 0),
            ),
            reverse=True,
        )
        places = unique_places[: days * places_per_day]

    itinerary = []

    for day in range(1, days + 1):
        if day == 1:
            text = (
                f"Arrival in {destination}, hotel check-in, "
                "and local exploration."
            )
        elif day == days:
            text = (
                "Final exploration, shopping/food stop, "
                f"and departure from {destination}."
            )
        else:
            text = "Explore recommended attractions."

        itinerary.append({
            "day": day,
            "text": text,
            "places": [],
            "coordinates": [],
            "distance_km": 0.0,
            "estimated_travel_time_mins": 0,
        })

    if places:
        for day_index in range(days):
            place = places[day_index % len(places)]
            itinerary[day_index]["places"].append(place["name"])
            if place.get("lat") is not None and place.get("lng") is not None:
                itinerary[day_index]["coordinates"].append({
                    "name": place["name"],
                    "lat": place["lat"],
                    "lng": place["lng"],
                })
        # Any extra places beyond one-per-day get distributed round-robin
        if len(places) > days:
            for index, place in enumerate(places[days:]):
                day_index = index % days
                if place["name"] not in itinerary[day_index]["places"]:
                    itinerary[day_index]["places"].append(place["name"])
                    if place.get("lat") is not None and place.get("lng") is not None:
                        itinerary[day_index]["coordinates"].append({
                            "name": place["name"],
                            "lat": place["lat"],
                            "lng": place["lng"],
                        })

    # --- FR20: distance / time estimates between each day's stops ---
    for item in itinerary:
        coords = item["coordinates"]
        total_km = 0.0
        for i in range(len(coords) - 1):
            total_km += _haversine_km(
                coords[i]["lat"], coords[i]["lng"],
                coords[i + 1]["lat"], coords[i + 1]["lng"],
            )
        item["distance_km"] = round(total_km, 1)
        item["estimated_travel_time_mins"] = (
            round((total_km / AVERAGE_LOCAL_SPEED_KMH) * 60) if total_km > 0 else 0
        )

    for item in itinerary:
        day_places = item["places"]

        if not day_places:
            continue

        if len(day_places) == 1:
            attraction_text = f"Visit {day_places[0]}."
        else:
            attraction_text = (
                "Visit "
                + ", ".join(day_places[:-1])
                + f", and {day_places[-1]}."
            )

        if item["day"] == 1:
            item["text"] = (
                f"Arrival in {destination}, hotel check-in, "
                f"and {attraction_text[0].lower() + attraction_text[1:]}"
            )
        elif item["day"] == days:
            item["text"] = (
                f"{attraction_text[:-1]}, followed by "
                f"shopping/food and departure from {destination}."
            )
        else:
            item["text"] = attraction_text

    total_distance_km = round(sum(item["distance_km"] for item in itinerary), 1)
    total_travel_time_mins = sum(item["estimated_travel_time_mins"] for item in itinerary)

    base_costs = {
        "economy": 3500,
        "standard": 5500,
        "premium": 8000,
    }

    daily_cost = base_costs.get(budget.lower(), 5500)

    if budget_amount and not budget_warning:
        estimated_total = budget_amount
    else:
        estimated_total = daily_cost * days

    transport = round(estimated_total * 0.30)
    accommodation = round(estimated_total * 0.30)
    meals = round(estimated_total * 0.20)
    activities = estimated_total - transport - accommodation - meals

    cost_estimate = {
        "transport": transport,
        "accommodation": accommodation,
        "meals": meals,
        "activities": activities,
        "total": estimated_total,
        "budget_warning": budget_warning,
    }

    # --- Weather advisory (already fetched concurrently above) ---
    weather_advisory = None
    try:
        if isinstance(weather_result, dict) and weather_result.get("ok"):
            weather_data = weather_result.get("data", {})
            is_bad, condition_label = _interpret_weather(weather_data)
            if is_bad:
                weather_advisory = {
                    "condition": condition_label or "poor weather",
                    "temperature_c": weather_data.get("temperature_c"),
                    "message": (
                        f"Weather forecast for {destination} shows {condition_label or 'poor conditions'}. "
                        "Consider rescheduling outdoor sightseeing (e.g. Day 1) to an indoor alternative "
                        "such as museums, malls, or local cafes, or shifting activities to a clearer day."
                    ),
                }
    except Exception:
        weather_advisory = None

    # --- Map center (already fetched concurrently above) ---
    map_center = None
    try:
        if isinstance(geo, dict) and geo.get("ok"):
            geo_data = geo.get("data", {})
            if geo_data.get("lat") is not None and geo_data.get("lng") is not None:
                map_center = {"lat": geo_data["lat"], "lng": geo_data["lng"]}
    except Exception:
        map_center = None

    if not map_center:
        all_coords = [c for day in itinerary for c in day.get("coordinates", [])]
        if all_coords:
            map_center = {
                "lat": sum(c["lat"] for c in all_coords) / len(all_coords),
                "lng": sum(c["lng"] for c in all_coords) / len(all_coords),
            }

    meta = f"{days} days · {budget} budget · {style} style"
    if budget_warning and days != original_days:
        meta += f" (adjusted from {original_days} days)"

    plan = {
        "title": destination,
        "meta": meta,
        "destination": destination,
        "days": days,
        "original_days": original_days,
        "budget": budget,
        "style": style,
        "itinerary": itinerary,
        "cost_estimate": cost_estimate,
        "budget_warning": budget_warning,
        "budget_warning_message": budget_warning_message,
        "weather_advisory": weather_advisory,
        "map_center": map_center,
        "total_distance_km": total_distance_km,
        "total_travel_time_mins": total_travel_time_mins,
    }

    return plan, None