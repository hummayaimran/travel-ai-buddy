import os
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from secrets import token_urlsafe

from bson import ObjectId
from django.contrib.auth.hashers import check_password, make_password
from pymongo import ASCENDING, MongoClient
from pymongo.errors import DuplicateKeyError


@lru_cache(maxsize=1)
def get_db():
    mongo_uri = os.getenv("MONGODB_URI", "mongodb://127.0.0.1:27017")
    db_name = os.getenv("MONGODB_DB_NAME", "travelai_buddy")
    client = MongoClient(mongo_uri)
    db = client[db_name]
    ensure_indexes(db)
    return db


def ensure_indexes(db):
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.sessions.create_index([("token", ASCENDING)], unique=True)
    db.sessions.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
    db.travel_profiles.create_index([("user_id", ASCENDING)], unique=True)
    db.saved_plans.create_index([("user_id", ASCENDING)])
    db.feedback.create_index([("user_id", ASCENDING)])
    db.password_resets.create_index([("token", ASCENDING)], unique=True)
    db.password_resets.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)


def register_user(name, email, password):
    db = get_db()
    now = datetime.now(timezone.utc)
    user = {
        "name": name.strip(),
        "email": email.strip().lower(),
        "password_hash": make_password(password),
        "is_active": True,
        "role": "user",
        "auth_provider": "password",
        "created_at": now,
        "updated_at": now,
    }
    try:
        inserted = db.users.insert_one(user)
    except DuplicateKeyError:
        return None, "Email already exists."
    user["_id"] = inserted.inserted_id
    return sanitize_user(user), None


def authenticate_user(email, password):
    db = get_db()
    user = db.users.find_one({"email": email.strip().lower(), "is_active": True})
    if not user:
        return None
    if not check_password(password, user.get("password_hash", "")):
        return None
    return user


def get_or_create_google_user(email, name):
    """
    Find an existing user by email, or create a new Google-authenticated account.
    Google accounts get a random unusable password (they can never log in with a
    password unless they later use "forgot password" to set one).
    """
    db = get_db()
    email_norm = email.strip().lower()
    now = datetime.now(timezone.utc)

    user = db.users.find_one({"email": email_norm})
    if user:
        if not user.get("is_active", True):
            return None, "This account has been disabled."
        return sanitize_user(user), None
    
    # if user does'nt exist
    user_doc = {
        "name": (name or email_norm.split("@")[0]).strip(),
        "email": email_norm,
        "password_hash": make_password(token_urlsafe(32)),
        "is_active": True,
        "role": "user",
        "auth_provider": "google",
        "created_at": now,
        "updated_at": now,
    }
    try:
        inserted = db.users.insert_one(user_doc)
    except DuplicateKeyError:
        user = db.users.find_one({"email": email_norm})
        return sanitize_user(user), None

    user_doc["_id"] = inserted.inserted_id
    return sanitize_user(user_doc), None


def create_session(user_id):
    db = get_db()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=7)
    token = token_urlsafe(32) # secure random login token
    try:
        user_ref = ObjectId(user_id)
    except Exception:
        user_ref = user_id
    db.sessions.insert_one(
        {
            "token": token,
            "user_id": user_ref,
            "created_at": now,
            "expires_at": expires_at,
        }
    )
    return token, expires_at


def delete_session(token):
    db = get_db()
    result = db.sessions.delete_one({"token": token})
    return result.deleted_count > 0


def get_user_from_token(token):
    db = get_db()
    now = datetime.now(timezone.utc)
    session = db.sessions.find_one({"token": token, "expires_at": {"$gt": now}})
    if not session:
        return None
    user_id = session["user_id"]
    if isinstance(user_id, str):
        try:
            user_id = ObjectId(user_id)
        except Exception:
            pass
    user = db.users.find_one({"_id": user_id, "is_active": True})
    if not user:
        return None
    return sanitize_user(user)


def sanitize_user(user):
    return {
        "id": str(user["_id"]),
        "name": user.get("name"),
        "email": user.get("email"),
        "role": user.get("role", "user"),
        "is_active": user.get("is_active", True),
    }


def create_password_reset_token(email):
    db = get_db()
    user = db.users.find_one({"email": email.strip().lower(), "is_active": True})
    if not user:
        return None, "User not found."
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(hours=1)
    token = token_urlsafe(32)
    db.password_resets.insert_one({
        "token": token,
        "user_id": user["_id"],
        "email": email.strip().lower(),
        "created_at": now,
        "expires_at": expires_at,
    })
    return token, None


def verify_reset_token(token):
    db = get_db()
    now = datetime.now(timezone.utc)
    reset_doc = db.password_resets.find_one({"token": token, "expires_at": {"$gt": now}})
    if not reset_doc:
        return None
    user = db.users.find_one({"_id": reset_doc["user_id"], "is_active": True})
    if not user:
        return None
    return user


def reset_password(token, new_password):
    user = verify_reset_token(token)
    if not user:
        return False, "Invalid or expired token."
    db = get_db()
    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"password_hash": make_password(new_password), "updated_at": datetime.now(timezone.utc)}}
    )
    db.password_resets.delete_many({"user_id": user["_id"]})
    return True, None