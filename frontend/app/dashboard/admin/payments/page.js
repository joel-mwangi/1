'use client';

import { toast } from 'react-toastify';
import { getApiErrorMessage, getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { adminSidebarItems } from '../page';

export default function PaymentsPage() {
  const { data: session } = useSession();
  const [payments, setPayments] = useState([]);
  const [landlords, setLandlords] = useState([]);
  const [properties, setProperties] = useState([]);

  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // all, pending, completed, failed
  const [dateRange, setDateRange] = useState('month'); // month, quarter, year
  const [landlordFilter, setLandlordFilter] = useState('all');
  const [propertyFilter, setPropertyFilter] = useState('all');

  useEffect(() => {
    if (session) {
      fetchPayments();
    }
  }, [session, filter, dateRange, landlordFilter, propertyFilter]);

  useEffect(() => {
    if (session) {
      fetchLandlords();
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      fetchProperties();
    }
  }, [session, landlordFilter]);

  const fetchLandlords = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/users/?role=landlord`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      const data = await response.json();
      setLandlords(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching landlords:', error);
      toast.error(getFriendlyErrorMessage(error, 'Could not load landlords.'));
    }
  };

  const fetchProperties = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/landlord/properties/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      const data = await response.json();
      const allProperties = Array.isArray(data) ? data : (Array.isArray(data.results) ? data.results : []);
      const filteredProperties = landlordFilter === 'all'
        ? allProperties
        : allProperties.filter((property) => String(property.landlord) === String(landlordFilter));
      setProperties(filteredProperties);
    } catch (error) {
      console.error('Error fetching properties:', error);
      toast.error(getFriendlyErrorMessage(error, 'Could not load properties.'));
    }
  };

  const fetchPayments = async () => {
    try {
      const params = new URLSearchParams({
        status: filter,
        range: dateRange,
      });
      if (landlordFilter !== 'all') {
        params.set('landlord_id', landlordFilter);
      }
      if (propertyFilter !== 'all') {
        params.set('property_id', propertyFilter);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/payments/?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, ''));
      const data = await response.json();
      setPayments(data);
    } catch (error) {
      console.error('Error fetching payments:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handlePaymentAction = async (paymentId, action) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/payments/${paymentId}/${action}/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) throw new Error(`Failed to ${action} payment`);
      fetchPayments();
    } catch (error) {
      console.error(`Error ${action}ing payment:`, error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

    if (!session ) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gray-50 bg-opacity-70 z-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600 text-lg">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout sidebarItems={adminSidebarItems}>
      <div className="p-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-semibold">Payments Management</h1>
          <div className="space-x-2">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="p-2 border rounded"
            >
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
              <option value="year">This Year</option>
            </select>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="p-2 border rounded"
            >
              <option value="all">All Payments</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
            </select>
            <select
              value={landlordFilter}
              onChange={(e) => {
                setLandlordFilter(e.target.value);
                setPropertyFilter('all');
              }}
              className="p-2 border rounded"
            >
              <option value="all">All Landlords</option>
              {landlords.map((landlord) => (
                <option key={landlord.id} value={landlord.id}>
                  {landlord.name || landlord.email}
                </option>
              ))}
            </select>
            <select
              value={propertyFilter}
              onChange={(e) => setPropertyFilter(e.target.value)}
              className="p-2 border rounded"
            >
              <option value="all">All Properties</option>
              {properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200 mb-4">
            {error}
          </div>
        )}

        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-lg font-medium">Payment Transactions</h2>
          </div>
          <div className="divide-y divide-gray-200">
            {payments.length === 0 ? (
              <div className="p-6 text-center text-gray-500">
                No payments found
              </div>
            ) : (
              payments.map((payment) => (
                <div key={payment.id} className="p-6 hover:bg-gray-50">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <span className="font-medium">{payment.listing?.title || 'N/A'}</span>
                        <span className={`px-2 py-1 text-xs rounded-full
                          ${payment.status === 'completed' ? 'bg-green-100 text-green-800' :
                          payment.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'}`}
                        >
                          {payment.status}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mb-1">
                        Student: {payment.student?.name || 'N/A'}
                      </p>
                      <p className="text-sm text-gray-500 mb-1">
                        Landlord: {payment.listing?.landlord?.name || 'N/A'}
                      </p>
                      <p className="text-sm text-gray-500 mb-1">
                        Date: {new Date(payment.created_at).toLocaleDateString()}
                      </p>
                      <p className="text-sm text-gray-500">
                        Type: {payment.payment_type || 'Payment'}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-medium mb-2">KSh {payment.amount.toLocaleString()}</div>
                      {payment.status === 'pending' && (
                        <div className="space-x-2">
                          <button
                            onClick={() => handlePaymentAction(payment.id, 'approve')}
                            className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handlePaymentAction(payment.id, 'reject')}
                            className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

