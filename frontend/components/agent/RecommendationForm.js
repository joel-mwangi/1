'use client';
import { useState } from 'react';

export default function RecommendationForm({ application, session, onSubmit, onCancel }) {
  const [formData, setFormData] = useState({
    rating: 3,
    recommendation: 'approve',
    notes: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRatingChange = (rating) => {
    setFormData(prev => ({ ...prev, rating }));
  };

  const handleRecommendationChange = (recommendation) => {
    setFormData(prev => ({ ...prev, recommendation }));
  };

  const handleNotesChange = (e) => {
    setFormData(prev => ({ ...prev, notes: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validate form
    if (!formData.notes.trim()) {
      setError('Please provide detailed notes for your recommendation');
      return;
    }

    if (formData.notes.trim().length < 20) {
      setError('Please provide more detailed notes (at least 20 characters)');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/agents/recommendations/`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            booking: application.id,
            rating: formData.rating,
            recommendation: formData.recommendation,
            notes: formData.notes
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || errorData.message || 'Failed to submit recommendation');
      }

      // Success - call onSubmit callback
      if (onSubmit) {
        await onSubmit();
      }
    } catch (error) {
      console.error('Error submitting recommendation:', error);
      setError(error.message || 'Failed to submit recommendation. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const ratingLabels = {
    1: 'Poor',
    2: 'Fair',
    3: 'Good',
    4: 'Very Good',
    5: 'Excellent'
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Submit Your Recommendation</h3>
        <p className="text-sm text-gray-600 mb-4">
          Provide your assessment of this application to help the landlord make an informed decision.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">
          <div className="flex items-start">
            <svg className="w-5 h-5 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <span className="text-sm">{error}</span>
          </div>
        </div>
      )}

      {/* Rating Section */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-3">
          Rating <span className="text-red-500">*</span>
        </label>
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((rating) => (
            <button
              key={rating}
              type="button"
              onClick={() => handleRatingChange(rating)}
              className={`flex-1 px-4 py-3 rounded-lg border-2 transition-all ${
                formData.rating === rating
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
              }`}
            >
              <div className="text-2xl font-bold">{rating}</div>
              <div className="text-xs mt-1">{ratingLabels[rating]}</div>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Rate the applicant from 1 (Poor) to 5 (Excellent) based on their documents and verification status
        </p>
      </div>

      {/* Recommendation Section */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-3">
          Recommendation <span className="text-red-500">*</span>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => handleRecommendationChange('approve')}
            className={`px-6 py-4 rounded-lg border-2 transition-all ${
              formData.recommendation === 'approve'
                ? 'border-green-500 bg-green-50 text-green-700'
                : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
              <span className="font-semibold">Approve</span>
            </div>
            <p className="text-xs mt-2">Recommend this applicant</p>
          </button>

          <button
            type="button"
            onClick={() => handleRecommendationChange('reject')}
            className={`px-6 py-4 rounded-lg border-2 transition-all ${
              formData.recommendation === 'reject'
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <span className="font-semibold">Reject</span>
            </div>
            <p className="text-xs mt-2">Do not recommend</p>
          </button>
        </div>
      </div>

      {/* Notes Section */}
      <div>
        <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-2">
          Detailed Notes <span className="text-red-500">*</span>
        </label>
        <textarea
          id="notes"
          rows={6}
          value={formData.notes}
          onChange={handleNotesChange}
          placeholder="Provide detailed notes about your recommendation. Include observations about the applicant's documents, verification status, and any other relevant factors..."
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
          required
        />
        <div className="flex justify-between items-center mt-2">
          <p className="text-xs text-gray-500">
            Minimum 20 characters required
          </p>
          <p className={`text-xs ${formData.notes.length >= 20 ? 'text-green-600' : 'text-gray-500'}`}>
            {formData.notes.length} characters
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 pt-4 border-t border-gray-200">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading || !formData.notes.trim() || formData.notes.trim().length < 20}
          className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
        >
          {loading ? (
            <span className="flex items-center justify-center">
              <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Submitting...
            </span>
          ) : (
            'Submit Recommendation'
          )}
        </button>
      </div>

      {/* Info Box */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start">
          <svg className="w-5 h-5 text-blue-600 mr-2 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          <div className="text-sm text-blue-800">
            <p className="font-medium mb-1">About Recommendations</p>
            <p className="text-xs">
              Your recommendation will be sent to the landlord. If you have full delegation permissions, 
              an approval will be automatically processed with a 24-hour override period for the landlord to review.
            </p>
          </div>
        </div>
      </div>
    </form>
  );
}
