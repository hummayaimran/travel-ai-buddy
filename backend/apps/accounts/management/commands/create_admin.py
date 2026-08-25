from datetime import datetime, timezone

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand

from apps.accounts.services import get_db


class Command(BaseCommand):
    help = "Create a new admin user or promote existing user to admin (MongoDB)."

    def add_arguments(self, parser):
        parser.add_argument("email", type=str, help="Admin email")
        parser.add_argument("password", type=str, help="Admin password (min 8 chars)")
        parser.add_argument("--name", type=str, default="Admin", dest="name", help="Display name")

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        password = options["password"]
        name = (options["name"] or "Admin").strip()

        if len(password) < 8:
            self.stderr.write(self.style.ERROR("Password must be at least 8 characters."))
            return

        db = get_db()
        now = datetime.now(timezone.utc)
        existing = db.users.find_one({"email": email})

        if existing:
            db.users.update_one(
                {"_id": existing["_id"]},
                {
                    "$set": {
                        "name": name,
                        "password_hash": make_password(password),
                        "role": "admin",
                        "is_active": True,
                        "updated_at": now,
                    }
                },
            )
            self.stdout.write(self.style.SUCCESS(f"Updated existing user to admin: {email}"))
            return

        db.users.insert_one(
            {
                "name": name,
                "email": email,
                "password_hash": make_password(password),
                "role": "admin",
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
        )
        self.stdout.write(self.style.SUCCESS(f"Created admin user: {email}"))
