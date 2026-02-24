"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

const propertyTypes = [
  { value: "apartment_complex", label: "Apartment Complex" },
  { value: "hostel", label: "Hostel" },
  { value: "residential_building", label: "Residential Building" },
  { value: "student_housing", label: "Student Housing" },
];

export default function PropertyDetailsForm({ property = null }) {
  const router = useRouter();
  const { data: session } = useSession();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [images, setImages] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [formData, setFormData] = useState({
    name: "",
    property_number: "",
    address: "",
    city: "",
    region: "",
    property_type: "apartment_complex",
    total_units: 1,
    description: "",
    is_active: true,
  });

  useEffect(() => {
    if (!property) return;

    setExistingImages(Array.isArray(property.images) ? property.images : []);
    setFormData({
      name: property.name || "",
      property_number: property.property_number || "",
      address: property.address || "",
      city: property.city || "",
      region: property.region || "",
      property_type: property.property_type || "apartment_complex",
      total_units: property.total_units ?? 1,
      description: property.description || "",
      is_active: property.is_active ?? true,
    });
  }, [property]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const payload = new FormData();
      payload.append("name", formData.name);
      payload.append("property_number", formData.property_number);
      payload.append("address", formData.address);
      payload.append("city", formData.city);
      payload.append("region", formData.region);
      payload.append("property_type", formData.property_type);
      payload.append("total_units", String(Number(formData.total_units)));
      payload.append("description", formData.description || "");
      payload.append("is_active", String(!!formData.is_active));

      images.forEach((imageFile) => {
        payload.append("images[]", imageFile);
      });

      const url = property
        ? `${process.env.NEXT_PUBLIC_API_URL}/api/landlord/properties/${property.id}/`
        : `${process.env.NEXT_PUBLIC_API_URL}/api/landlord/properties/`;

      const response = await fetch(
        url,
        {
          method: property ? "PUT" : "POST",
          headers: {
            Authorization: `Bearer ${session?.accessToken}`,
          },
          body: payload,
        }
      );

      if (!response.ok) {
        let message = "Failed to create property";
        try {
          const errorData = await response.json();
          if (errorData && typeof errorData === "object") {
            const firstKey = Object.keys(errorData)[0];
            const firstValue = errorData[firstKey];
            if (Array.isArray(firstValue)) {
              message = firstValue[0];
            } else if (typeof firstValue === "string") {
              message = firstValue;
            }
          }
        } catch {
          // Keep fallback error message
        }
        throw new Error(message);
      }

      router.push("/dashboard/landlord/properties");
      router.refresh();
    } catch (submitError) {
      setError(submitError.message || "Failed to create property");
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = (event) => {
    const files = Array.from(event.target.files || []);
    setImages((prev) => [...prev, ...files]);
  };

  const removeNewImage = (index) => {
    setImages((prev) => prev.filter((_, imageIndex) => imageIndex !== index));
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 max-w-4xl mx-auto p-6 bg-white rounded-lg shadow"
    >
      {error && (
        <div className="p-3 bg-red-50 text-red-700 rounded border border-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">Property Name</label>
          <input
            name="name"
            type="text"
            value={formData.name}
            onChange={handleChange}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Property Number</label>
          <input
            name="property_number"
            type="text"
            value={formData.property_number}
            onChange={handleChange}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Address</label>
        <input
          name="address"
          type="text"
          value={formData.address}
          onChange={handleChange}
          className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">City</label>
          <input
            name="city"
            type="text"
            value={formData.city}
            onChange={handleChange}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Region / State</label>
          <input
            name="region"
            type="text"
            value={formData.region}
            onChange={handleChange}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">Property Type</label>
          <select
            name="property_type"
            value={formData.property_type}
            onChange={handleChange}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
            required
          >
            {propertyTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Total Units</label>
          <input
            name="total_units"
            type="number"
            min="1"
            value={formData.total_units}
            onChange={handleChange}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Description</label>
        <textarea
          name="description"
          value={formData.description}
          onChange={handleChange}
          className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 h-28"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Property Images</label>
        <input
          type="file"
          multiple
          accept="image/*"
          onChange={handleImageUpload}
          className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500"
        />
        {existingImages.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-gray-500 mb-2">Current images</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {existingImages.map((imageUrl, index) => (
                <img
                  key={`${imageUrl}-${index}`}
                  src={imageUrl}
                  alt={`Property image ${index + 1}`}
                  className="w-full h-24 object-cover rounded border"
                />
              ))}
            </div>
          </div>
        )}
        {images.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-gray-500 mb-2">New uploads</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {images.map((imageFile, index) => (
                <div key={`${imageFile.name}-${index}`} className="relative">
                  <img
                    src={URL.createObjectURL(imageFile)}
                    alt={`Upload ${index + 1}`}
                    className="w-full h-24 object-cover rounded border"
                  />
                  <button
                    type="button"
                    onClick={() => removeNewImage(index)}
                    className="absolute top-1 right-1 bg-red-600 text-white text-xs px-2 py-1 rounded"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          id="is_active"
          name="is_active"
          type="checkbox"
          checked={formData.is_active}
          onChange={handleChange}
          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <label htmlFor="is_active" className="text-sm text-gray-700">
          Active property
        </label>
      </div>

      <div className="flex justify-end gap-3">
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
          {loading ? "Saving..." : property ? "Update Property" : "Create Property"}
        </button>
      </div>
    </form>
  );
}

