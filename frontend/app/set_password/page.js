"use client";
import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function SetPassword() {
  const { data: session, status, update } = useSession();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const router = useRouter();

  const getDashboardPath = (userRole) => {
    const allowedRoles = new Set(["student", "landlord", "admin"]);
    if (allowedRoles.has(userRole)) {
      return `/dashboard/${userRole}`;
    }
    return "/dashboard/student";
  };

  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/login");
      return;
    }

    // Check password status from API
    const checkPasswordStatus = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/users/check_password_status/`, {
          headers: {
            "Authorization": `Bearer ${session.accessToken}`,
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.has_usable_password) {
            const role = session?.user?.role || session?.role;
            router.push(getDashboardPath(role));
            return;
          }
        }
      } catch (error) {
        console.error("Error checking password status:", error);
      }
    };

    checkPasswordStatus();
  }, [session, status, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/users/set_password/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ new_password: password }),
      });

      if (res.ok) {
        await res.json();
        setSuccess("Password set successfully! Redirecting to dashboard...");
        // Update session to reflect password status
        const updatedSession = await update();
        const role =
          updatedSession?.user?.role ||
          updatedSession?.role ||
          session?.user?.role ||
          session?.role;
        // Redirect to dashboard after a short delay
        setTimeout(() => {
          router.push(getDashboardPath(role));
        }, 2000);
      } else {
        const data = await res.json();
        setError(
          data?.detail ||
          data?.error ||
          data?.new_password?.[0] ||
          "Failed to set password"
        );
      }
    } catch (err) {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (status === "loading") return <div>Loading...</div>;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 relative">
      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl flex flex-col items-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
            <p className="text-gray-700 font-medium">Setting your password...</p>
          </div>
        </div>
      )}

      <form className="bg-white p-8 rounded shadow-md w-full max-w-md" onSubmit={handleSubmit}>
        <h2 className="text-xl font-bold mb-4">Set Your Password</h2>
        <p className="text-gray-600 mb-6">
          To complete your account setup, please create a password for your account.
        </p>
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 bg-green-50 border border-green-200 text-green-600 rounded">
            {success}
          </div>
        )}
        <div className="mb-4">
          <label className="block mb-2 font-medium">New Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
            disabled={loading}
            minLength={8}
          />
        </div>
        <div className="mb-4">
          <label className="block mb-2 font-medium">Confirm Password</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
            disabled={loading}
            minLength={8}
          />
        </div>
        <button
          type="submit"
          className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={loading}
        >
          {loading ? "Setting Password..." : "Set Password"}
        </button>
      </form>
    </div>
  );
}
