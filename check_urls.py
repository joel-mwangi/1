import os
import sys
import django

# Add backend to path
sys.path.insert(0, 'backend')

# Set Django settings
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'homebase_backend.settings')

# Setup Django
django.setup()

# Now import and check URLs
from listings.urls import router

print("Registered URLs:")
for url in router.urls:
    print(f"  {url.pattern}")
