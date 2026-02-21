"use client";
import Link from 'next/link';
import { 
  Building, 
  MapPin, 
  Home,
  DollarSign,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Shield,
  Wrench,
  ClipboardCheck,
  FileText,
  Users
} from 'lucide-react';

export default function PropertyCard({ assignment }) {
  const propertyData = assignment.property_details || assignment.property || {};
  const propertyId =
    typeof assignment.property === 'string'
      ? assignment.property
      : assignment.property?.id || propertyData.id;
  const { status, commission_rate, assigned_at } = assignment;
  const {
    can_manage_tours,
    can_review_applications,
    can_approve_applications,
    can_coordinate_maintenance,
    can_conduct_inspections
  } = assignment;

  // Status badge configuration
  const getStatusBadge = () => {
    const statusConfig = {
      active: { 
        color: 'bg-green-100 text-green-800 border-green-200', 
        icon: CheckCircle, 
        label: 'Active' 
      },
      pending: { 
        color: 'bg-yellow-100 text-yellow-800 border-yellow-200', 
        icon: Clock, 
        label: 'Pending' 
      },
      declined: { 
        color: 'bg-red-100 text-red-800 border-red-200', 
        icon: XCircle, 
        label: 'Declined' 
      },
      removed: { 
        color: 'bg-gray-100 text-gray-800 border-gray-200', 
        icon: XCircle, 
        label: 'Removed' 
      },
    };

    const config = statusConfig[status] || statusConfig.pending;
    const Icon = config.icon;

    return (
      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${config.color}`}>
        <Icon className="w-3 h-3 mr-1" />
        {config.label}
      </span>
    );
  };

  // Count active permissions
  const activePermissions = [
    can_manage_tours,
    can_review_applications,
    can_approve_applications,
    can_coordinate_maintenance,
    can_conduct_inspections
  ].filter(Boolean).length;

  return (
    <div className="bg-white rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 overflow-hidden group">
      <div className="relative h-40 bg-gray-100">
        <img
          src={propertyData.cover_image || propertyData.images?.[0] || "/placeholder.png"}
          alt={propertyData.name || 'Property image'}
          className="w-full h-full object-cover"
        />
      </div>

      {/* Property Header */}
      <div className="p-6 border-b border-gray-100 bg-gradient-to-br from-blue-50 to-purple-50">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-white rounded-lg shadow-sm">
                <Building className="w-5 h-5 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 group-hover:text-blue-600 transition-colors">
                {propertyData.name}
              </h3>
            </div>
            <p className="text-sm text-gray-600 mb-2">
              Property #{propertyData.property_number}
            </p>
          </div>
          {getStatusBadge()}
        </div>

        {/* Location */}
        <div className="flex items-center gap-2 text-sm text-gray-700">
          <MapPin className="w-4 h-4 text-gray-500" />
          <span className="truncate">{propertyData.address}</span>
        </div>
        <div className="text-sm text-gray-600 ml-6">
          {propertyData.city}, {propertyData.region}
        </div>
      </div>

      {/* Property Stats */}
      <div className="p-6 border-b border-gray-100">
        <div className="grid grid-cols-2 gap-4">
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <div className="flex items-center justify-center gap-1 mb-1">
              <Home className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-blue-600">
              {propertyData.total_units || 0}
            </div>
            <div className="text-xs text-blue-700 font-medium">Total Units</div>
          </div>
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <div className="flex items-center justify-center gap-1 mb-1">
              <DollarSign className="w-4 h-4 text-green-600" />
            </div>
            <div className="text-2xl font-bold text-green-600">
              {commission_rate ? `${commission_rate}%` : 'N/A'}
            </div>
            <div className="text-xs text-green-700 font-medium">Commission</div>
          </div>
        </div>
      </div>

      {/* Permissions Section */}
      <div className="p-6 border-b border-gray-100">
        <div className="flex items-center justify-between mb-3">
          <h4 className="font-semibold text-gray-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-gray-600" />
            Permissions
          </h4>
          <span className="text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded-full">
            {activePermissions} active
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <PermissionBadge
            icon={<Users className="w-3 h-3" />}
            label="Tours"
            enabled={can_manage_tours}
          />
          <PermissionBadge
            icon={<FileText className="w-3 h-3" />}
            label="Applications"
            enabled={can_review_applications}
          />
          <PermissionBadge
            icon={<CheckCircle className="w-3 h-3" />}
            label="Approve"
            enabled={can_approve_applications}
          />
          <PermissionBadge
            icon={<Wrench className="w-3 h-3" />}
            label="Maintenance"
            enabled={can_coordinate_maintenance}
          />
          <PermissionBadge
            icon={<ClipboardCheck className="w-3 h-3" />}
            label="Inspections"
            enabled={can_conduct_inspections}
            className="col-span-2"
          />
        </div>
      </div>

      {/* Assignment Info */}
      <div className="p-6 bg-gray-50">
        <div className="flex items-center gap-2 text-xs text-gray-600 mb-4">
          <Calendar className="w-3 h-3" />
          <span>Assigned: {new Date(assigned_at).toLocaleDateString()}</span>
        </div>

        {/* Action Button */}
        <div className="space-y-2">
          <Link
            href={`/dashboard/agent/properties/${propertyId}`}
            className="block w-full text-center px-4 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-200 font-semibold shadow-md hover:shadow-lg"
          >
            View More
          </Link>
          {status === 'pending' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => assignment.onAccept?.(assignment.id)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => assignment.onDecline?.(assignment.id)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                Decline
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Permission Badge Component
function PermissionBadge({ icon, label, enabled, className = '' }) {
  return (
    <div className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium ${
      enabled 
        ? 'bg-green-100 text-green-800 border border-green-200' 
        : 'bg-gray-100 text-gray-500 border border-gray-200'
    } ${className}`}>
      {enabled ? (
        <CheckCircle className="w-3 h-3" />
      ) : (
        <XCircle className="w-3 h-3" />
      )}
      <span className="truncate">{label}</span>
    </div>
  );
}
