"use client";
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { X, Building, FileText, CheckCircle } from 'lucide-react';

export default function RoleApplicationModal({ isOpen, onClose }) {
  const { data: session } = useSession();
  const [selectedRole, setSelectedRole] = useState('');
  const [applicationData, setApplicationData] = useState({
    reason: '',
    experience: '',
    documents: null,
    nationalId: '',
    proofOfProperty: null
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  // Reset modal state when it opens
  useEffect(() => {
    if (isOpen) {
      setSelectedRole('');
      setApplicationData({
        reason: '',
        experience: '',
        documents: null,
        nationalId: '',
        proofOfProperty: null
      });
      setError('');
      setSuccess(false);
    }
  }, [isOpen]);



  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRole) {
      setError('Please select a role to apply for.');
      return;
    }

    // Validate landlord-specific fields
    if (selectedRole === 'landlord') {
      if (!applicationData.nationalId.trim()) {
        setError('National ID is required for landlord applications.');
        return;
      }
      if (!applicationData.proofOfProperty) {
        setError('Proof of property ownership is required for landlord applications.');
        return;
      }
    }

    setLoading(true);
    setError('');

    try {
      // Use FormData for landlord applications
      const formData = new FormData();
      formData.append('requested_role', selectedRole);
      formData.append('reason', applicationData.reason);
      formData.append('experience', applicationData.experience || '');
      formData.append('national_id', applicationData.nationalId);

      // Role-specific data
      if (selectedRole === 'landlord') {
        formData.append('proof_of_property', applicationData.proofOfProperty);
      }

      if (applicationData.documents) {
        formData.append('supporting_documents', applicationData.documents);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/users/apply_for_role/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || `Failed to submit ${selectedRole} application`);
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
        // Optionally refresh the page or update session
        window.location.reload();
      }, 2000);

    } catch (error) {
      console.error('Error submitting application:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Basic file validation
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        setError('File size must be less than 5MB');
        return;
      }
      setApplicationData(prev => ({ ...prev, documents: file }));
      setError('');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">Apply to Become Landlord</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {success ? (
            <div className="text-center py-8">
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Application Submitted!</h3>
              <p className="text-gray-600">
                Your application to become a {selectedRole} has been submitted successfully.
                An admin will review your application and get back to you soon.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Role Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Which role would you like to apply for?
                </label>
                <div className="grid grid-cols-1 gap-4">
                  <div
                    onClick={() => setSelectedRole('landlord')}
                    className={`p-4 border-2 rounded-xl cursor-pointer transition-all ${
                      selectedRole === 'landlord'
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <Building className="w-6 h-6 text-blue-600" />
                      <div>
                        <h3 className="font-semibold text-gray-900">Landlord</h3>
                        <p className="text-sm text-gray-600">List and manage rental properties</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Application Details */}
              {selectedRole && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Why do you want to become a {selectedRole}? *
                    </label>
                    <textarea
                      value={applicationData.reason}
                      onChange={(e) => setApplicationData(prev => ({ ...prev, reason: e.target.value }))}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      rows={4}
                      placeholder={`Tell us why you're interested in becoming a ${selectedRole}...`}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Relevant Experience (Optional)
                    </label>
                    <textarea
                      value={applicationData.experience}
                      onChange={(e) => setApplicationData(prev => ({ ...prev, experience: e.target.value }))}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      rows={3}
                      placeholder="Describe any relevant experience you have..."
                    />
                  </div>

                  {/* Role-specific fields */}
                  {selectedRole === 'landlord' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          National ID *
                        </label>
                        <input
                          type="text"
                          value={applicationData.nationalId}
                          onChange={(e) => setApplicationData(prev => ({ ...prev, nationalId: e.target.value }))}
                          className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          placeholder="Enter your National ID number"
                          required
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Your government-issued identification number
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Proof of Property Ownership *
                        </label>
                        <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                          <div className="text-center">
                            <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                            <div className="text-sm text-gray-600">
                              <label htmlFor="property-proof-upload" className="cursor-pointer text-blue-600 hover:text-blue-500">
                                Click to upload proof of property
                              </label>
                              {' '}or drag and drop
                            </div>
                            <p className="text-xs text-gray-500 mt-1">PDF, DOC, DOCX, JPG, PNG up to 5MB</p>
                            <input
                              id="property-proof-upload"
                              type="file"
                              className="hidden"
                              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                              onChange={(e) => {
                                const file = e.target.files[0];
                                if (file) {
                                  if (file.size > 5 * 1024 * 1024) {
                                    setError('File size must be less than 5MB');
                                    return;
                                  }
                                  setApplicationData(prev => ({ ...prev, proofOfProperty: file }));
                                  setError('');
                                }
                              }}
                            />
                          </div>
                          {applicationData.proofOfProperty && (
                            <div className="mt-2 text-sm text-gray-700">
                              Selected: {applicationData.proofOfProperty.name}
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          Upload documents proving your ownership or management rights of rental properties
                        </p>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Supporting Documents (Optional)
                    </label>
                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                      <div className="text-center">
                        <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                        <div className="text-sm text-gray-600">
                          <label htmlFor="file-upload" className="cursor-pointer text-blue-600 hover:text-blue-500">
                            Click to upload
                          </label>
                          {' '}or drag and drop
                        </div>
                        <p className="text-xs text-gray-500 mt-1">PDF, DOC, DOCX up to 5MB</p>
                        <input
                          id="file-upload"
                          type="file"
                          className="hidden"
                          accept=".pdf,.doc,.docx"
                          onChange={handleFileChange}
                        />
                      </div>
                      {applicationData.documents && (
                        <div className="mt-2 text-sm text-gray-700">
                          Selected: {applicationData.documents.name}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Error Message */}
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg">
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !selectedRole}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
