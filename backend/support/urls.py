from rest_framework.routers import DefaultRouter
from .views import SupportTicketViewSet, SupportCategoryViewSet, SupportKnowledgeBaseViewSet

router = DefaultRouter()
router.register(r'tickets', SupportTicketViewSet, basename='support-ticket')
router.register(r'categories', SupportCategoryViewSet, basename='support-category')
router.register(r'knowledge-base', SupportKnowledgeBaseViewSet, basename='knowledge-base')

urlpatterns = router.urls
