from rest_framework import routers
from .views import UserViewSet, StudentViewSet, LandlordViewSet

router = routers.DefaultRouter()
router.register(r'', UserViewSet)
router.register(r'students', StudentViewSet)
router.register(r'landlords', LandlordViewSet)

urlpatterns = router.urls
