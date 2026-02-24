"use client";
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';

const amenitiesList = [
  "WiFi", "Parking", "Furnished", "Security", "Laundry",
  "Kitchen", "Air Conditioning", "Heating", "Study Area", "Common Room"
];

export default function PropertyForm({ property = null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [images, setImages] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loadingProperties, setLoadingProperties] = useState(false);
  const selectedPropertyId = searchParams.get('property');
  const unitTypeToLegacyPropertyType = {
    studio: 'studio',
    apartment_1br: 'apartment',
    apartment_2br: 'apartment',
    apartment_3br_plus: 'apartment',
    private_room: 'room',
    shared_room: 'room',
    ensuite_room: 'room',
    duplex: 'duplex',
    townhouse_unit: 'house',
  };
  const [form, setForm] = useState({
    description: property?.description || "",
    address: property?.address || "",
    location: property?.address || "",
    price: property?.price || "",
    amenities: property?.amenities || [],
    property_type: property?.property_type || "apartment",
    unit_type: property?.unit_type || "studio",
    bedrooms: property?.bedrooms || 1,
    bathrooms: property?.bathrooms || 1,
    square_feet: property?.square_feet || "",
    parent_property: property?.parent_property || selectedPropertyId || "",
    unit_number: property?.unit_number || "",
    available_from: property?.available_from || "",
    lease_term: property?.lease_term || "month-to-month",
    status: property?.status || "available"
  });

  useEffect(() => {
    if (property?.id || !session?.accessToken) {
      return;
    }

    const fetchProperties = async () => {
      setLoadingProperties(true);
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/landlord/properties/`, {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch properties');
        }

        const data = await response.json();
        setProperties(Array.isArray(data) ? data : []);
      } catch (fetchError) {
        setError(fetchError.message || 'Failed to fetch properties');
      } finally {
        setLoadingProperties(false);
      }
    };

    fetchProperties();
  }, [property?.id, session?.accessToken]);

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    setImages(prevImages => [...prevImages, ...files]);
  };

  const handleAmenityToggle = (amenity) => {
    setForm(prev => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter(a => a !== amenity)
        : [...prev.amenities, amenity]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const formData = new FormData();
      Object.keys(form).forEach(key => {
        if (key === 'amenities') {
          formData.append(key, JSON.stringify(form[key]));
        } else if (key === 'parent_property' && !form[key]) {
          // Skip empty parent property to avoid invalid UUID submissions.
        } else if (key === 'unit_number' && !form[key]) {
          // Optional field.
        } else {
          formData.append(key, form[key]);
        }
      });
      
      images.forEach(image => {
        formData.append('images[]', image);
      });

      const url = property
        ? `${process.env.NEXT_PUBLIC_API_URL}/api/listings/${property.id}/`
        : `${process.env.NEXT_PUBLIC_API_URL}/api/listings/`;

      const response = await fetch(url, {
        method: property ? 'PUT' : 'POST',
        headers: {
          'Authorization': `Bearer ${session?.accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) throw new Error('Failed to save property');

      router.push('/dashboard/landlord/listings');
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl mx-auto p-6 bg-white rounded-lg shadow">
      {error && (
        <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Unit Description</label>
          <textarea
            value={form.description}
            onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 h-32"
            placeholder="Describe this specific unit, nearby amenities, and highlights."
            required
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Property</label>
            <select
              value={form.parent_property}
              onChange={e => setForm(prev => ({ ...prev, parent_property: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              required={!property}
              disabled={!!property || loadingProperties}
            >
              <option value="">
                {loadingProperties ? "Loading properties..." : "Select a property"}
              </option>
              {properties.map((propertyOption) => (
                <option key={propertyOption.id} value={propertyOption.id}>
                  {propertyOption.name} ({propertyOption.property_number})
                </option>
              ))}
            </select>
            {!property && properties.length === 0 && !loadingProperties && (
              <p className="text-xs text-amber-700 mt-1">
                No parent properties found. Create a property first.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Unit Number</label>
            <input
              type="text"
              value={form.unit_number}
              onChange={e => setForm(prev => ({ ...prev, unit_number: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              placeholder="e.g. A-101"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Price (per month)</label>
            <input
              type="number"
              value={form.price}
              onChange={e => setForm(prev => ({ ...prev, price: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Unit Type</label>
            <select
              value={form.unit_type}
              onChange={e => {
                const nextUnitType = e.target.value;
                setForm(prev => ({
                  ...prev,
                  unit_type: nextUnitType,
                  property_type: unitTypeToLegacyPropertyType[nextUnitType] || 'apartment',
                }));
              }}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="studio">Studio</option>
              <option value="apartment_1br">1BR Apartment</option>
              <option value="apartment_2br">2BR Apartment</option>
              <option value="apartment_3br_plus">3BR+ Apartment</option>
              <option value="private_room">Private Room</option>
              <option value="shared_room">Shared Room</option>
              <option value="ensuite_room">Ensuite Room</option>
              <option value="duplex">Duplex</option>
              <option value="townhouse_unit">Townhouse Unit</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={e => setForm(prev => ({ ...prev, address: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              placeholder="Enter full address (street, city, state, zip)"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={e => setForm(prev => ({ ...prev, location: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              placeholder="Enter location (e.g., Downtown, Near University)"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Bedrooms</label>
            <input
              type="number"
              value={form.bedrooms}
              onChange={e => setForm(prev => ({ ...prev, bedrooms: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              min="0"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Bathrooms</label>
            <input
              type="number"
              value={form.bathrooms}
              onChange={e => setForm(prev => ({ ...prev, bathrooms: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              min="0"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Square Feet</label>
            <input
              type="number"
              value={form.square_feet}
              onChange={e => setForm(prev => ({ ...prev, square_feet: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              min="0"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Lease Term (months)</label>
            <select
              value={form.lease_term}
              onChange={e => setForm(prev => ({ ...prev, lease_term: e.target.value }))}
              className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="month-to-month">Month to month</option>
              <option value="6-months">6 months</option>
              <option value="12-months">12 months</option>
              <option value="24-months">24 months</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Amenities</label>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {amenitiesList.map(amenity => (
              <label key={amenity} className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={form.amenities.includes(amenity)}
                  onChange={() => handleAmenityToggle(amenity)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm">{amenity}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Unit Images</label>
          <input
            type="file"
            onChange={handleImageUpload}
            multiple
            accept="image/*"
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            Upload one or more images for this unit listing.
          </p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {images.map((image, index) => (
              <div key={index} className="relative">
                <img
                  src={URL.createObjectURL(image)}
                  alt={`Property ${index + 1}`}
                  className="w-full h-24 object-cover rounded"
                />
                <button
                  type="button"
                  onClick={() => setImages(images.filter((_, i) => i !== index))}
                  className="absolute top-0 right-0 bg-red-500 text-white p-1 rounded-full"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end space-x-4">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2 text-gray-600 hover:text-gray-800"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Saving...' : (property ? 'Update Unit' : 'Create Unit')}
        </button>
      </div>
    </form>
  );
}

