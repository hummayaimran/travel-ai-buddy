from django.core.management.base import BaseCommand
from apps.accounts.services import get_db
from apps.core.destinations import DESTINATIONS


class Command(BaseCommand):
    help = 'Populate destinations collection from Python DESTINATIONS data'

    def handle(self, *args, **kwargs):
        db = get_db()
        
        # Check if already populated
        count = db.destinations.count_documents({})
        if count > 0:
            self.stdout.write(f"⚠️  Destinations collection already has {count} items")
            response = input("Overwrite? (yes/no): ").strip().lower()
            if response != 'yes':
                self.stdout.write("Cancelled.")
                return
            db.destinations.delete_many({})
        
        # Insert all destinations
        result = db.destinations.insert_many(DESTINATIONS)
        self.stdout.write(
            self.style.SUCCESS(f'✅ Successfully populated {len(result.inserted_ids)} destinations')
        )
        
        # Verify
        count = db.destinations.count_documents({})
        destinations = list(db.destinations.find({}).sort("title", 1))
        self.stdout.write("\nPopulated destinations:")
        for i, dest in enumerate(destinations, 1):
            self.stdout.write(f"  {i}. {dest['title']}")
