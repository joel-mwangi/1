from rest_framework import permissions
from .models import PropertyAgent


class IsLandlordOrAgent(permissions.BasePermission):
    """
    Permission class that allows landlords and agents to access property agent endpoints.
    Landlords can see their assignments, agents can see their assignments.
    """
    
    def has_permission(self, request, view):
        """Check if user is authenticated and is either landlord or agent"""
        return (
            request.user.is_authenticated and 
            request.user.role in ['landlord', 'agent', 'admin']
        )
    
    def has_object_permission(self, request, view, obj):
        """
        Check if user has permission to access specific PropertyAgent object.
        - Landlords can access assignments they created
        - Agents can access assignments where they are the agent
        - Admins can access all
        """
        if request.user.role == 'admin':
            return True
        
        if request.user.role == 'landlord':
            return obj.landlord == request.user
        
        if request.user.role == 'agent':
            return obj.agent == request.user
        
        return False


class IsPropertyOwner(permissions.BasePermission):
    """
    Permission class that checks if the user is the owner of a property.
    Used for landlord-only actions.
    """
    
    def has_permission(self, request, view):
        """Check if user is authenticated and is a landlord"""
        return request.user.is_authenticated and request.user.role in ['landlord', 'admin']
    
    def has_object_permission(self, request, view, obj):
        """Check if user owns the property"""
        if request.user.role == 'admin':
            return True
        
        # For PropertyAgent objects
        if isinstance(obj, PropertyAgent):
            return obj.landlord == request.user
        
        # For Property objects
        if hasattr(obj, 'landlord'):
            return obj.landlord == request.user
        
        return False
