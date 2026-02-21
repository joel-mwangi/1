'use client';
import { useState } from 'react';
import TourRequestModal from './TourRequestModal';

export default function TourRequestButton({ listing, session }) {
  const [showModal, setShowModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const handleSuccess = () => {
    setSuccessMessage('Tour request submitted successfully! You will receive a confirmation soon.');
    setTimeout(() => setSuccessMessage(''), 5000);
  };

  return (
    <>
      {successMessage && (
        <div className="mb-4 p-3 bg-green-50 text-green-700 rounded-lg border border-green-200">
          {successMessage}
        </div>
      )}

      <button
        onClick={() => setShowModal(true)}
        className="w-full px-6 py-3 bg-white text-blue-600 border-2 border-blue-600 rounded-lg hover:bg-blue-50 transition-colors flex items-center justify-center gap-2"
      >
        <svg
          className="w-5 h-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        Request Tour
      </button>

      {showModal && (
        <TourRequestModal
          listing={listing}
          session={session}
          onClose={() => setShowModal(false)}
          onSuccess={handleSuccess}
        />
      )}
    </>
  );
}
