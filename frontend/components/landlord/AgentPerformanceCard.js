"use client";
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { 
  X, 
  TrendingUp, 
  Calendar, 
  FileText, 
  Wrench, 
  ClipboardCheck,
  DollarSign,
  AlertCircle,
  Loader
} from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export default function AgentPerformanceCard({ assignment, onClose }) {
  const { data: session } = useSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    tours: { total: 0, completed: 0, pending: 0 },
    applications: { total: 0, approved: 0, rejected: 0 },
    maintenance: { total: 0, resolved: 0, pending: 0 },
    inspections: { total: 0, completed: 0, scheduled: 0 },
    commissions: {
      total_commissions: 0,
      pending_commissions: 0,
      paid_commissions: 0,
      commission_count: 0,
      average_commission: 0
    }
  });

  useEffect(() => {
    if (session?.accessToken && assignment) {
      fetchAgentStats();
    }
  }, [session, assignment]);

  const fetchAgentStats = async () => {
    try {
      setLoading(true);
      setError('');

      // Fetch tours statistics
      const toursRes = await fetch(
        `${API_BASE_URL}/api/tours/?property=${assignment.property.id}`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // Fetch applications/recommendations statistics
      const applicationsRes = await fetch(
        `${API_BASE_URL}/api/agents/recommendations/?property=${assignment.property.id}`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // Fetch maintenance statistics
      const maintenanceRes = await fetch(
        `${API_BASE_URL}/api/maintenance/?property=${assignment.property.id}`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // Fetch inspections statistics
      const inspectionsRes = await fetch(
        `${API_BASE_URL}/api/inspections/?property=${assignment.property.id}`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // Fetch commission summary
      const commissionsRes = await fetch(
        `${API_BASE_URL}/api/agents/commissions/summary/?property=${assignment.property.id}`,
        {
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // Process responses
      const toursData = toursRes.ok ? await toursRes.json() : [];
      const applicationsData = applicationsRes.ok ? await applicationsRes.json() : [];
      const maintenanceData = maintenanceRes.ok ? await maintenanceRes.json() : [];
      const inspectionsData = inspectionsRes.ok ? await inspectionsRes.json() : [];
      const commissionsData = commissionsRes.ok ? await commissionsRes.json() : {
        total_commissions: 0,
        pending_commissions: 0,
        paid_commissions: 0,
        commission_count: 0,
        average_commission: 0
      };

      // Calculate statistics
      const tourStats = {
        total: Array.isArray(toursData) ? toursData.length : 0,
        completed: Array.isArray(toursData) ? toursData.filter(t => t.status === 'completed').length : 0,
        pending: Array.isArray(toursData) ? toursData.filter(t => t.status === 'pending').length : 0
      };

      const applicationStats = {
        total: Array.isArray(applicationsData) ? applicationsData.length : 0,
        approved: Array.isArray(applicationsData) ? applicationsData.filter(a => a.recommendation === 'approve').length : 0,
        rejected: Array.isArray(applicationsData) ? applicationsData.filter(a => a.recommendation === 'reject').length : 0
      };

      const maintenanceStats = {
        total: Array.isArray(maintenanceData) ? maintenanceData.length : 0,
        resolved: Array.isArray(maintenanceData) ? maintenanceData.filter(m => m.status === 'resolved').length : 0,
        pending: Array.isArray(maintenanceData) ? maintenanceData.filter(m => m.status === 'pending').length : 0
      };

      const inspectionStats = {
        total: Array.isArray(inspectionsData) ? inspectionsData.length : 0,
        completed: Array.isArray(inspectionsData) ? inspectionsData.filter(i => i.status === 'completed').length : 0,
        scheduled: Array.isArray(inspectionsData) ? inspectionsData.filter(i => i.status === 'scheduled').length : 0
      };

      setStats({
        tours: tourStats,
        applications: applicationStats,
        maintenance: maintenanceStats,
        inspections: inspectionStats,
        commissions: commissionsData
      });
    } catch (err) {
      console.error('Error fetching agent stats:', err);
      setError('Failed to load agent performance data');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount || 0);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Agent Performance</h2>
            <p className="mt-1 text-sm text-gray-500">
              {assignment.agent.name || assignment.agent.email} - {assignment.property.name}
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
        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader className="h-8 w-8 text-blue-600 animate-spin" />
              <span className="ml-3 text-gray-600">Loading performance data...</span>
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Commission Summary */}
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-6 border border-green-200">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="p-2 bg-green-100 rounded-lg">
                    <DollarSign className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">Commission Earnings</h3>
                    <p className="text-sm text-gray-600">Total earnings from this property</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white rounded-lg p-4 shadow-sm">
                    <p className="text-sm text-gray-600 mb-1">Total Earned</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {formatCurrency(stats.commissions.total_commissions)}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {stats.commissions.commission_count} bookings
                    </p>
                  </div>
                  
                  <div className="bg-white rounded-lg p-4 shadow-sm">
                    <p className="text-sm text-gray-600 mb-1">Pending</p>
                    <p className="text-2xl font-bold text-yellow-600">
                      {formatCurrency(stats.commissions.pending_commissions)}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Awaiting payment</p>
                  </div>
                  
                  <div className="bg-white rounded-lg p-4 shadow-sm">
                    <p className="text-sm text-gray-600 mb-1">Paid Out</p>
                    <p className="text-2xl font-bold text-green-600">
                      {formatCurrency(stats.commissions.paid_commissions)}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Completed payments</p>
                  </div>
                </div>

                {stats.commissions.average_commission > 0 && (
                  <div className="mt-4 pt-4 border-t border-green-200">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Average Commission per Booking</span>
                      <span className="font-semibold text-gray-900">
                        {formatCurrency(stats.commissions.average_commission)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Activity Statistics */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Tours */}
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                  <div className="flex items-center space-x-3 mb-4">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <Calendar className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-900">Tours</h4>
                      <p className="text-xs text-gray-500">Property tours conducted</p>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total Tours</span>
                      <span className="font-semibold text-gray-900">{stats.tours.total}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Completed</span>
                      <span className="font-semibold text-green-600">{stats.tours.completed}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Pending</span>
                      <span className="font-semibold text-yellow-600">{stats.tours.pending}</span>
                    </div>
                  </div>

                  {stats.tours.total > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <div className="flex items-center space-x-2">
                        <TrendingUp className="h-4 w-4 text-green-600" />
                        <span className="text-xs text-gray-600">
                          {Math.round((stats.tours.completed / stats.tours.total) * 100)}% completion rate
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Applications */}
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                  <div className="flex items-center space-x-3 mb-4">
                    <div className="p-2 bg-purple-100 rounded-lg">
                      <FileText className="h-5 w-5 text-purple-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-900">Applications</h4>
                      <p className="text-xs text-gray-500">Applications reviewed</p>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total Reviewed</span>
                      <span className="font-semibold text-gray-900">{stats.applications.total}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Approved</span>
                      <span className="font-semibold text-green-600">{stats.applications.approved}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Rejected</span>
                      <span className="font-semibold text-red-600">{stats.applications.rejected}</span>
                    </div>
                  </div>

                  {stats.applications.total > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <div className="flex items-center space-x-2">
                        <TrendingUp className="h-4 w-4 text-green-600" />
                        <span className="text-xs text-gray-600">
                          {Math.round((stats.applications.approved / stats.applications.total) * 100)}% approval rate
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Maintenance */}
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                  <div className="flex items-center space-x-3 mb-4">
                    <div className="p-2 bg-orange-100 rounded-lg">
                      <Wrench className="h-5 w-5 text-orange-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-900">Maintenance</h4>
                      <p className="text-xs text-gray-500">Tickets coordinated</p>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total Tickets</span>
                      <span className="font-semibold text-gray-900">{stats.maintenance.total}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Resolved</span>
                      <span className="font-semibold text-green-600">{stats.maintenance.resolved}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Pending</span>
                      <span className="font-semibold text-yellow-600">{stats.maintenance.pending}</span>
                    </div>
                  </div>

                  {stats.maintenance.total > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <div className="flex items-center space-x-2">
                        <TrendingUp className="h-4 w-4 text-green-600" />
                        <span className="text-xs text-gray-600">
                          {Math.round((stats.maintenance.resolved / stats.maintenance.total) * 100)}% resolution rate
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Inspections */}
                <div className="bg-white rounded-lg border border-gray-200 p-5">
                  <div className="flex items-center space-x-3 mb-4">
                    <div className="p-2 bg-indigo-100 rounded-lg">
                      <ClipboardCheck className="h-5 w-5 text-indigo-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-900">Inspections</h4>
                      <p className="text-xs text-gray-500">Property inspections</p>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total Inspections</span>
                      <span className="font-semibold text-gray-900">{stats.inspections.total}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Completed</span>
                      <span className="font-semibold text-green-600">{stats.inspections.completed}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Scheduled</span>
                      <span className="font-semibold text-blue-600">{stats.inspections.scheduled}</span>
                    </div>
                  </div>

                  {stats.inspections.total > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <div className="flex items-center space-x-2">
                        <TrendingUp className="h-4 w-4 text-green-600" />
                        <span className="text-xs text-gray-600">
                          {Math.round((stats.inspections.completed / stats.inspections.total) * 100)}% completion rate
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Agent Details */}
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <h4 className="font-semibold text-gray-900 mb-3">Assignment Details</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-gray-600">Commission Rate:</span>
                    <span className="ml-2 font-semibold text-gray-900">
                      {assignment.commission_rate ? `${assignment.commission_rate}%` : 'Not set'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-600">Assigned Since:</span>
                    <span className="ml-2 font-semibold text-gray-900">
                      {new Date(assignment.assigned_at).toLocaleDateString()}
                    </span>
                  </div>
                  {assignment.accepted_at && (
                    <div>
                      <span className="text-gray-600">Accepted On:</span>
                      <span className="ml-2 font-semibold text-gray-900">
                        {new Date(assignment.accepted_at).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
