from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    PropertyViewSet, 
    PropertyAgentViewSet, 
    PropertyTourViewSet, 
    AgentRecommendationViewSet, 
    PropertyInspectionViewSet, 
    AgentNotificationViewSet,
    AgentCommissionViewSet
)

router = DefaultRouter()
router.register(r'properties', PropertyViewSet, basename='property')
router.register(r'assignments', PropertyAgentViewSet, basename='property-agent')
router.register(r'tours', PropertyTourViewSet, basename='property-tour')
router.register(r'recommendations', AgentRecommendationViewSet, basename='agent-recommendation')
router.register(r'inspections', PropertyInspectionViewSet, basename='property-inspection')
router.register(r'notifications', AgentNotificationViewSet, basename='agent-notification')
router.register(r'commissions', AgentCommissionViewSet, basename='agent-commission')

urlpatterns = [
    path('', include(router.urls)),
]
