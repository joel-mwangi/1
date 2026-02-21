'use client';
import { useState } from 'react';
import MaintenanceUpdateForm from './MaintenanceUpdateForm';

export default function MaintenanceTicketCard({ ticket, onUpdate, session }) {
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const getUrgencyColor = (urgency) => {
    switch (urgency) {
      case 'emergency':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'high':
        return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'low':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'in_progress':
        return 'bg-blue-100 text-blue-800';
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return dateString;
    }
  };

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-lg font-semibold text-gray-900">
                {ticket.title}
              </h3>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(ticket.status)}`}>
                {ticket.status.replace('_', ' ').charAt(0).toUpperCase() + ticket.status.replace('_', ' ').slice(1)}
              </span>
              {ticket.agent_urgency_level && (
                <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getUrgencyColor(ticket.agent_urgency_level)}`}>
                  {ticket.agent_urgency_level.charAt(0).toUpperCase() + ticket.agent_urgency_level.slice(1)}
                </span>
              )}
            </div>

            {/* Property and Unit Information */}
            <div className="mb-3">
              {ticket.property && (
                <p className="text-sm text-gray-600">
                  <span className="font-medium">Property:</span> {ticket.property.name}
                </p>
              )}
              {ticket.listing && (
                <p className="text-sm text-gray-600">
                  <span className="font-medium">Unit:</span> {ticket.listing.unit_number || ticket.listing.title}
                </p>
              )}
            </div>

            {/* Tenant Information */}
            <div className="mb-3 p-3 bg-gray-50 rounded-lg">
              <p className="text-sm font-medium text-gray-700 mb-1">Tenant Information</p>
              <p className="text-sm text-gray-900">
                {ticket.tenant?.first_name} {ticket.tenant?.last_name}
              </p>
              <p className="text-sm text-gray-600">{ticket.tenant?.email}</p>
              {ticket.tenant?.phone && (
                <p className="text-sm text-gray-600">📞 {ticket.tenant.phone}</p>
              )}
            </div>

            {/* Issue Description */}
            <div className="mb-3">
              <p className="text-sm font-medium text-gray-700 mb-1">Issue Description:</p>
              <p className="text-sm text-gray-900">{ticket.description}</p>
            </div>

            {/* Original Priority */}
            <div className="mb-3">
              <p className="text-sm text-gray-600">
                <span className="font-medium">Reported Priority:</span>{' '}
                <span className={`px-2 py-0.5 rounded text-xs ${
                  ticket.priority === 'urgent' ? 'bg-red-100 text-red-800' :
                  ticket.priority === 'high' ? 'bg-orange-100 text-orange-800' :
                  ticket.priority === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                  'bg-blue-100 text-blue-800'
                }`}>
                  {ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1)}
                </span>
              </p>
            </div>

            {/* Agent Assessment */}
            {ticket.agent_urgency_level && (
              <div className="mb-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <p className="text-sm font-medium text-blue-900 mb-1">Agent Assessment</p>
                <p className="text-sm text-blue-800">
                  <span className="font-medium">Urgency Level:</span>{' '}
                  {ticket.agent_urgency_level.charAt(0).toUpperCase() + ticket.agent_urgency_level.slice(1)}
                </p>
                {ticket.agent_notes && (
                  <p className="text-sm text-blue-800 mt-2">
                    <span className="font-medium">Notes:</span> {ticket.agent_notes}
                  </p>
                )}
              </div>
            )}

            {/* Service Provider Information */}
            {ticket.service_provider_name && (
              <div className="mb-3 p-3 bg-green-50 rounded-lg border border-green-200">
                <p className="text-sm font-medium text-green-900 mb-1">Service Provider</p>
                <p className="text-sm text-green-800">
                  <span className="font-medium">Name:</span> {ticket.service_provider_name}
                </p>
                {ticket.service_provider_contact && (
                  <p className="text-sm text-green-800">
                    <span className="font-medium">Contact:</span> {ticket.service_provider_contact}
                  </p>
                )}
              </div>
            )}

            {/* Cost Information */}
            {(ticket.estimated_cost || ticket.final_cost) && (
              <div className="mb-3 p-3 bg-purple-50 rounded-lg border border-purple-200">
                <p className="text-sm font-medium text-purple-900 mb-1">Cost Information</p>
                {ticket.estimated_cost && (
                  <p className="text-sm text-purple-800">
                    <span className="font-medium">Estimated Cost:</span> ${parseFloat(ticket.estimated_cost).toFixed(2)}
                  </p>
                )}
                {ticket.final_cost && (
                  <p className="text-sm text-purple-800">
                    <span className="font-medium">Final Cost:</span> ${parseFloat(ticket.final_cost).toFixed(2)}
                  </p>
                )}
                {ticket.landlord_payment_approved && (
                  <p className="text-sm text-green-600 mt-1 font-medium">
                    ✓ Payment Approved by Landlord
                  </p>
                )}
              </div>
            )}

            {/* Inspection Photos */}
            {ticket.agent_inspection_photos && ticket.agent_inspection_photos.length > 0 && (
              <div className="mb-3">
                <p className="text-sm font-medium text-gray-700 mb-2">Inspection Photos ({ticket.agent_inspection_photos.length})</p>
                <div className="grid grid-cols-3 gap-2">
                  {ticket.agent_inspection_photos.slice(0, 3).map((photo, index) => (
                    <div key={index} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                      <img
                        src={photo}
                        alt={`Inspection photo ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                  {ticket.agent_inspection_photos.length > 3 && (
                    <div className="relative aspect-square rounded-lg overflow-hidden bg-gray-200 flex items-center justify-center">
                      <p className="text-sm font-medium text-gray-600">
                        +{ticket.agent_inspection_photos.length - 3} more
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Timestamps */}
            <div className="text-xs text-gray-500 space-y-1 mt-3">
              <p>Reported: {formatDate(ticket.created_at)}</p>
              {ticket.updated_at && ticket.updated_at !== ticket.created_at && (
                <p>Last Updated: {formatDate(ticket.updated_at)}</p>
              )}
              {ticket.completed_date && (
                <p>Completed: {formatDate(ticket.completed_date)}</p>
              )}
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
            {error}
          </div>
        )}

        {/* Action Buttons */}
        {ticket.status !== 'completed' && ticket.status !== 'cancelled' && (
          <div className="flex gap-3 mt-4">
            <button
              onClick={() => setShowUpdateForm(!showUpdateForm)}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              {showUpdateForm ? 'Hide Update Form' : 'Update Ticket'}
            </button>
          </div>
        )}

        {ticket.status === 'completed' && (
          <div className="mt-4 p-3 bg-green-50 rounded-lg border border-green-200">
            <p className="text-sm font-medium text-green-900">
              ✓ This maintenance request has been completed
            </p>
          </div>
        )}
      </div>

      {/* Maintenance Update Form */}
      {showUpdateForm && (
        <div className="border-t border-gray-200 p-6 bg-gray-50">
          <MaintenanceUpdateForm
            ticket={ticket}
            session={session}
            onUpdated={() => {
              setShowUpdateForm(false);
              if (onUpdate) onUpdate();
            }}
            onClose={() => setShowUpdateForm(false)}
          />
        </div>
      )}
    </div>
  );
}
