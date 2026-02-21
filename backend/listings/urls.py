from rest_framework.routers import DefaultRouter
from .views import (
    ListingViewSet, BookingViewSet, MaintenanceRequestViewSet,
    PropertyDocumentViewSet
)
from .tenant_views import TenantManagementViewSet
from .landlord_views import LandlordReportsViewSet

router = DefaultRouter()
router.register(r'bookings', BookingViewSet, basename='booking')
router.register(r'tenants', TenantManagementViewSet, basename='tenant')
router.register(r'landlord', LandlordReportsViewSet, basename='landlord')
router.register(
    r'maintenance-requests',
    MaintenanceRequestViewSet,
    basename='maintenance-request'
)
router.register(
    r'property-documents',
    PropertyDocumentViewSet,
    basename='property-document'
)
# Keep the empty-prefix listing routes last to avoid swallowing named routes
# like /tenants/ as listing detail lookups.
router.register(r'', ListingViewSet, basename='listing')

urlpatterns = router.urls
