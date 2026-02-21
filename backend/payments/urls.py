from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import PaymentViewSet, EscrowViewSet
from .webhook_views import mpesa_stk_callback

router = DefaultRouter()
router.register(r'', PaymentViewSet)
router.register(r'escrow', EscrowViewSet)

urlpatterns = router.urls + [
    # M-Pesa webhook endpoint
    path('mpesa/stk-callback/', mpesa_stk_callback, name='mpesa-stk-callback'),
]
