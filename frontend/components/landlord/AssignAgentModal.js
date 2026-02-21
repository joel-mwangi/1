"use client";
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { X, User, Search, CheckCircle, AlertCircle } from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export default function AssignAgentModal({ property, onClose, onSuccess }) {
  const { data: session } = useSession();
  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  
  // Permission states
  const [permissions, setPermissions] = useState({
    can_manage_tours: true,
    can_review_applications: true,
    can_approve_applications: false,
    can_coordinate_maintenance: true,
    can_conduct_inspections: true,
  });
  
  // Commission rate state
  const [commissionRate, setCommissionRate] = useState('');
  const [commissionError, setCommissionError] = useState('');

  const getFriendlyAssignmentError = (errorData) => {
    const rawMessage =
      errorData?.detail ||
      errorData?.error ||
      errorData?.agent?.[0] ||
      errorData?.property?.[0] ||
      '';

    if (typeof rawMessage === 'string') {
      if (rawMessage.includes('already has an open assignment for this property')) {
        return 'This agent already has a pending or active assignment for this property. Please choose another agent.';
      }
      if (rawMessage.includes('already has an active agent assignment')) {
        return 'This property already has an active agent. You can invite another agent, but only one can become active at a time.';
      }
      return rawMessage;
    }

    return 'Unable to assign agent right now. Please try again.';
  };

  // Fetch available agents on mount
  useEffect(() => {
    if (session?.accessToken) {
      fetchAvailableAgents();
    }
  }, [session]);

  const fetchAvailableAgents = async () => {
    try {
      setLoading(true);
      setError('');

      const url = new URL(`${API_BASE_URL}/api/agents/assignments/available_agents/`);
      if (searchQuery) {
        url.searchParams.append('search', searchQuery);
      }

      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        throw new Error('Failed to fetch available agents');
      }

      const data = await res.json();
      setAgents(data);
    } catch (err) {
      console.error('Error fetching agents:', err);
      setError(err.message || 'Failed to load agents');
    } finally {
      setLoading(false);
    }
  };

  // Debounced search
  useEffect(() => {
    if (session?.accessToken) {
      const timer = setTimeout(() => {
        fetchAvailableAgents();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [searchQuery]);

  const handlePermissionChange = (permission) => {
    setPermissions(prev => ({
      ...prev,
      [permission]: !prev[permission]
    }));
  };

  const handleCommissionRateChange = (e) => {
    const value = e.target.value;
    setCommissionRate(value);
    
    // Validate commission rate
    if (value === '') {
      setCommissionError('');
      return;
    }
    
    const numValue = parseFloat(value);
    if (isNaN(numValue)) {
      setCommissionError('Commission rate must be a number');
    } else if (numValue < 0 || numValue > 100) {
      setCommissionError('Commission rate must be between 0 and 100');
    } else {
      setCommissionError('');
    }
  };

  const validateForm = () => {
    // Check if agent is selected
    if (!selectedAgent) {
      setError('Please select an agent');
      return false;
    }

    // Check if at least one permission is enabled
    const hasPermission = Object.values(permissions).some(p => p === true);
    if (!hasPermission) {
      setError('At least one permission must be enabled');
      return false;
    }

    // Validate commission rate if provided
    if (commissionRate !== '') {
      const numValue = parseFloat(commissionRate);
      if (isNaN(numValue) || numValue < 0 || numValue > 100) {
        setError('Commission rate must be between 0 and 100');
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      const payload = {
        agent: selectedAgent.id,
        property: property.id,
        ...permissions,
      };

      // Add commission rate if provided
      if (commissionRate !== '') {
        payload.commission_rate = parseFloat(commissionRate);
      }

      const res = await fetch(`${API_BASE_URL}/api/agents/assignments/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(getFriendlyAssignmentError(errorData));
      }

      // Success
      onSuccess();
    } catch (err) {
      console.error('Error assigning agent:', err);
      setError(err.message || 'Failed to assign agent');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Assign Agent</h2>
            <p className="mt-1 text-sm text-gray-500">
              Assign an agent to manage {property.name}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            </div>
          )}

          {/* Agent Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Agent
            </label>
            
            {/* Search Input */}
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search agents by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Agent List */}
            <div className="border border-gray-300 rounded-lg max-h-48 overflow-y-auto">
              {loading ? (
                <div className="p-4 text-center text-gray-500">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
                  <p className="mt-2 text-sm">Loading agents...</p>
                </div>
              ) : agents.length === 0 ? (
                <div className="p-4 text-center text-gray-500">
                  <User className="h-8 w-8 mx-auto text-gray-400" />
                  <p className="mt-2 text-sm">No agents found</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {agents.map((agent) => (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => setSelectedAgent(agent)}
                      className={`w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors flex items-center justify-between ${
                        selectedAgent?.id === agent.id ? 'bg-blue-50 border-l-4 border-blue-600' : ''
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          <div className="h-10 w-10 rounded-full bg-gray-200 flex items-center justify-center">
                            <User className="h-6 w-6 text-gray-600" />
                          </div>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {agent.name}
                          </p>
                          <p className="text-xs text-gray-500">{agent.email}</p>
                          {agent.phone && (
                            <p className="text-xs text-gray-500">{agent.phone}</p>
                          )}
                        </div>
                      </div>
                      {selectedAgent?.id === agent.id && (
                        <CheckCircle className="h-5 w-5 text-blue-600" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Permissions Configuration */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Permissions
            </label>
            <div className="space-y-3 bg-gray-50 rounded-lg p-4">
              <label className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={permissions.can_manage_tours}
                  onChange={() => handlePermissionChange('can_manage_tours')}
                  className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Manage Tours</p>
                  <p className="text-xs text-gray-500">
                    Accept, schedule, and conduct property tours
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={permissions.can_review_applications}
                  onChange={() => handlePermissionChange('can_review_applications')}
                  className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Review Applications</p>
                  <p className="text-xs text-gray-500">
                    Review student applications and submit recommendations
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={permissions.can_approve_applications}
                  onChange={() => handlePermissionChange('can_approve_applications')}
                  className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Approve Applications (Full Delegation)</p>
                  <p className="text-xs text-gray-500">
                    Approve applications with 24-hour override period
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={permissions.can_coordinate_maintenance}
                  onChange={() => handlePermissionChange('can_coordinate_maintenance')}
                  className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Coordinate Maintenance</p>
                  <p className="text-xs text-gray-500">
                    Manage maintenance requests and coordinate repairs
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={permissions.can_conduct_inspections}
                  onChange={() => handlePermissionChange('can_conduct_inspections')}
                  className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Conduct Inspections</p>
                  <p className="text-xs text-gray-500">
                    Schedule and conduct property inspections
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Commission Rate */}
          <div>
            <label htmlFor="commission-rate" className="block text-sm font-medium text-gray-700 mb-2">
              Commission Rate (Optional)
            </label>
            <div className="relative">
              <input
                id="commission-rate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="Enter commission rate (0-100)"
                value={commissionRate}
                onChange={handleCommissionRateChange}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                  commissionError ? 'border-red-300' : 'border-gray-300'
                }`}
              />
              <span className="absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-500">
                %
              </span>
            </div>
            {commissionError && (
              <p className="mt-1 text-xs text-red-600">{commissionError}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              Percentage of rent or booking fee paid to the agent
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedAgent || commissionError}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {submitting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  <span>Assigning...</span>
                </>
              ) : (
                <span>Assign Agent</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
