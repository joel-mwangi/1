'use client';

import { toast } from 'react-toastify';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import RoleProtectedLayout from '@/components/auth/RoleProtectedLayout';
import { studentSidebarItems } from '../page';
import { User, Mail, Phone, MapPin, Calendar, GraduationCap, Save, Edit, Camera, Upload, FileText, CheckCircle, XCircle, Clock } from 'lucide-react';


export default function StudentProfilePage() {
  const { data: session } = useSession();
  const [profile, setProfile] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    dateOfBirth: '',
    university: '',
    studentId: '',
    major: '',
    graduationYear: '',
    bio: '',
    avatar: null,
  });

  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Verification documents state
  const [verifications, setVerifications] = useState([]);
  const [uploadingDocs, setUploadingDocs] = useState(false);

  useEffect(() => {
    if (session) {
      fetchProfile();
      fetchVerifications();
    }
  }, [session]);

  const fetchProfile = async () => {
    try {
      // Fetch profile
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/profiles/me/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (!response.ok) {
        setError("We're having trouble loading your profile. Please refresh the page.");
        return;
      }
      const data = await response.json();
      
      // Map profile data to form fields
      setProfile({
        firstName: data.first_name || session.user?.firstName || '',
        lastName: data.last_name || session.user?.lastName || '',
        email: data.email || session.user?.email || '',
        phone: data.phone || '',
        address: data.address || '',
        dateOfBirth: data.date_of_birth || '',
        university: data.university || '',
        studentId: data.student_id || '',
        major: data.major || '',
        graduationYear: data.graduation_year || '',
        bio: data.bio || '',
        avatar: data.avatar || null,
      });
      
      // Set avatar preview with cache-busting timestamp
      if (data.avatar) {
        // Check if avatar is already a full URL or just a path
        const avatarUrl = data.avatar.startsWith('http') 
          ? `${data.avatar}?t=${Date.now()}`
          : `${process.env.NEXT_PUBLIC_API_URL}${data.avatar}?t=${Date.now()}`;
        setAvatarPreview(avatarUrl);
      } else {
        setAvatarPreview(null);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      
      // Provide user-friendly error messages
      let errorMessage = 'We\'re having trouble loading your profile. Please refresh the page.';
      
      if (!navigator.onLine) {
        errorMessage = 'You appear to be offline. Please check your internet connection.';
      } else if (error.message && error.message.includes('401')) {
        errorMessage = 'Your session has expired. Please log in again.';
        setTimeout(() => window.location.href = '/login', 3000);
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const fetchVerifications = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/verification/student_verifications/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      if (response.ok) {
        const data = await response.json();
        setVerifications(data);
      }
    } catch (error) {
      console.error('Error fetching verifications:', error);
    }
  };

  const uploadDocuments = async (files) => {
    setUploadingDocs(true);
    setError('');
    setSuccess('');

    try {
      const formData = new FormData();
      Object.entries(files).forEach(([key, file]) => {
        if (file) formData.append(key, file);
      });

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/verification/upload_student_documents/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        setError(errorData.error || 'Failed to upload documents');
        return;
      }

      const data = await response.json();
      setSuccess(`Successfully uploaded ${data.documents.length} document(s) for verification`);
      await fetchVerifications(); // Refresh the list
      setTimeout(() => setSuccess(''), 5000);
    } catch (error) {
      console.error('Error uploading documents:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      setTimeout(() => setError(''), 5000);
    } finally {
      setUploadingDocs(false);
    }
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const formData = new FormData();
      formData.append('phone', profile.phone || '');
      formData.append('address', profile.address || '');
      formData.append('date_of_birth', profile.dateOfBirth || '');
      formData.append('major', profile.major || '');
      formData.append('graduation_year', profile.graduationYear || '');
      formData.append('bio', profile.bio || '');
      
      // Add university and student_id for manual entry
      formData.append('university', profile.university || '');
      formData.append('student_id', profile.studentId || '');
      
      if (avatarFile) {
        formData.append('avatar', avatarFile);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/profiles/me/`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        setError(errorData.message || errorData.error || 'Failed to save profile');
        return;
      }
      
      const data = await response.json();

      setSuccess('Profile saved successfully!');
      
      setEditing(false);
      setAvatarFile(null);
      
      // Update avatar preview with new URL (add timestamp to bypass cache)
      if (data.avatar) {
        // Check if avatar is already a full URL or just a path
        const avatarUrl = data.avatar.startsWith('http') 
          ? `${data.avatar}?t=${Date.now()}`
          : `${process.env.NEXT_PUBLIC_API_URL}${data.avatar}?t=${Date.now()}`;
        setAvatarPreview(avatarUrl);
        setProfile(prev => ({ ...prev, avatar: data.avatar }));
      }
      
      // Refetch profile to ensure everything is in sync
      await fetchProfile();
      
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error saving profile:', error);
      
      // Provide user-friendly error messages
      let errorMessage = 'We encountered an issue while saving your profile. Please try again.';
      
      if (error.message) {
        // Use the error message from the server if available
        errorMessage = error.message;
      } else if (!navigator.onLine) {
        errorMessage = 'It looks like you\'re offline. Please check your internet connection and try again.';
      } else if (error.name === 'TypeError') {
        errorMessage = 'We\'re having trouble connecting to our servers. Please check your connection and try again in a moment.';
      }
      
      setError(errorMessage);
      
      // Auto-clear error after 10 seconds
      setTimeout(() => setError(''), 10000);
    } finally {
      setSaving(false);
    }
  };

  const handleInputChange = (field, value) => {
    setProfile(prev => ({
      ...prev,
      [field]: value
    }));
  };

  if (!session || loading) return <div className="text-center p-4">Loading...</div>;

  return (
    <RoleProtectedLayout allowedRoles={['student']}>
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="p-6">
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">My Profile</h1>
              <p className="text-gray-600 mt-1">Manage your personal information</p>
            </div>
            <button
              onClick={() => setEditing(!editing)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200"
            >
              <Edit className="w-4 h-4" />
              {editing ? 'Cancel' : 'Edit Profile'}
            </button>
          </div>

          {error && (
            <div className="p-4 bg-red-50 text-red-800 rounded-lg border border-red-200 mb-6 flex items-start gap-3 animate-fadeIn">
              <svg className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="flex-1">
                <p className="font-medium">{error}</p>
                <p className="text-sm text-red-600 mt-1">If this problem persists, please contact our support team.</p>
              </div>
              <button 
                onClick={() => setError('')} 
                className="text-red-600 hover:text-red-800 transition-colors"
                aria-label="Close error message"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {success && (
            <div className="p-4 bg-green-50 text-green-800 rounded-lg border border-green-200 mb-6 flex items-start gap-3 animate-fadeIn">
              <svg className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="flex-1">
                <p className="font-medium">{success}</p>
              </div>
              <button 
                onClick={() => setSuccess('')} 
                className="text-green-600 hover:text-green-800 transition-colors"
                aria-label="Close success message"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 mb-6">
            {/* Profile Form */}
            <div>
              <form onSubmit={handleSaveProfile} className="space-y-6">
                {/* Profile Picture */}
                <div className="bg-white p-6 rounded-lg shadow">
                  <h2 className="text-lg font-semibold mb-4">Profile Picture</h2>
                  <div className="flex items-center gap-6">
                    <div className="relative">
                      <div className="w-32 h-32 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center border-4 border-gray-300">
                        {avatarPreview ? (
                          <img 
                            src={avatarPreview} 
                            alt="Profile" 
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              console.error('Image failed to load:', avatarPreview);
                              e.target.style.display = 'none';
                            }}
                          />
                        ) : (
                          <User className="w-16 h-16 text-gray-400" />
                        )}
                      </div>
                      {editing && (
                        <label className="absolute bottom-0 right-0 bg-blue-600 text-white p-2 rounded-full cursor-pointer hover:bg-blue-700 transition-all duration-200 shadow-lg">
                          <Camera className="w-5 h-5" />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">
                        {profile.firstName} {profile.lastName}
                      </h3>
                      <p className="text-sm text-gray-600 mb-3">{profile.email}</p>
                      {editing && (
                        <label className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 cursor-pointer transition-all duration-200">
                          <Upload className="w-4 h-4" />
                          Upload Photo
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

            {/* Personal Information */}
            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-lg font-semibold mb-4">Personal Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">First Name</label>
                  <input
                    type="text"
                    value={profile.firstName}
                    onChange={(e) => handleInputChange('firstName', e.target.value)}
                    disabled={!editing}
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Last Name</label>
                  <input
                    type="text"
                    value={profile.lastName}
                    onChange={(e) => handleInputChange('lastName', e.target.value)}
                    disabled={!editing}
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Email</label>
                  <input
                    type="email"
                    value={profile.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    disabled={!editing}
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Phone</label>
                  <input
                    type="tel"
                    value={profile.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                    disabled={!editing}
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={profile.dateOfBirth}
                    onChange={(e) => handleInputChange('dateOfBirth', e.target.value)}
                    disabled={!editing}
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Address</label>
                  <input
                    type="text"
                    value={profile.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    disabled={!editing}
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
              </div>
            </div>

            {/* Academic Information */}
            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-lg font-semibold mb-4">Academic Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    University
                    <span className="text-xs text-gray-500 ml-2">(Can be manually entered)</span>
                  </label>
                  <input
                    type="text"
                    value={profile.university}
                    onChange={(e) => handleInputChange('university', e.target.value)}
                    disabled={!editing}
                    placeholder="e.g., University of Nairobi"
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Student ID
                    <span className="text-xs text-gray-500 ml-2">(Can be manually entered)</span>
                  </label>
                  <input
                    type="text"
                    value={profile.studentId}
                    onChange={(e) => handleInputChange('studentId', e.target.value)}
                    disabled={!editing}
                    placeholder="e.g., SCT211-0001/2021"
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Major</label>
                  <input
                    type="text"
                    value={profile.major}
                    onChange={(e) => handleInputChange('major', e.target.value)}
                    disabled={!editing}
                    placeholder="e.g., Computer Science"
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Graduation Year</label>
                  <input
                    type="number"
                    value={profile.graduationYear}
                    onChange={(e) => handleInputChange('graduationYear', e.target.value)}
                    disabled={!editing}
                    placeholder="e.g., 2027"
                    className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  />
                </div>
              </div>
            </div>

            {/* Verification Documents */}
            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-lg font-semibold mb-4">Verification Documents</h2>
              <p className="text-sm text-gray-600 mb-4">
                Upload your student documents for verification. Admins will review these to confirm your student status.
              </p>

              {/* Upload Section */}
              <div className="mb-6">
                <h3 className="text-md font-medium mb-3">Upload Documents</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-blue-400 transition-colors">
                    <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <label className="block text-sm font-medium text-gray-700 mb-1">Student ID</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const files = { student_id: e.target.files[0] };
                        if (files.student_id) uploadDocuments(files);
                      }}
                      className="hidden"
                      id="student-id-upload"
                    />
                    <label
                      htmlFor="student-id-upload"
                      className="text-blue-600 hover:text-blue-800 cursor-pointer text-sm"
                    >
                      Choose file
                    </label>
                  </div>

                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-blue-400 transition-colors">
                    <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <label className="block text-sm font-medium text-gray-700 mb-1">Enrollment Letter</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const files = { enrollment_letter: e.target.files[0] };
                        if (files.enrollment_letter) uploadDocuments(files);
                      }}
                      className="hidden"
                      id="enrollment-upload"
                    />
                    <label
                      htmlFor="enrollment-upload"
                      className="text-blue-600 hover:text-blue-800 cursor-pointer text-sm"
                    >
                      Choose file
                    </label>
                  </div>

                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-blue-400 transition-colors">
                    <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <label className="block text-sm font-medium text-gray-700 mb-1">Profile Photo</label>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      onChange={(e) => {
                        const files = { profile_photo: e.target.files[0] };
                        if (files.profile_photo) uploadDocuments(files);
                      }}
                      className="hidden"
                      id="profile-photo-upload"
                    />
                    <label
                      htmlFor="profile-photo-upload"
                      className="text-blue-600 hover:text-blue-800 cursor-pointer text-sm"
                    >
                      Choose file
                    </label>
                  </div>
                </div>

                {uploadingDocs && (
                  <div className="mt-4 text-center">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
                    <p className="text-sm text-gray-600 mt-2">Uploading documents...</p>
                  </div>
                )}
              </div>

              {/* Verification Status */}
              <div>
                <h3 className="text-md font-medium mb-3">Verification Status</h3>
                {verifications.length === 0 ? (
                  <p className="text-sm text-gray-500">No documents uploaded yet</p>
                ) : (
                  <div className="space-y-3">
                    {verifications.map((verification) => (
                      <div key={verification.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center space-x-3">
                          {verification.status === 'approved' && <CheckCircle className="w-5 h-5 text-green-600" />}
                          {verification.status === 'rejected' && <XCircle className="w-5 h-5 text-red-600" />}
                          {verification.status === 'pending' && <Clock className="w-5 h-5 text-yellow-600" />}
                          <div>
                            <p className="text-sm font-medium">{verification.type}</p>
                            <p className="text-xs text-gray-500">
                              Submitted: {new Date(verification.submitted_at).toLocaleDateString()}
                            </p>
                            {verification.rejection_reason && (
                              <p className="text-xs text-red-600 mt-1">{verification.rejection_reason}</p>
                            )}
                          </div>
                        </div>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          verification.status === 'approved' ? 'bg-green-100 text-green-800' :
                          verification.status === 'rejected' ? 'bg-red-100 text-red-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {verification.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Bio */}
            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-lg font-semibold mb-4">About Me</h2>
              <div>
                <label className="block text-sm font-medium mb-1">Bio</label>
                <textarea
                  value={profile.bio}
                  onChange={(e) => handleInputChange('bio', e.target.value)}
                  disabled={!editing}
                  rows={4}
                  className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  placeholder="Tell us about yourself..."
                />
              </div>
            </div>

                {/* Save Button */}
                {editing && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      </DashboardLayout>
    </RoleProtectedLayout>
  );
}

