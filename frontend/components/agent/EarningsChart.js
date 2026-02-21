"use client";
import { useState, useMemo } from 'react';
import { 
  BarChart, 
  TrendingUp, 
  Calendar,
  Building
} from 'lucide-react';

export default function EarningsChart({ commissions }) {
  const [viewMode, setViewMode] = useState('monthly'); // 'monthly' or 'property'
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  // Get available years from commission data
  const availableYears = useMemo(() => {
    const years = new Set();
    commissions.forEach(commission => {
      const year = new Date(commission.created_at).getFullYear();
      years.add(year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [commissions]);

  // Calculate monthly earnings data
  const monthlyData = useMemo(() => {
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];

    const data = months.map((month, index) => ({
      month,
      monthIndex: index,
      total: 0,
      paid: 0,
      pending: 0,
      count: 0
    }));

    commissions.forEach(commission => {
      const date = new Date(commission.created_at);
      if (date.getFullYear() === selectedYear) {
        const monthIndex = date.getMonth();
        const amount = parseFloat(commission.amount || 0);
        
        data[monthIndex].total += amount;
        data[monthIndex].count += 1;
        
        if (commission.status === 'paid') {
          data[monthIndex].paid += amount;
        } else if (commission.status === 'pending' || commission.status === 'approved') {
          data[monthIndex].pending += amount;
        }
      }
    });

    return data;
  }, [commissions, selectedYear]);

  // Calculate property-based earnings data
  const propertyData = useMemo(() => {
    const propertyMap = new Map();

    commissions.forEach(commission => {
      const propertyId = commission.property;
      const propertyName = commission.property_details?.name || 'Unknown Property';
      const amount = parseFloat(commission.amount || 0);

      if (!propertyMap.has(propertyId)) {
        propertyMap.set(propertyId, {
          id: propertyId,
          name: propertyName,
          total: 0,
          paid: 0,
          pending: 0,
          count: 0
        });
      }

      const data = propertyMap.get(propertyId);
      data.total += amount;
      data.count += 1;

      if (commission.status === 'paid') {
        data.paid += amount;
      } else if (commission.status === 'pending' || commission.status === 'approved') {
        data.pending += amount;
      }
    });

    return Array.from(propertyMap.values()).sort((a, b) => b.total - a.total);
  }, [commissions]);

  // Calculate max value for chart scaling
  const maxValue = useMemo(() => {
    if (viewMode === 'monthly') {
      return Math.max(...monthlyData.map(d => d.total), 1);
    } else {
      return Math.max(...propertyData.map(d => d.total), 1);
    }
  }, [viewMode, monthlyData, propertyData]);

  // Calculate totals for the selected view
  const totals = useMemo(() => {
    const data = viewMode === 'monthly' ? monthlyData : propertyData;
    return data.reduce((acc, item) => ({
      total: acc.total + item.total,
      paid: acc.paid + item.paid,
      pending: acc.pending + item.pending,
      count: acc.count + item.count
    }), { total: 0, paid: 0, pending: 0, count: 0 });
  }, [viewMode, monthlyData, propertyData]);

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-100">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <BarChart className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Earnings Overview</h3>
              <p className="text-sm text-gray-600">
                {viewMode === 'monthly' ? `Monthly breakdown for ${selectedYear}` : 'Breakdown by property'}
              </p>
            </div>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-2">
            {viewMode === 'monthly' && availableYears.length > 0 && (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {availableYears.map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            )}
            <div className="flex bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('monthly')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  viewMode === 'monthly'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Calendar className="w-4 h-4 inline mr-1" />
                Monthly
              </button>
              <button
                onClick={() => setViewMode('property')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  viewMode === 'property'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Building className="w-4 h-4 inline mr-1" />
                Property
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="px-6 py-4 bg-gray-50 border-b border-gray-100">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-gray-600 mb-1">Total Earnings</p>
            <p className="text-lg font-bold text-gray-900">
              KSh {totals.total.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-600 mb-1">Paid</p>
            <p className="text-lg font-bold text-green-600">
              KSh {totals.paid.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-600 mb-1">Pending</p>
            <p className="text-lg font-bold text-yellow-600">
              KSh {totals.pending.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-600 mb-1">Commissions</p>
            <p className="text-lg font-bold text-blue-600">{totals.count}</p>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="p-6">
        {commissions.length === 0 ? (
          <div className="text-center py-12">
            <TrendingUp className="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p className="text-gray-600">No earnings data available</p>
            <p className="text-sm text-gray-500 mt-1">
              Start earning commissions by managing properties and closing deals
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {viewMode === 'monthly' ? (
              // Monthly Bar Chart
              monthlyData.map((data) => (
                <ChartBar
                  key={data.month}
                  label={data.month}
                  total={data.total}
                  paid={data.paid}
                  pending={data.pending}
                  count={data.count}
                  maxValue={maxValue}
                />
              ))
            ) : (
              // Property Bar Chart
              propertyData.map((data) => (
                <ChartBar
                  key={data.id}
                  label={data.name}
                  total={data.total}
                  paid={data.paid}
                  pending={data.pending}
                  count={data.count}
                  maxValue={maxValue}
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="px-6 py-4 bg-gray-50 border-t border-gray-100">
        <div className="flex items-center justify-center gap-6 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-green-500 rounded"></div>
            <span className="text-gray-700">Paid</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-yellow-500 rounded"></div>
            <span className="text-gray-700">Pending</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Chart Bar Component
function ChartBar({ label, total, paid, pending, count, maxValue }) {
  const paidPercentage = maxValue > 0 ? (paid / maxValue) * 100 : 0;
  const pendingPercentage = maxValue > 0 ? (pending / maxValue) * 100 : 0;

  return (
    <div className="group">
      <div className="flex items-center gap-3 mb-1">
        <div className="w-16 text-sm font-medium text-gray-700 truncate" title={label}>
          {label}
        </div>
        <div className="flex-1">
          <div className="h-8 bg-gray-100 rounded-lg overflow-hidden relative">
            {/* Paid portion */}
            {paidPercentage > 0 && (
              <div
                className="absolute left-0 top-0 h-full bg-green-500 transition-all duration-300 group-hover:bg-green-600"
                style={{ width: `${paidPercentage}%` }}
              />
            )}
            {/* Pending portion */}
            {pendingPercentage > 0 && (
              <div
                className="absolute h-full bg-yellow-500 transition-all duration-300 group-hover:bg-yellow-600"
                style={{ 
                  left: `${paidPercentage}%`,
                  width: `${pendingPercentage}%` 
                }}
              />
            )}
          </div>
        </div>
        <div className="w-32 text-right">
          <div className="text-sm font-semibold text-gray-900">
            KSh {total.toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-gray-500">
            {count} {count === 1 ? 'commission' : 'commissions'}
          </div>
        </div>
      </div>
    </div>
  );
}
