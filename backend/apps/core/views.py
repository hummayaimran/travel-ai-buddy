from datetime import datetime, timezone

from bson import ObjectId
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from apps.accounts.services import get_db
from apps.accounts.validators import parse_json_request

from .auth import require_admin, require_user
from .destinations import DESTINATIONS
from .integrations_api import (
    geocode_address,
    places_text_search,
    travel_advisor_activities,
    weather_lookup,
)
from .ml_rank import recommend_ranked_ml
from .ml_tf_rank import apply_tf_bonus, tf_score_bonus
from .nlp import parse_query
from .planner import generate_plan


def _to_object_id(value):
    try:
        return ObjectId(value)
    except Exception:
        return None


@require_http_methods(["GET", "PUT"])
@csrf_exempt
def profile_view(request):
    user, err = require_user(request)
    if err:
        return err
    db = get_db()
    user_id = _to_object_id(user["id"])
    if request.method == "GET":
        profile = db.travel_profiles.find_one({"user_id": user_id})
        if not profile:
            return JsonResponse({"profile": None})
        profile["id"] = str(profile["_id"])
        profile["user_id"] = str(profile["user_id"])
        profile.pop("_id", None)
        return JsonResponse({"profile": profile})

    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response

    profile_data = {
        "styles": payload.get("styles", []),
        "budget": payload.get("budget", ""),
        "regions": payload.get("regions", []),
        "duration": payload.get("duration", ""),
        "updated_at": datetime.now(timezone.utc),
    }
    db.travel_profiles.update_one(
        {"user_id": user_id},
        {"$set": profile_data, "$setOnInsert": {"user_id": user_id}},
        upsert=True,
    )
    return JsonResponse({"message": "Profile saved successfully."})


@require_http_methods(["GET", "POST"])
@csrf_exempt
def plans_view(request):
    user, err = require_user(request)
    if err:
        return err
    db = get_db()
    user_id = _to_object_id(user["id"])

    if request.method == "GET":
        plans = list(db.saved_plans.find({"user_id": user_id}).sort("created_at", -1))
        for plan in plans:
            plan["id"] = str(plan["_id"])
            plan.pop("_id", None)
            plan["user_id"] = str(plan["user_id"])
        return JsonResponse({"plans": plans})

    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "title": payload.get("title", "Untitled plan"),
        "meta": payload.get("meta", ""),
        "destination": payload.get("destination", ""),
        "days": payload.get("days", 0),
        "budget": payload.get("budget", ""),
        "style": payload.get("style", ""),
        "itinerary": payload.get("itinerary", []),
        "created_at": now,
        "updated_at": now,
    }
    inserted = db.saved_plans.insert_one(doc)
    return JsonResponse({"message": "Plan saved.", "id": str(inserted.inserted_id)}, status=201)


@require_http_methods(["GET", "PUT", "DELETE"])
@csrf_exempt
def plan_detail_view(request, plan_id):
    user, err = require_user(request)
    if err:
        return err
    db = get_db()
    user_id = _to_object_id(user["id"])
    pid = _to_object_id(plan_id)
    if not pid:
        return JsonResponse({"error": "Invalid plan id."}, status=400)

    if request.method == "GET":
        plan = db.saved_plans.find_one({"_id": pid, "user_id": user_id})
        if not plan:
            return JsonResponse({"error": "Plan not found."}, status=404)
        plan["id"] = str(plan["_id"])
        plan.pop("_id", None)
        plan["user_id"] = str(plan["user_id"])
        return JsonResponse({"plan": plan})

    if request.method == "PUT":
        payload, err_response = parse_json_request(request)
        if err_response:
            return err_response
        update_data = {}
        allowed_fields = ["title", "meta", "destination", "days", "budget", "style", "itinerary"]
        for field in allowed_fields:
            if field in payload:
                update_data[field] = payload[field]
        if update_data:
            update_data["updated_at"] = datetime.now(timezone.utc)
            result = db.saved_plans.update_one({"_id": pid, "user_id": user_id}, {"$set": update_data})
            if result.matched_count == 0:
                return JsonResponse({"error": "Plan not found."}, status=404)
        return JsonResponse({"message": "Plan updated."})

    if request.method == "DELETE":
        result = db.saved_plans.delete_one({"_id": pid, "user_id": user_id})
        if result.deleted_count == 0:
            return JsonResponse({"error": "Plan not found."}, status=404)
        return JsonResponse({"message": "Plan deleted."})


@csrf_exempt
@require_POST
def feedback_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    db = get_db()
    user_id = None
    user, _ = require_user(request)
    if user:
        user_id = _to_object_id(user["id"])
    doc = {
        "user_id": user_id,
        "name": payload.get("name", ""),
        "email": payload.get("email", ""),
        "type": payload.get("type", "general"),
        "message": payload.get("message", ""),
        "created_at": datetime.now(timezone.utc),
    }
    db.feedback.insert_one(doc)
    return JsonResponse({"message": "Feedback submitted."}, status=201)


@require_http_methods(["GET", "POST"])
@csrf_exempt
def destinations_view(request):
    db = get_db()
    if request.method == "GET":
        try:
            destinations = list(db.destinations.find().sort("title", 1))
        except Exception:
            # Fall back to hardcoded destinations if DB is unavailable
            destinations = DESTINATIONS.copy()

        # If database is empty, use hardcoded destinations
        if not destinations:
            destinations = DESTINATIONS.copy()

        for dest in destinations:
            if "_id" in dest:
                dest["id"] = str(dest["_id"])
                dest.pop("_id", None)
        return JsonResponse({"destinations": destinations})

    # POST - admin only
    admin, err = require_admin(request)
    if err:
        return err
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    required = ["slug", "title", "description", "region", "styles", "budgets"]
    for field in required:
        if field not in payload:
            return JsonResponse({"error": f"Missing required field: {field}"}, status=400)
    doc = {
        "slug": payload["slug"],
        "title": payload["title"],
        "meta": payload.get("meta", ""),
        "description": payload["description"],
        "price": payload.get("price", ""),
        "rating": payload.get("rating", ""),
        "region": payload["region"],
        "styles": payload["styles"],
        "budgets": payload["budgets"],
        "image": payload.get("image", ""),
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    }
    existing = db.destinations.find_one({"slug": payload["slug"]})
    if existing:
        return JsonResponse({"error": "Destination with this slug already exists."}, status=400)
    inserted = db.destinations.insert_one(doc)
    return JsonResponse({"message": "Destination created.", "id": str(inserted.inserted_id)}, status=201)


@require_http_methods(["GET", "PUT", "DELETE"])
@csrf_exempt
def destination_detail_view(request, slug):
    db = get_db()

    if request.method == "GET":
        # First try MongoDB
        item = db.destinations.find_one({"slug": slug})

        # If not found in MongoDB, try hardcoded destinations
        if not item:
            for dest in DESTINATIONS:
                if dest.get("slug") == slug:
                    item = dest.copy()
                    break

        # Still not found
        if not item:
            return JsonResponse({"error": "Destination not found."}, status=404)

        # MongoDB document
        if "_id" in item:
            item["id"] = str(item["_id"])
            item.pop("_id", None)

        return JsonResponse({"destination": item})

    # PUT/DELETE - admin only
    admin, err = require_admin(request)
    if err:
        return err

    item = db.destinations.find_one({"slug": slug})
    if not item:
        return JsonResponse({"error": "Destination not found."}, status=404)

    if request.method == "PUT":
        payload, err_response = parse_json_request(request)
        if err_response:
            return err_response

        update_data = {}
        allowed_fields = [
            "title",
            "meta",
            "description",
            "price",
            "rating",
            "region",
            "styles",
            "budgets",
            "image",
        ]
        for field in allowed_fields:
            if field in payload:
                update_data[field] = payload[field]

        if update_data:
            update_data["updated_at"] = datetime.now(timezone.utc)
            db.destinations.update_one({"slug": slug}, {"$set": update_data})

        return JsonResponse({"message": "Destination updated."})

    if request.method == "DELETE":
        db.destinations.delete_one({"slug": slug})
        return JsonResponse({"message": "Destination deleted."})


@csrf_exempt
@require_POST
def planner_generate_view(request):
    """Public: build itinerary on server (save still uses /api/plans/ when logged in)."""
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    plan, err_msg = generate_plan(
        payload.get("destination", ""),
        payload.get("days"),
        payload.get("budget"),
        payload.get("style"),
    )
    if err_msg:
        return JsonResponse({"error": err_msg}, status=400)
    now = datetime.now(timezone.utc).isoformat()
    plan["createdAt"] = now
    plan["created_at"] = now
    return JsonResponse({"plan": plan})


@csrf_exempt
@require_POST
def nlp_parse_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    query = payload.get("query", "")
    if not query.strip():
        return JsonResponse({"error": "Query is required."}, status=400)
    parsed = parse_query(query)
    return JsonResponse({"parsed": parsed})


@csrf_exempt
@require_POST
def recommendations_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response

    query = payload.get("query", "")
    parsed = payload.get("parsed")
    if not parsed:
        parsed = parse_query(query)

    user_profile = {}
    user, _ = require_user(request)
    if user:
        db = get_db()
        user_id = _to_object_id(user["id"])
        profile = db.travel_profiles.find_one({"user_id": user_id})
        if profile:
            user_profile = {
                "styles": profile.get("styles", []),
                "budget": profile.get("budget", ""),
                "regions": profile.get("regions", []),
                "duration": profile.get("duration", ""),
            }

    recs = recommend_ranked_ml(
        parsed,
        query,
        DESTINATIONS,
        user_profile=user_profile
    )

    bonus = tf_score_bonus(parsed, DESTINATIONS, parse_query)
    apply_tf_bonus(recs, bonus)

    # Exact destination should always be the first result
    exact_destination = parsed.get("destination")
    exact_match = []

    if exact_destination:
        exact_match = [
            r for r in recs
            if r.get("slug") == exact_destination
        ]

    other_recs = [
        r for r in recs
        if r.get("slug") != exact_destination
    ]

    if exact_match:
        recs = exact_match + other_recs
    else:
        # Sort only the remaining recommendations
        recs.sort(
            key=lambda x: x.get("score", 0),
            reverse=True
        )

    return JsonResponse({
        "parsed": parsed,
        "recommendations": recs
    })


@require_GET
def admin_summary_view(request):
    _user, err = require_admin(request)
    if err:
        return err
    db = get_db()
    return JsonResponse(
        {
            "summary": {
                "users": db.users.count_documents({}),
                "plans": db.saved_plans.count_documents({}),
                "feedback": db.feedback.count_documents({}),
            }
        }
    )


@require_GET
def admin_feedback_view(request):
    _user, err = require_admin(request)
    if err:
        return err
    db = get_db()
    items = list(db.feedback.find({}).sort("created_at", -1).limit(10))
    response = []
    for item in items:
        response.append(
            {
                "id": str(item["_id"]),
                "name": item.get("name", ""),
                "email": item.get("email", ""),
                "type": item.get("type", "general"),
                "message": item.get("message", ""),
            }
        )
    return JsonResponse({"feedback": response})


@require_GET
def admin_plans_view(request):
    _user, err = require_admin(request)
    if err:
        return err
    db = get_db()
    items = list(db.saved_plans.find({}).sort("created_at", -1).limit(10))
    response = []
    for item in items:
        response.append(
            {
                "id": str(item["_id"]),
                "title": item.get("title", "Untitled plan"),
                "meta": item.get("meta", ""),
            }
        )
    return JsonResponse({"plans": response})


@csrf_exempt
@require_POST
def integrations_geocode_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    return JsonResponse(geocode_address(payload.get("address", "")))


@csrf_exempt
@require_POST
def integrations_places_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    return JsonResponse(
        places_text_search(payload.get("query", ""), payload.get("region"))
    )


@csrf_exempt
@require_POST
def integrations_weather_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    return JsonResponse(
        weather_lookup(
            lat=payload.get("lat"),
            lon=payload.get("lon"),
            city=payload.get("city"),
        )
    )


@csrf_exempt
@require_POST
def integrations_travel_view(request):
    payload, err_response = parse_json_request(request)
    if err_response:
        return err_response
    return JsonResponse(
        travel_advisor_activities(
            lat=payload.get("lat"),
            lon=payload.get("lon"),
            city=payload.get("city"),
        )
    )