'use client';
import { useState, useEffect } from 'react';

export default function InspectionScheduler({ properties, session, onClose, onScheduled }) {
  const [formData, setFormData] = useState({
    property: '',
    listing: '',
    tenant: '',
    inspection_type: 'routine',
    inspection_scope: 'single_unit',
    scheduled_date: '',
  });
  const [units, setUnits] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch units when property is selected
  useEffect(() => {
    if (formData.property) {
      fetchUnits(formData.property);
    } else {
      setUnits([]);
      setFormData(prev => ({ ...prev, listing: '', tenant: '' }));
    }
  }, [formData.property]);

  // Fetch tenants when unit is selected
  useEffect(() => {
    if (formData.listing) {
      fetchTenants(formData.listing);
    } else {
      setTenants([]);
      setFormData(prev => ({ ...prev, tenant: '' }));
    }
  }, [formData.listing]);

  const fetchUnits = async (propertyId) => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/properties/${propertyId}/units/`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch units');
      const data = await response.json();
      setUnits(data.results || data);
    } catch (error) {
      console.error('Error fetching units:', error);
    }
  };

  const fetchTenants = async (listingId) => {
    try {
      // Fetch active bookings for the listing to get tenants
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/bookings/?listing=${listingId}&status=active`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch tenants');
      const data = await response.json();
      const bookings = data.results || data;
      
      // Extract unique tenants from bookings
      const uniqueTenants = bookings
        .filter(booking => booking.student)
        .map(booking => booking.student)
        .filter((tenant, index, self) => 
          index === self.findIndex(t => t.id === tenant.id)
        );
      
      setTenants(uniqueTenants);
    } catch (error) {
      console.error('Error fetching tenants:', error);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const getMinDateTime = () => {
    // Minimum 24 hours from now
    const minDate = new Date();
    minDate.setHours(minDate.getHours() + 24);
    return minDate.toISOString().slice(0, 16);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // Validate required fields
      if (!formData.property) {
        throw new Error('Please select a property');
      }
      if (!formData.scheduled_date) {
        throw new Error('Please select a date and time');
      }

      // Validate 24-hour advance notice
      const scheduledDate = new Date(formData.scheduled_date);
      const minDate = new Date();
      minDate.setHours(minDate.getHours() + 24);
      
      if (scheduledDate < minDate) {
        throw new Error('Inspections must be scheduled at least 24 hours in advance');
      }

      // Validate scope-specific requirements
      if (formData.inspection_scope === 'single_unit' && !formData.listing) {
        throw new Error('Please select a unit for single unit inspections');
      }

      // Prepare request data
      const requestData = {
        property: formData.property,
        inspection_type: formData.inspection_type,
        inspection_scope: formData.inspection_scope,
        scheduled_date: formData.scheduled_date,
      };

      // Add optional fields if provided
      if (formData.listing) {
        requestData.listing = formData.listing;
      }
      if (formData.tenant) {
        requestData.tenant = formData.tenant;
      }

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/inspections/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestData),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.detail || 'Failed to schedule inspection');
      }

      const data = await response.json();
      
      if (onScheduled) {
        onScheduled(data.inspection || data);
      }
    } catch (error) {
      console.error('Error scheduling inspection:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-900">Schedule Inspection</h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Property Selection */}
            <div>
              <label htmlFor="property" className="block text-sm font-medium text-gray-700 mb-2">
                Property <span className="text-red-500">*</span>
              </label>
              <select
                id="property"
                name="property"
                value={formData.property}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Select a property</option>
                {properties.map(property => (
                  <option key={property.id} value={property.id}>
                    {property.name} - {property.address}
                  </option>
                ))}
              </select>
            </div>

            {/* Inspection Type */}
            <div>
              <label htmlFor="inspection_type" className="block text-sm font-medium text-gray-700 mb-2">
                Inspection Type <span className="text-red-500">*</span>
              </label>
              <select
                id="inspection_type"
                name="inspection_type"
                value={formData.inspection_type}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="move_in">Move-In Inspection</option>
                <option value="routine">Routine Inspection</option>
                <option value="move_out">Move-Out Inspection</option>
                <option value="maintenance">Maintenance Inspection</option>
                <option value="property_wide">Property-Wide Inspection</option>
              </select>
              <p className="mt-1 text-sm text-gray-500">
                {formData.inspection_type === 'move_in' && 'Conducted before tenant moves in'}
                {formData.inspection_type === 'routine' && 'Regular property condition check'}
                {formData.inspection_type === 'move_out' && 'Conducted when tenant moves out'}
                {formData.inspection_type === 'maintenance' && 'Related to specific maintenance issue'}
                {formData.inspection_type === 'property_wide' && 'Comprehensive property inspection'}
              </p>
            </div>

            {/* Inspection Scope */}
            <div>
              <label htmlFor="inspection_scope" className="block text-sm font-medium text-gray-700 mb-2">
                Inspection Scope <span className="text-red-500">*</span>
              </label>
              <select
                id="inspection_scope"
                name="inspection_scope"
                value={formData.inspection_scope}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="single_unit">Single Unit</option>
                <option value="multiple_units">Multiple Units</option>
                <option value="common_areas">Common Areas</option>
                <option value="entire_property">Entire Property</option>
              </select>
            </div>

            {/* Unit Selection (conditional) */}
            {formData.property && (formData.inspection_scope === 'single_unit' || formData.inspection_scope === 'multiple_units') && (
              <div>
                <label htmlFor="listing" className="block text-sm font-medium text-gray-700 mb-2">
                  Unit {formData.inspection_scope === 'single_unit' && <span className="text-red-500">*</span>}
                </label>
                <select
                  id="listing"
                  name="listing"
                  value={formData.listing}
                  onChange={handleChange}
                  required={formData.inspection_scope === 'single_unit'}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Select a unit</option>
                  {units.map(unit => (
                    <option key={unit.id} value={unit.id}>
                      {unit.unit_number || unit.title}
                    </option>
                  ))}
                </select>
                {units.length === 0 && formData.property && (
                  <p className="mt-1 text-sm text-gray-500">No units available for this property</p>
                )}
              </div>
            )}

            {/* Tenant Selection (optional) */}
            {formData.listing && tenants.length > 0 && (
              <div>
                <label htmlFor="tenant" className="block text-sm font-medium text-gray-700 mb-2">
                  Tenant (Optional)
                </label>
                <select
                  id="tenant"
                  name="tenant"
                  value={formData.tenant}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Select a tenant</option>
                  {tenants.map(tenant => (
                    <option key={tenant.id} value={tenant.id}>
                      {tenant.first_name} {tenant.last_name} - {tenant.email}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-sm text-gray-500">
                  Tenant will be notified 24 hours in advance
                </p>
              </div>
            )}

            {/* Scheduled Date/Time */}
            <div>
              <label htmlFor="scheduled_date" className="block text-sm font-medium text-gray-700 mb-2">
                Scheduled Date & Time <span className="text-red-500">*</span>
              </label>
              <input
                type="datetime-local"
                id="scheduled_date"
                name="scheduled_date"
                value={formData.scheduled_date}
                onChange={handleChange}
                min={getMinDateTime()}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <p className="mt-1 text-sm text-gray-500">
                Must be scheduled at least 24 hours in advance
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? 'Scheduling...' : 'Schedule Inspection'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
