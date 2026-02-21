'use client';
import { useState } from 'react';

export default function MaintenanceUpdateForm({ ticket, session, onUpdated, onClose }) {
  const [formData, setFormData] = useState({
    agent_urgency_level: ticket.agent_urgency_level || '',
    service_provider_name: ticket.service_provider_name || '',
    service_provider_contact: ticket.service_provider_contact || '',
    estimated_cost: ticket.estimated_cost || '',
    final_cost: ticket.final_cost || '',
    agent_notes: ticket.agent_notes || '',
    status: ticket.status || 'pending',
    agent_inspection_photos: ticket.agent_inspection_photos || []
  });
  const [photoUrls, setPhotoUrls] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requestingPayment, setRequestingPayment] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleAddPhotos = () => {
    if (!photoUrls.trim()) return;
    
    const urls = photoUrls.split('\n').map(url => url.trim()).filter(url => url);
    setFormData(prev => ({
      ...prev,
      agent_inspection_photos: [...prev.agent_inspection_photos, ...urls]
    }));
    setPhotoUrls('');
  };

  const handleRemovePhoto = (index) => {
    setFormData(prev => ({
      ...prev,
      agent_inspection_photos: prev.agent_inspection_photos.filter((_, i) => i !== index)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/maintenance-requests/${ticket.id}/agent-update/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(formData),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update maintenance ticket');
      }

      if (onUpdated) onUpdated();
    } catch (error) {
      console.error('Error updating ticket:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestPayment = async () => {
    if (!formData.final_cost) {
      setError('Please enter the final cost before requesting payment');
      return;
    }

    if (!confirm('Are you sure you want to request payment approval from the landlord?')) {
      return;
    }

    setRequestingPayment(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/maintenance-requests/${ticket.id}/request-payment/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            final_cost: formData.final_cost
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to request payment');
      }

      if (onUpdated) onUpdated();
    } catch (error) {
      console.error('Error requesting payment:', error);
      setError(error.message);
    } finally {
      setRequestingPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Update Maintenance Ticket</h3>
        {onClose && (
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Urgency Level */}
        <div>
          <label htmlFor="agent_urgency_level" className="block text-sm font-medium text-gray-700 mb-2">
            Urgency Level <span className="text-red-500">*</span>
          </label>
          <select
            id="agent_urgency_level"
            name="agent_urgency_level"
            value={formData.agent_urgency_level}
            onChange={handleChange}
            required
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">Select urgency level</option>
            <option value="low">Low - Can wait, routine maintenance</option>
            <option value="medium">Medium - Should be addressed soon</option>
            <option value="high">High - Needs prompt attention</option>
            <option value="emergency">Emergency - Immediate action required</option>
          </select>
          <p className="mt-1 text-xs text-gray-500">
            Assess the urgency based on your inspection
          </p>
        </div>

        {/* Status */}
        <div>
          <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-2">
            Status
          </label>
          <select
            id="status"
            name="status"
            value={formData.status}
            onChange={handleChange}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {/* Inspection Photos */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Inspection Photos
          </label>
          
          {/* Current Photos */}
          {formData.agent_inspection_photos.length > 0 && (
            <div className="mb-3 grid grid-cols-3 gap-2">
              {formData.agent_inspection_photos.map((photo, index) => (
                <div key={index} className="relative group">
                  <div className="aspect-square rounded-lg overflow-hidden bg-gray-100">
                    <img
                      src={photo}
                      alt={`Inspection photo ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(index)}
                    className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add Photos */}
          <div className="space-y-2">
            <textarea
              value={photoUrls}
              onChange={(e) => setPhotoUrls(e.target.value)}
              placeholder="Enter photo URLs (one per line)"
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <button
              type="button"
              onClick={handleAddPhotos}
              className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors text-sm"
            >
              Add Photos
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Upload photos to your image hosting service and paste the URLs here
          </p>
        </div>

        {/* Service Provider Details */}
        <div className="border-t border-gray-200 pt-4">
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Service Provider Details</h4>
          
          <div className="space-y-4">
            <div>
              <label htmlFor="service_provider_name" className="block text-sm font-medium text-gray-700 mb-2">
                Service Provider Name
              </label>
              <input
                type="text"
                id="service_provider_name"
                name="service_provider_name"
                value={formData.service_provider_name}
                onChange={handleChange}
                placeholder="e.g., ABC Plumbing Services"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label htmlFor="service_provider_contact" className="block text-sm font-medium text-gray-700 mb-2">
                Service Provider Contact
              </label>
              <input
                type="text"
                id="service_provider_contact"
                name="service_provider_contact"
                value={formData.service_provider_contact}
                onChange={handleChange}
                placeholder="Phone number or email"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>

        {/* Cost Information */}
        <div className="border-t border-gray-200 pt-4">
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Cost Information</h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="estimated_cost" className="block text-sm font-medium text-gray-700 mb-2">
                Estimated Cost ($)
              </label>
              <input
                type="number"
                id="estimated_cost"
                name="estimated_cost"
                value={formData.estimated_cost}
                onChange={handleChange}
                step="0.01"
                min="0"
                placeholder="0.00"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label htmlFor="final_cost" className="block text-sm font-medium text-gray-700 mb-2">
                Final Cost ($)
              </label>
              <input
                type="number"
                id="final_cost"
                name="final_cost"
                value={formData.final_cost}
                onChange={handleChange}
                step="0.01"
                min="0"
                placeholder="0.00"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <p className="mt-1 text-xs text-gray-500">
                Enter final cost to request payment approval
              </p>
            </div>
          </div>
        </div>

        {/* Agent Notes */}
        <div>
          <label htmlFor="agent_notes" className="block text-sm font-medium text-gray-700 mb-2">
            Agent Notes
          </label>
          <textarea
            id="agent_notes"
            name="agent_notes"
            value={formData.agent_notes}
            onChange={handleChange}
            rows={4}
            placeholder="Add detailed notes about the inspection, repairs needed, or work completed..."
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-4 border-t border-gray-200">
          <button
            type="submit"
            disabled={loading || requestingPayment}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Updating...' : 'Update Ticket'}
          </button>

          {formData.final_cost && (
            <button
              type="button"
              onClick={handleRequestPayment}
              disabled={loading || requestingPayment}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {requestingPayment ? 'Requesting...' : 'Request Payment Approval'}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={loading || requestingPayment}
              className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Help Text */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="text-sm font-semibold text-blue-900 mb-2">💡 Tips for Updating Tickets</h4>
        <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
          <li>Always assess and set the urgency level based on your inspection</li>
          <li>Upload photos of the issue to help the landlord understand the situation</li>
          <li>Provide detailed notes about what needs to be done</li>
          <li>Get quotes from service providers and enter estimated costs</li>
          <li>Once work is completed, enter the final cost and request payment approval</li>
        </ul>
      </div>
    </div>
  );
}
