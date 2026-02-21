from rest_framework import routers
from django.urls import path, include
from .views import VerificationViewSet

router = routers.DefaultRouter()
router.register(r'', VerificationViewSet)

urlpatterns = router.urls


