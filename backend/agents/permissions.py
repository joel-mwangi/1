from rest_framework import permissions


class IsPropertyOwner(permissions.BasePermission):
    """Permission class that checks if the user is the owner of a property."""

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in ['landlord', 'admin']

    def has_object_permission(self, request, view, obj):
        if request.user.role == 'admin':
            return True
        if hasattr(obj, 'landlord'):
            return obj.landlord == request.user
        return False
