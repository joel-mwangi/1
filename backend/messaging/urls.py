from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_nested import routers
from . import views

router = DefaultRouter()
router.register(r'conversations', views.ConversationViewSet, basename='conversation')

# Nested router for messages within conversations
conversations_router = routers.NestedDefaultRouter(router, r'conversations', lookup='conversation')
conversations_router.register(r'messages', views.MessageViewSet, basename='conversation-messages')

urlpatterns = [
    path('', include(router.urls)),
    path('', include(conversations_router.urls)),
    
    # Legacy endpoints (keep for backward compatibility)
    path('conversations/<int:conversation_id>/messages/', views.MessageListCreateView.as_view(), name='conversation-messages'),
    path('conversations/<int:conversation_id>/send/', views.SendMessageView.as_view(), name='send-message'),
    
    # Admin endpoints
    path('stats/', views.ConversationStatsView.as_view(), name='conversation-stats'),
]
