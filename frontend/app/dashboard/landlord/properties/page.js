"use client";
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { landlordSidebarItems } from '../page';
import Link from 'next/link';
import { 
  Plus, 
  MapPin, 
  Users, 
  Edit,
  Settings, 
  Building,
  User,
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

export default function PropertiesPage() {
  const { data: session } = useSession();
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryTitle, setGalleryTitle] = useState('');
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  useEffect(() => {
    if (session) {
      fetchProperties();
    }
  }, [session]);

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/agents/properties/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch properties');
      }
      
      const data = await response.json();
      setProperties(data);
    } catch (error) {
      console.error('Error fetching properties:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const openGallery = (property, startIndex = 0) => {
    const images = Array.isArray(property.images) ? property.images : [];
    if (images.length === 0) return;
    setGalleryImages(images);
    setGalleryIndex(startIndex);
    setGalleryTitle(property.name || 'Property Images');
    setIsGalleryOpen(true);
  };

  const closeGallery = () => {
    setIsGalleryOpen(false);
    setGalleryImages([]);
    setGalleryIndex(0);
    setGalleryTitle('');
  };

  const showNextImage = () => {
    if (galleryImages.length === 0) return;
    setGalleryIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const showPrevImage = () => {
    if (galleryImages.length === 0) return;
    setGalleryIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  if (loading) {
    return (
      <DashboardLayout sidebarItems={landlordSidebarItems}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      {/* Page Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">My Properties</h1>
          <p className="text-gray-600 mt-1">Manage parent properties and open units in My Listings</p>
        </div>
        <Link
          href="/dashboard/landlord/properties/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-sm hover:shadow-md"
        >
          <Plus className="w-4 h-4" />
          Add New Property
        </Link>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {/* Properties Grid */}
      {properties.length === 0 ? (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center border border-gray-100">
          <Building className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-900 mb-2">No Properties Yet</h3>
          <p className="text-gray-600 mb-6">
            Create your first property to start managing units and assigning agents.
          </p>
          <Link
            href="/dashboard/landlord/properties/new"
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-sm hover:shadow-md"
          >
            <Plus className="w-5 h-5" />
            Create Your First Property
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          {properties.map((property) => (
            <div
              key={property.id}
              className="bg-white rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 overflow-hidden"
            >
              <div
                className="relative h-44 bg-gray-100 cursor-pointer"
                onClick={() => openGallery(property, 0)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    openGallery(property, 0);
                  }
                }}
                aria-label={`Open image gallery for ${property.name}`}
              >
                <img
                  src={property.cover_image || property.images?.[0] || "/placeholder.png"}
                  alt={property.name}
                  className="w-full h-full object-cover"
                />
                {Array.isArray(property.images) && property.images.length > 1 && (
                  <div className="absolute top-3 right-3 px-2 py-1 text-xs font-medium rounded-full bg-black/65 text-white">
                    +{property.images.length - 1} more
                  </div>
                )}
              </div>
              {/* Property Header */}
              <div className="p-6 border-b border-gray-100">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-xl font-semibold text-gray-900 mb-1">
                      {property.name}
                    </h3>
                    <p className="text-sm text-gray-600 mb-2">
                      Property #{property.property_number}
                    </p>
                    <div className="flex items-center gap-1 text-sm text-gray-600">
                      <MapPin className="w-4 h-4" />
                      <span>{property.address}</span>
                    </div>
                  </div>
                  <Link
                    href={`/dashboard/landlord/listings?property=${property.id}`}
                    className="inline-flex items-center justify-center px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-all duration-200 text-sm font-medium"
                  >
                    View Units
                  </Link>
                </div>
                <div className="mb-4">
                  <Link
                    href={`/dashboard/landlord/properties/${property.id}/edit`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition-all duration-200 text-sm font-medium"
                  >
                    <Edit className="w-4 h-4" />
                    Edit Property
                  </Link>
                </div>

                {/* Property Stats */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-3 bg-blue-50 rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">
                      {property.total_units}
                    </div>
                    <div className="text-xs text-blue-600 font-medium">Total Units</div>
                  </div>
                  <div className="text-center p-3 bg-green-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">
                      {property.occupied_units || 0}
                    </div>
                    <div className="text-xs text-green-600 font-medium">Occupied</div>
                  </div>
                </div>
              </div>

              {/* Agent Assignment Section */}
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-medium text-gray-900">Assigned Agent</h4>
                  {property.assigned_agent ? (
                    <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full font-medium">
                      Active
                    </span>
                  ) : (
                    <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full font-medium">
                      No Agent
                    </span>
                  )}
                </div>

                {property.assigned_agent ? (
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center">
                      <User className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">
                        {property.assigned_agent.name}
                      </p>
                      <p className="text-sm text-gray-600">
                        {property.assigned_agent.commission_rate}% commission
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <Users className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-600 mb-3">
                      No agent assigned to this property
                    </p>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex gap-2">
                  <Link
                    href={`/dashboard/landlord/listings/new?property=${property.id}`}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-all duration-200 text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    Add Unit
                  </Link>
                  {property.assigned_agent ? (
                    <Link
                      href={`/dashboard/landlord/properties/${property.id}/edit`}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-all duration-200 text-sm font-medium"
                    >
                      <Settings className="w-4 h-4" />
                      Edit Property
                    </Link>
                  ) : (
                    <Link
                      href={`/dashboard/landlord/properties/${property.id}/edit`}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 text-sm font-medium"
                    >
                      <Users className="w-4 h-4" />
                      Edit Property
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {isGalleryOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="relative w-full max-w-5xl bg-white rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
              <h3 className="font-semibold text-gray-900">
                {galleryTitle} ({galleryIndex + 1}/{galleryImages.length})
              </h3>
              <button
                onClick={closeGallery}
                className="p-2 rounded-lg text-gray-600 hover:bg-gray-100"
                aria-label="Close gallery"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative bg-black">
              <img
                src={galleryImages[galleryIndex]}
                alt={`${galleryTitle} image ${galleryIndex + 1}`}
                className="w-full h-[70vh] object-contain"
              />
              {galleryImages.length > 1 && (
                <>
                  <button
                    onClick={showPrevImage}
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-gray-800 hover:bg-white"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={showNextImage}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-gray-800 hover:bg-white"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {galleryImages.length > 1 && (
              <div className="p-3 border-t border-gray-200 bg-gray-50">
                <div className="flex gap-2 overflow-x-auto">
                  {galleryImages.map((imageUrl, index) => (
                    <button
                      key={`${imageUrl}-${index}`}
                      onClick={() => setGalleryIndex(index)}
                      className={`h-16 w-24 rounded border-2 overflow-hidden flex-shrink-0 ${
                        index === galleryIndex ? 'border-blue-600' : 'border-transparent'
                      }`}
                      aria-label={`Show image ${index + 1}`}
                    >
                      <img
                        src={imageUrl}
                        alt={`Thumbnail ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

