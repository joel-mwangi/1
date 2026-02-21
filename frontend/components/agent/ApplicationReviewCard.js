'use client';
import { useState } from 'react';
import RecommendationForm from './RecommendationForm';

export default function ApplicationReviewCard({ application, onUpdate, session }) {
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [loading, setLoading] = useState(false);

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (e) {
      return dateString;
    }
  };

  const getVerificationBadge = (student) => {
    // Check verification status from student data
    const isVerified = student?.is_verified || student?.verification_status === 'verified';
    
    if (isVerified) {
      return (
        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
          <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
          </svg>
          Verified
        </span>
      );
    }
    
    return (
      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
        <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
        </svg>
        Unverified
      </span>
    );
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      pending: { color: 'bg-yellow-100 text-yellow-800', label: 'Pending' },
      approved: { color: 'bg-green-100 text-green-800', label: 'Approved' },
      rejected: { color: 'bg-red-100 text-red-800', label: 'Rejected' },
      active: { color: 'bg-blue-100 text-blue-800', label: 'Active' },
      completed: { color: 'bg-gray-100 text-gray-800', label: 'Completed' },
      cancelled: { color: 'bg-gray-100 text-gray-800', label: 'Cancelled' },
    };

    const config = statusConfig[status] || statusConfig.pending;
    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${config.color}`}>
        {config.label}
      </span>
    );
  };

  const handleReviewClick = () => {
    setShowReviewForm(true);
  };

  const handleReviewSubmit = async () => {
    setShowReviewForm(false);
    if (onUpdate) {
      await onUpdate();
    }
  };

  const handleReviewCancel = () => {
    setShowReviewForm(false);
  };

  // Extract student info
  const student = application.student || {};
  const listing = application.listing || {};
  const property = listing.property || listing.parent_property || {};

  return (
    <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 px-6 py-4 border-b border-gray-200">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-gray-900">
              {student.first_name} {student.last_name}
            </h3>
            <p className="text-sm text-gray-600 mt-1">{student.email}</p>
            {student.phone && (
              <p className="text-sm text-gray-600">{student.phone}</p>
            )}
          </div>
          <div className="flex flex-col items-end gap-2">
            {getVerificationBadge(student)}
            {getStatusBadge(application.status)}
          </div>
        </div>
      </div>

      {/* Application Details */}
      <div className="px-6 py-4">
        {/* Property and Unit Info */}
        <div className="mb-4 pb-4 border-b border-gray-200">
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Property Details</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-gray-500">Property</p>
              <p className="text-sm font-medium text-gray-900">{property.name || 'N/A'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Unit</p>
              <p className="text-sm font-medium text-gray-900">{listing.title || 'N/A'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Unit Number</p>
              <p className="text-sm font-medium text-gray-900">{listing.unit_number || 'N/A'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Monthly Rent</p>
              <p className="text-sm font-medium text-gray-900">
                KES {application.monthly_rent ? Number(application.monthly_rent).toLocaleString() : 'N/A'}
              </p>
            </div>
          </div>
        </div>

        {/* Booking Dates */}
        <div className="mb-4 pb-4 border-b border-gray-200">
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Booking Period</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-gray-500">Start Date</p>
              <p className="text-sm font-medium text-gray-900">{formatDate(application.start_date)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">End Date</p>
              <p className="text-sm font-medium text-gray-900">{formatDate(application.end_date)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Applied On</p>
              <p className="text-sm font-medium text-gray-900">{formatDate(application.created_at)}</p>
            </div>
          </div>
        </div>

        {/* Student Documents */}
        <div className="mb-4 pb-4 border-b border-gray-200">
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Student Documents</h4>
          {student.verification_documents && student.verification_documents.length > 0 ? (
            <div className="space-y-2">
              {student.verification_documents.map((doc, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <div className="flex items-center gap-2">
                    <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                    </svg>
                    <span className="text-sm text-gray-700">{doc.document_type || `Document ${index + 1}`}</span>
                  </div>
                  <a
                    href={doc.document_url || doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-blue-600 hover:text-blue-800 font-medium"
                  >
                    View
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 italic">No documents uploaded</p>
          )}
        </div>

        {/* Verification Status Details */}
        <div className="mb-4">
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Verification Status</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">ID Verified:</span>
              <span className={`text-sm font-medium ${student.id_verified ? 'text-green-600' : 'text-red-600'}`}>
                {student.id_verified ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Student Verified:</span>
              <span className={`text-sm font-medium ${student.is_verified ? 'text-green-600' : 'text-red-600'}`}>
                {student.is_verified ? 'Yes' : 'No'}
              </span>
            </div>
          </div>
        </div>

        {/* Application Notes */}
        {application.notes && (
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Application Notes</h4>
            <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded">{application.notes}</p>
          </div>
        )}
      </div>

      {/* Action Button */}
      {!showReviewForm && application.status === 'pending' && (
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <button
            onClick={handleReviewClick}
            disabled={loading}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Processing...' : 'Review Application'}
          </button>
        </div>
      )}

      {/* Recommendation Form */}
      {showReviewForm && (
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <RecommendationForm
            application={application}
            session={session}
            onSubmit={handleReviewSubmit}
            onCancel={handleReviewCancel}
          />
        </div>
      )}
    </div>
  );
}
