"use client";
import { useMemo, useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { landlordSidebarItems } from "../page";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import {
  BarChart3,
  Calendar,
  Home,
  FileText,
  DollarSign,
  Wrench,
  MessageSquare,
  TrendingUp,
} from "lucide-react";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const statusColor = {
  pending: "bg-amber-500",
  approved: "bg-blue-500",
  active: "bg-emerald-500",
  completed: "bg-green-600",
  cancelled: "bg-gray-500",
  rejected: "bg-red-500",
  failed: "bg-red-500",
  in_progress: "bg-indigo-500",
  removed: "bg-gray-500",
  declined: "bg-red-500",
};

const labelMap = {
  pending: "Pending",
  approved: "Approved",
  active: "Active",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Rejected",
  failed: "Failed",
  in_progress: "In Progress",
  removed: "Removed",
  declined: "Declined",
};

function normalizeList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.results)) return payload.results;
  return [];
}

function countByStatus(items) {
  return items.reduce((acc, item) => {
    const key = item?.status || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function StatusBars({ title, counts, total }) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return (
    <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-200 hover:shadow-xl transition-all duration-300">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-gradient-to-br from-gray-100 to-gray-200 rounded-lg">
          <BarChart3 className="w-5 h-5 text-gray-700" />
        </div>
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <div className="text-center py-8">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <FileText className="w-8 h-8 text-gray-400" />
          </div>
          <p className="text-sm text-gray-500">No data available</p>
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map(([key, value]) => {
            const pct = total > 0 ? Math.round((value / total) * 100) : 0;
            return (
              <div key={key} className="group">
                <div className="flex justify-between items-center text-sm mb-2">
                  <span className="font-medium text-gray-700 group-hover:text-gray-900 transition-colors">
                    {labelMap[key] || key}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900">{value}</span>
                    <span className="text-xs text-gray-500 font-medium">({pct}%)</span>
                  </div>
                </div>
                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden shadow-inner">
                  <div 
                    className={`h-3 ${statusColor[key] || "bg-slate-500"} rounded-full transition-all duration-500 shadow-sm`} 
                    style={{ width: `${pct}%` }} 
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const { data: session } = useSession();
  const [dateRange, setDateRange] = useState("month");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [reportCore, setReportCore] = useState({
    occupancyRate: 0,
    revenue: { monthly: 0, yearly: 0 },
    maintenance: { pending: 0, completed: 0 },
    monthlyStats: [],
  });
  const [listings, setListings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [conversations, setConversations] = useState([]);

  useEffect(() => {
    if (!session?.accessToken) return;
    fetchAllReports();
  }, [session, dateRange]);

  const fetchJSON = async (url) => {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json();
  };

  const fetchAllReports = async () => {
    try {
      setLoading(true);
      setError("");

      const endpoints = [
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/landlord/reports/?range=${dateRange}`,
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/`,
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/applications/`,
        `${process.env.NEXT_PUBLIC_API_URL}/api/payments/`,
        `${process.env.NEXT_PUBLIC_API_URL}/api/listings/maintenance-requests/`,
        `${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/conversations/`,
      ];

      const [
        coreRes,
        listingsRes,
        bookingsRes,
        paymentsRes,
        maintenanceRes,
        conversationsRes,
      ] = await Promise.allSettled(endpoints.map(fetchJSON));

      if (coreRes.status === "fulfilled") setReportCore(coreRes.value);
      if (listingsRes.status === "fulfilled") setListings(normalizeList(listingsRes.value));
      if (bookingsRes.status === "fulfilled") setBookings(normalizeList(bookingsRes.value));
      if (paymentsRes.status === "fulfilled") {
        const landlordPayments = normalizeList(paymentsRes.value).filter(
          (payment) => String(payment?.payee) === String(session.user?.id)
        );
        setPayments(landlordPayments);
      }
      if (maintenanceRes.status === "fulfilled") setMaintenance(normalizeList(maintenanceRes.value));
      if (conversationsRes.status === "fulfilled") setConversations(normalizeList(conversationsRes.value));

      if (coreRes.status !== "fulfilled") {
        throw new Error("Could not load landlord report summary.");
      }
    } catch (err) {
      console.error("Error loading reports:", err);
      setError(err.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  const bookingCounts = useMemo(() => countByStatus(bookings), [bookings]);
  const paymentCounts = useMemo(() => countByStatus(payments), [payments]);
  const maintenanceCounts = useMemo(() => countByStatus(maintenance), [maintenance]);
  const unreadMessages = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations]
  );

  const activityRows = useMemo(
    () => [
      { label: "Listings", value: listings.length, href: "/dashboard/landlord/listings", icon: Home },
      { label: "Applications", value: bookings.length, href: "/dashboard/landlord/applications", icon: FileText },
      { label: "Payments", value: payments.length, href: "/dashboard/landlord/payments", icon: DollarSign },
      { label: "Maintenance", value: maintenance.length, href: "/dashboard/landlord/maintenance", icon: Wrench },
      { label: "Inbox", value: conversations.length, href: "/dashboard/landlord/community?tab=inbox", icon: MessageSquare },
    ],
    [listings, bookings, payments, maintenance, conversations]
  );

  const peakActivity = useMemo(
    () => Math.max(...activityRows.map((row) => row.value), 1),
    [activityRows]
  );

  const revenueChartData = {
    labels: reportCore.monthlyStats?.map((s) => s.month) || [],
    datasets: [
      {
        label: "Revenue",
        data: reportCore.monthlyStats?.map((s) => s.amount) || [],
        backgroundColor: "rgba(14, 165, 233, 0.55)",
        borderColor: "rgba(14, 165, 233, 1)",
        borderWidth: 1,
      },
    ],
  };

  if (!session || loading) {
    return (
      <DashboardLayout sidebarItems={landlordSidebarItems}>
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout sidebarItems={landlordSidebarItems}>
      <div className="space-y-8">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl">
                <BarChart3 className="w-7 h-7 text-white" />
              </div>
              Reports & Analytics
            </h1>
            <p className="text-gray-600 mt-2">Track your property performance and business metrics</p>
          </div>
          <div className="flex items-center gap-3 bg-white px-4 py-2.5 rounded-xl border border-gray-200 shadow-sm">
            <Calendar className="w-5 h-5 text-gray-500" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="border-0 bg-transparent text-sm font-medium text-gray-700 focus:outline-none focus:ring-0 cursor-pointer"
            >
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
              <option value="year">This Year</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl border border-red-200 flex items-center gap-3">
            <div className="w-1 h-12 bg-red-500 rounded-full"></div>
            <p className="font-medium">{error}</p>
          </div>
        )}

        {/* Key Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <Link href="/dashboard/landlord/listings" className="group">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-6 border border-blue-200 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-white rounded-xl shadow-sm">
                  <Home className="w-6 h-6 text-blue-600" />
                </div>
                <TrendingUp className="w-5 h-5 text-blue-400" />
              </div>
              <p className="text-sm font-medium text-blue-700 mb-1">Occupancy Rate</p>
              <p className="text-4xl font-bold text-blue-900">{reportCore.occupancyRate || 0}%</p>
            </div>
          </Link>

          <Link href="/dashboard/landlord/payments" className="group">
            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-2xl p-6 border border-emerald-200 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-white rounded-xl shadow-sm">
                  <DollarSign className="w-6 h-6 text-emerald-600" />
                </div>
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>
              <p className="text-sm font-medium text-emerald-700 mb-1">Monthly Revenue</p>
              <p className="text-4xl font-bold text-emerald-900">
                KSh {(reportCore.revenue?.monthly || 0).toLocaleString()}
              </p>
            </div>
          </Link>

          <Link href="/dashboard/landlord/payments" className="group">
            <div className="bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-2xl p-6 border border-indigo-200 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-white rounded-xl shadow-sm">
                  <DollarSign className="w-6 h-6 text-indigo-600" />
                </div>
                <TrendingUp className="w-5 h-5 text-indigo-400" />
              </div>
              <p className="text-sm font-medium text-indigo-700 mb-1">Yearly Revenue</p>
              <p className="text-4xl font-bold text-indigo-900">
                KSh {(reportCore.revenue?.yearly || 0).toLocaleString()}
              </p>
            </div>
          </Link>

          <Link href="/dashboard/landlord/community?tab=inbox" className="group">
            <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-2xl p-6 border border-amber-200 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-white rounded-xl shadow-sm">
                  <MessageSquare className="w-6 h-6 text-amber-600" />
                </div>
                {unreadMessages > 0 && (
                  <span className="px-2.5 py-1 bg-red-500 text-white text-xs font-bold rounded-full">
                    {unreadMessages}
                  </span>
                )}
              </div>
              <p className="text-sm font-medium text-amber-700 mb-1">Unread Inbox</p>
              <p className="text-4xl font-bold text-amber-900">{unreadMessages}</p>
            </div>
          </Link>
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Revenue Trend Chart */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 shadow-lg">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <TrendingUp className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Revenue Trend</h2>
                  <p className="text-sm text-gray-500">Monthly revenue performance</p>
                </div>
              </div>
            </div>
            {reportCore.monthlyStats?.length > 0 ? (
              <div className="h-72">
                <Bar
                  data={revenueChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { 
                      legend: { display: false },
                      tooltip: {
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        padding: 12,
                        titleFont: { size: 14, weight: 'bold' },
                        bodyFont: { size: 13 },
                        cornerRadius: 8,
                      }
                    },
                    scales: {
                      y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(0, 0, 0, 0.05)' },
                      },
                      x: {
                        grid: { display: false },
                      }
                    }
                  }}
                />
              </div>
            ) : (
              <div className="h-72 flex items-center justify-center">
                <div className="text-center">
                  <BarChart3 className="w-16 h-16 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500">No revenue data available</p>
                </div>
              </div>
            )}
          </div>

          {/* Activity Distribution */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-purple-100 rounded-lg">
                <BarChart3 className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">Activity</h2>
                <p className="text-sm text-gray-500">Distribution overview</p>
              </div>
            </div>
            <div className="space-y-5">
              {activityRows.map((row) => {
                const pct = Math.round((row.value / peakActivity) * 100);
                const Icon = row.icon;
                return (
                  <Link key={row.label} href={row.href} className="block group">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700 flex items-center gap-2 group-hover:text-blue-600 transition-colors">
                        <div className="p-1.5 bg-gray-100 rounded-lg group-hover:bg-blue-100 transition-colors">
                          <Icon className="w-4 h-4 text-gray-600 group-hover:text-blue-600 transition-colors" />
                        </div>
                        {row.label}
                      </span>
                      <span className="font-bold text-gray-900 text-sm">{row.value}</span>
                    </div>
                    <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div 
                        className="h-2.5 bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500" 
                        style={{ width: `${pct}%` }} 
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Status Breakdown Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Link href="/dashboard/landlord/applications" className="block group">
            <StatusBars title="Application Pipeline" counts={bookingCounts} total={bookings.length} />
          </Link>
          <Link href="/dashboard/landlord/payments" className="block group">
            <StatusBars title="Payment Health" counts={paymentCounts} total={payments.length} />
          </Link>
          <Link href="/dashboard/landlord/maintenance" className="block group">
            <StatusBars title="Maintenance Load" counts={maintenanceCounts} total={maintenance.length} />
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}


