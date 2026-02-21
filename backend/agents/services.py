"""
Service functions for agent-related business logic
"""
from decimal import Decimal
from django.utils import timezone
from django.core.exceptions import PermissionDenied
from .models import AgentCommission, PropertyAgent, AuditLog


def calculate_and_create_commission(booking):
    """
    Calculate and create commission for a booking if the property has an assigned agent.
    
    This function should be called when a booking is approved/confirmed.
    
    Args:
        booking: The Booking instance that was approved
        
    Returns:
        AgentCommission instance if created, None if no agent assigned or no commission rate
    """
    # Get the listing's property (new schema: parent_property, legacy fallback: property)
    listing = booking.listing
    property_obj = getattr(listing, 'parent_property', None) or getattr(listing, 'property', None)
    
    # If listing doesn't have a property, no commission
    if not property_obj:
        return None

    # Idempotency guard: one commission per booking.
    existing_commission = AgentCommission.objects.filter(booking=booking).first()
    if existing_commission:
        return existing_commission
    
    # Get the active agent assignment for this property
    try:
        property_agent = PropertyAgent.objects.get(
            property=property_obj,
            status='active'
        )
    except PropertyAgent.DoesNotExist:
        # No active agent assigned to this property
        return None
    
    # If no commission rate is set, no commission
    if not property_agent.commission_rate:
        return None
    
    # Calculate commission amount
    # Commission is based on monthly_rent (the booking amount)
    booking_amount = booking.monthly_rent
    commission_rate = property_agent.commission_rate
    commission_amount = (booking_amount * commission_rate) / Decimal('100')
    
    # Create the commission record
    commission = AgentCommission.objects.create(
        agent=property_agent.agent,
        booking=booking,
        property_agent=property_agent,
        property=property_obj,
        amount=commission_amount,
        commission_rate=commission_rate,
        status='pending'
    )
    
    return commission


def approve_commission(commission):
    """
    Approve a commission for payment.
    
    Args:
        commission: The AgentCommission instance to approve
        
    Returns:
        The updated AgentCommission instance
    """
    commission.status = 'approved'
    commission.save(update_fields=['status'])
    return commission


def mark_commission_paid(commission):
    """
    Mark a commission as paid.
    
    Args:
        commission: The AgentCommission instance to mark as paid
        
    Returns:
        The updated AgentCommission instance
    """
    commission.status = 'paid'
    commission.paid_at = timezone.now()
    commission.save(update_fields=['status', 'paid_at'])
    return commission


def get_agent_commission_summary(agent):
    """
    Get commission summary for an agent.
    
    Args:
        agent: The User instance (agent)
        
    Returns:
        Dictionary with commission statistics
    """
    commissions = AgentCommission.objects.filter(agent=agent)
    
    total_earned = sum(c.amount for c in commissions.filter(status='paid'))
    total_pending = sum(c.amount for c in commissions.filter(status='pending'))
    total_approved = sum(c.amount for c in commissions.filter(status='approved'))
    
    return {
        'total_earned': total_earned,
        'total_pending': total_pending,
        'total_approved': total_approved,
        'total_commissions': commissions.count(),
        'paid_commissions': commissions.filter(status='paid').count(),
        'pending_commissions': commissions.filter(status='pending').count(),
        'approved_commissions': commissions.filter(status='approved').count(),
    }


def get_property_commission_summary(property_obj):
    """
    Get commission summary for a property.
    
    Args:
        property_obj: The Property instance
        
    Returns:
        Dictionary with commission statistics for the property
    """
    commissions = AgentCommission.objects.filter(property=property_obj)
    
    total_paid = sum(c.amount for c in commissions.filter(status='paid'))
    total_pending = sum(c.amount for c in commissions.filter(status='pending'))
    total_approved = sum(c.amount for c in commissions.filter(status='approved'))
    
    return {
        'total_paid': total_paid,
        'total_pending': total_pending,
        'total_approved': total_approved,
        'total_commissions': commissions.count(),
    }



# Permission Checking Services

def check_agent_permission(agent, property_obj, permission_name):
    """
    Check if an agent has a specific permission for a property.
    
    This function verifies that:
    1. The agent has an active assignment to the property
    2. The agent has the specified permission enabled
    
    Args:
        agent: The User instance (agent)
        property_obj: The Property instance
        permission_name: String name of the permission to check (e.g., 'can_manage_tours')
        
    Returns:
        bool: True if agent has the permission, False otherwise
        
    Raises:
        PermissionDenied: If agent doesn't have permission (with descriptive message)
    """
    try:
        assignment = PropertyAgent.objects.get(
            property=property_obj,
            agent=agent,
            status='active'
        )
    except PropertyAgent.DoesNotExist:
        raise PermissionDenied("You do not have access to this property")
    
    # Check if the specific permission is enabled
    has_permission = getattr(assignment, permission_name, False)
    
    if not has_permission:
        raise PermissionDenied(f"You do not have permission to perform this action")
    
    return True


def has_agent_permission(agent, property_obj, permission_name):
    """
    Check if an agent has a specific permission for a property (non-raising version).
    
    This is a non-raising version of check_agent_permission that returns a boolean
    instead of raising PermissionDenied.
    
    Args:
        agent: The User instance (agent)
        property_obj: The Property instance
        permission_name: String name of the permission to check (e.g., 'can_manage_tours')
        
    Returns:
        bool: True if agent has the permission, False otherwise
    """
    try:
        assignment = PropertyAgent.objects.get(
            property=property_obj,
            agent=agent,
            status='active'
        )
        return getattr(assignment, permission_name, False)
    except PropertyAgent.DoesNotExist:
        return False


def is_agent_assigned_to_property(agent, property_obj):
    """
    Check if an agent has an active assignment to a property.
    
    Args:
        agent: The User instance (agent)
        property_obj: The Property instance
        
    Returns:
        bool: True if agent has active assignment, False otherwise
    """
    return PropertyAgent.objects.filter(
        property=property_obj,
        agent=agent,
        status='active'
    ).exists()


def get_agent_assignment(agent, property_obj):
    """
    Get the active PropertyAgent assignment for an agent and property.
    
    Args:
        agent: The User instance (agent)
        property_obj: The Property instance
        
    Returns:
        PropertyAgent instance if found, None otherwise
    """
    try:
        return PropertyAgent.objects.get(
            property=property_obj,
            agent=agent,
            status='active'
        )
    except PropertyAgent.DoesNotExist:
        return None


def revoke_agent_permission(assignment, permission_name):
    """
    Immediately revoke a specific permission from an agent assignment.
    
    This function updates the permission field and saves the assignment,
    ensuring immediate effect of the permission revocation.
    
    Args:
        assignment: The PropertyAgent instance
        permission_name: String name of the permission to revoke (e.g., 'can_manage_tours')
        
    Returns:
        PropertyAgent: The updated assignment instance
    """
    if hasattr(assignment, permission_name):
        setattr(assignment, permission_name, False)
        assignment.save(update_fields=[permission_name, 'updated_at'])
    return assignment


def update_agent_permissions(assignment, permissions_dict):
    """
    Update multiple permissions for an agent assignment.
    
    This function updates multiple permission fields at once and ensures
    immediate effect of all permission changes.
    
    Args:
        assignment: The PropertyAgent instance
        permissions_dict: Dictionary of permission names to boolean values
                         e.g., {'can_manage_tours': True, 'can_approve_applications': False}
        
    Returns:
        PropertyAgent: The updated assignment instance
    """
    update_fields = []
    
    for permission_name, value in permissions_dict.items():
        if hasattr(assignment, permission_name):
            setattr(assignment, permission_name, value)
            update_fields.append(permission_name)
    
    if update_fields:
        update_fields.append('updated_at')
        assignment.save(update_fields=update_fields)
    
    return assignment


def deactivate_agent_assignment(assignment):
    """
    Deactivate an agent assignment, immediately revoking all access.
    
    This function sets the assignment status to 'removed' and records
    the deactivation timestamp, ensuring immediate access revocation.
    
    Args:
        assignment: The PropertyAgent instance to deactivate
        
    Returns:
        PropertyAgent: The updated assignment instance
    """
    assignment.status = 'removed'
    assignment.deactivated_at = timezone.now()
    assignment.save(update_fields=['status', 'deactivated_at', 'updated_at'])
    return assignment


def get_agent_properties(agent):
    """
    Get all properties that an agent has active assignments for.
    
    Args:
        agent: The User instance (agent)
        
    Returns:
        QuerySet of Property instances
    """
    from .models import Property
    
    return Property.objects.filter(
        assigned_agents__agent=agent,
        assigned_agents__status='active'
    ).distinct()


def filter_by_agent_properties(queryset, agent, property_field='property'):
    """
    Filter a queryset to only include items for properties assigned to an agent.
    
    This is a utility function for implementing data access restrictions.
    
    Args:
        queryset: The queryset to filter
        agent: The User instance (agent)
        property_field: The field name that links to Property (default: 'property')
        
    Returns:
        Filtered queryset
    """
    agent_properties = get_agent_properties(agent)
    filter_kwargs = {f'{property_field}__in': agent_properties}
    return queryset.filter(**filter_kwargs)


# Audit Logging Services

def log_agent_action(user, action, property_obj=None, details=None, request=None):
    """
    Log an agent action to the audit log.
    
    This function creates an audit log entry for any agent action, capturing
    the user, action type, property context, and additional details.
    
    Args:
        user: The User instance who performed the action
        action: String action type (must be one of AuditLog.ACTION_CHOICES)
        property_obj: The Property instance (optional, for property-specific actions)
        details: Dictionary of additional details about the action (optional)
        request: The HTTP request object (optional, for IP and user agent tracking)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    # Extract IP address and user agent from request if provided
    ip_address = None
    user_agent = ""
    
    if request:
        # Get IP address from request
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip_address = x_forwarded_for.split(',')[0].strip()
        else:
            ip_address = request.META.get('REMOTE_ADDR')
        
        # Get user agent
        user_agent = request.META.get('HTTP_USER_AGENT', '')
    
    # Create the audit log entry
    audit_log = AuditLog.objects.create(
        user=user,
        action=action,
        property=property_obj,
        details=details,
        ip_address=ip_address,
        user_agent=user_agent
    )
    
    return audit_log


def log_property_data_access(user, property_obj, access_type, details=None, request=None):
    """
    Log when an agent accesses property data.
    
    This function specifically logs data access events for security auditing.
    
    Args:
        user: The User instance who accessed the data
        property_obj: The Property instance that was accessed
        access_type: String describing the type of access ('property_data', 'student_documents', 'application_data')
        details: Dictionary of additional details (e.g., which documents were accessed)
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    action_map = {
        'property_data': 'property_data_accessed',
        'student_documents': 'student_documents_accessed',
        'application_data': 'application_data_accessed'
    }
    
    action = action_map.get(access_type, 'property_data_accessed')
    
    if details is None:
        details = {'access_type': access_type}
    else:
        details['access_type'] = access_type
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def log_agent_assignment_action(user, action, property_obj, agent=None, details=None, request=None):
    """
    Log agent assignment related actions.
    
    Args:
        user: The User instance who performed the action (usually landlord)
        action: String action type ('agent_assigned', 'agent_removed', 'permissions_updated', etc.)
        property_obj: The Property instance
        agent: The agent User instance (optional, for assignment actions)
        details: Dictionary of additional details
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    if agent:
        details['agent_id'] = str(agent.id)
        details['agent_name'] = agent.get_full_name()
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def log_tour_action(user, action, property_obj, tour=None, details=None, request=None):
    """
    Log tour management actions.
    
    Args:
        user: The User instance who performed the action
        action: String action type ('tour_requested', 'tour_accepted', etc.)
        property_obj: The Property instance
        tour: The PropertyTour instance (optional)
        details: Dictionary of additional details
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    if tour:
        details['tour_id'] = str(tour.id)
        details['student_id'] = str(tour.student.id)
        details['student_name'] = tour.student.get_full_name()
        if tour.scheduled_date:
            details['scheduled_date'] = tour.scheduled_date.isoformat()
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def log_application_action(user, action, property_obj, booking=None, recommendation=None, details=None, request=None):
    """
    Log application review and recommendation actions.
    
    Args:
        user: The User instance who performed the action
        action: String action type ('application_reviewed', 'recommendation_submitted', etc.)
        property_obj: The Property instance
        booking: The Booking instance (optional)
        recommendation: The AgentRecommendation instance (optional)
        details: Dictionary of additional details
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    if booking:
        details['booking_id'] = str(booking.id)
        details['student_id'] = str(booking.student.id)
        details['student_name'] = booking.student.get_full_name()
        details['listing_id'] = str(booking.listing.id)
    
    if recommendation:
        details['recommendation_id'] = str(recommendation.id)
        details['rating'] = recommendation.rating
        details['recommendation'] = recommendation.recommendation
        details['is_final_decision'] = recommendation.is_final_decision
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def log_maintenance_action(user, action, property_obj, maintenance_request=None, details=None, request=None):
    """
    Log maintenance coordination actions.
    
    Args:
        user: The User instance who performed the action
        action: String action type ('maintenance_assigned', 'maintenance_updated', etc.)
        property_obj: The Property instance
        maintenance_request: The MaintenanceRequest instance (optional)
        details: Dictionary of additional details
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    if maintenance_request:
        details['maintenance_id'] = str(maintenance_request.id)
        details['listing_id'] = str(maintenance_request.listing.id)
        if hasattr(maintenance_request, 'agent_urgency_level') and maintenance_request.agent_urgency_level:
            details['urgency_level'] = maintenance_request.agent_urgency_level
        if hasattr(maintenance_request, 'estimated_cost') and maintenance_request.estimated_cost:
            details['estimated_cost'] = str(maintenance_request.estimated_cost)
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def log_inspection_action(user, action, property_obj, inspection=None, details=None, request=None):
    """
    Log inspection actions.
    
    Args:
        user: The User instance who performed the action
        action: String action type ('inspection_scheduled', 'inspection_completed', etc.)
        property_obj: The Property instance
        inspection: The PropertyInspection instance (optional)
        details: Dictionary of additional details
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    if inspection:
        details['inspection_id'] = str(inspection.id)
        details['inspection_type'] = inspection.inspection_type
        details['inspection_scope'] = inspection.inspection_scope
        details['scheduled_date'] = inspection.scheduled_date.isoformat()
        if inspection.completed_date:
            details['completed_date'] = inspection.completed_date.isoformat()
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def log_commission_action(user, action, property_obj, commission=None, details=None, request=None):
    """
    Log commission-related actions.
    
    Args:
        user: The User instance who performed the action
        action: String action type ('commission_calculated', 'commission_paid', etc.)
        property_obj: The Property instance
        commission: The AgentCommission instance (optional)
        details: Dictionary of additional details
        request: The HTTP request object (optional)
        
    Returns:
        AuditLog: The created audit log entry
    """
    if details is None:
        details = {}
    
    if commission:
        details['commission_id'] = str(commission.id)
        details['agent_id'] = str(commission.agent.id)
        details['agent_name'] = commission.agent.get_full_name()
        details['amount'] = str(commission.amount)
        details['commission_rate'] = str(commission.commission_rate)
        details['booking_id'] = str(commission.booking.id)
    
    return log_agent_action(
        user=user,
        action=action,
        property_obj=property_obj,
        details=details,
        request=request
    )


def get_audit_logs_for_property(property_obj, limit=None):
    """
    Get audit logs for a specific property.
    
    Args:
        property_obj: The Property instance
        limit: Optional limit on number of logs to return
        
    Returns:
        QuerySet of AuditLog instances
    """
    logs = AuditLog.objects.filter(property=property_obj).order_by('-timestamp')
    
    if limit:
        logs = logs[:limit]
    
    return logs


def get_audit_logs_for_agent(agent, limit=None):
    """
    Get audit logs for a specific agent.
    
    Args:
        agent: The User instance (agent)
        limit: Optional limit on number of logs to return
        
    Returns:
        QuerySet of AuditLog instances
    """
    logs = AuditLog.objects.filter(user=agent).order_by('-timestamp')
    
    if limit:
        logs = logs[:limit]
    
    return logs


def get_audit_logs_for_landlord(landlord, limit=None):
    """
    Get audit logs for all properties owned by a landlord.
    
    Args:
        landlord: The User instance (landlord)
        limit: Optional limit on number of logs to return
        
    Returns:
        QuerySet of AuditLog instances
    """
    from .models import Property
    
    landlord_properties = Property.objects.filter(landlord=landlord)
    logs = AuditLog.objects.filter(property__in=landlord_properties).order_by('-timestamp')
    
    if limit:
        logs = logs[:limit]
    
    return logs
