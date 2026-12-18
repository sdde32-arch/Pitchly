import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  Clock,
  DollarSign,
  Calendar,
  Sparkles,
  Flame,
  Building2,
  Zap,
  Award,
  Layers,
  ArrowUpRight,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Pitch } from '../../types/firebase';
import { pitchService } from '../../services/pitchService';
import { bookingService } from '../../services/bookingService';
import { useUser } from '../../context/UserContext';
import { motion } from 'motion/react';
import { TAB_SPRING } from '../../utils/motion';
import { getCollectedAmount } from '../../utils/revenue';

interface OwnerAnalyticsDashboardProps {
  pitches?: Pitch[];
  bookings?: any[];
  selectedPitchId?: string;
  onSelectPitch?: (pitchId: string) => void;
}

export const OwnerAnalyticsDashboard: React.FC<OwnerAnalyticsDashboardProps> = ({
  pitches: propPitches,
  bookings: propBookings,
  selectedPitchId,
  onSelectPitch,
}) => {
  const { user, userProfile } = useUser();
  const [fetchedPitches, setFetchedPitches] = useState<Pitch[]>([]);
  const [fetchedBookings, setFetchedBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(!propPitches || !propBookings);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (propPitches && propBookings) {
      setLoading(false);
      return;
    }
    const loadData = async () => {
      const uId = userProfile?.id || user?.uid;
      if (!uId) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setLoadError(null);
        const [pList, bList] = await Promise.all([
          pitchService.listByOwner(uId),
          bookingService.listByOwner(uId),
        ]);
        setFetchedPitches(pList);
        setFetchedBookings(bList);
      } catch (err) {
        console.warn('Could not load owner analytics data:', err);
        setLoadError('Could not load analytics data. Check your connection and try again.');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [user, userProfile, propPitches, propBookings, retryKey]);

  const pitches = propPitches || fetchedPitches;
  const bookings = propBookings || fetchedBookings;

  const [internalPitchId, setInternalPitchId] = useState<string>('ALL');
  const [timeRange, setTimeRange] = useState<'30D' | '90D' | 'ALL'>('90D');
  const [activeTab, setActiveTab] = useState<'both' | 'hours' | 'revenue'>('both');

  const activePitchId = selectedPitchId ?? internalPitchId;
  const setActivePitchId = onSelectPitch ?? setInternalPitchId;

  // 1. Filter bookings according to pitch selection and valid status
  const relevantBookings = useMemo(() => {
    return bookings.filter((b) => {
      // Exclude cancelled or rejected bookings
      const status = (b.status || '').toUpperCase();
      if (status === 'CANCELLED' || status === 'REJECTED') return false;

      // Filter by pitch
      if (activePitchId && activePitchId !== 'ALL' && b.pitchId !== activePitchId) {
        return false;
      }

      // Time range filter
      if (timeRange !== 'ALL' && b.date) {
        const bookingDate = new Date(b.date);
        const now = new Date();
        const diffDays = (now.getTime() - bookingDate.getTime()) / (1000 * 3600 * 24);
        const maxDays = timeRange === '30D' ? 30 : 90;
        if (diffDays > maxDays) return false;
      }

      return true;
    });
  }, [bookings, activePitchId, timeRange]);

  // 2. Compute Peak Booking Hours Distribution (07:00 to 23:00)
  const hourlyData = useMemo(() => {
    const hours = [
      '07:00', '08:00', '09:00', '10:00', '11:00', '12:00',
      '13:00', '14:00', '15:00', '16:00', '17:00', '18:00',
      '19:00', '20:00', '21:00', '22:00', '23:00'
    ];

    // Calculate real counts and collected revenue from bookings
    const counts: Record<string, { count: number; revenue: number }> = {};
    hours.forEach((h) => {
      counts[h] = { count: 0, revenue: 0 };
    });

    relevantBookings.forEach((b) => {
      const timeStr = (b.time || '').trim();
      const match = timeStr.match(/^(\d{1,2}):/);
      if (match) {
        const hour = `${match[1].padStart(2, '0')}:00`;
        if (counts[hour]) {
          counts[hour].count += 1;
          counts[hour].revenue += getCollectedAmount(b);
        }
      }
    });

    return hours.map((hour) => {
      const real = counts[hour];
      const count = real.count;
      const revenue = real.revenue;

      const hourNum = parseInt(hour.split(':')[0], 10);
      const isPeak = hourNum >= 18 && hourNum <= 21;
      const isSemiPeak = (hourNum >= 16 && hourNum < 18) || hourNum === 22;

      return {
        hour,
        label: hour,
        bookings: count,
        revenue,
        isPeak,
        isSemiPeak,
        status: isPeak ? 'Prime Peak' : isSemiPeak ? 'High Demand' : 'Standard',
      };
    });
  }, [relevantBookings]);

  // Peak Hour Metric Insights
  const peakInsights = useMemo(() => {
    let maxHour = hourlyData[0];
    let totalBookings = 0;
    let primePeakBookings = 0;

    hourlyData.forEach((h) => {
      totalBookings += h.bookings;
      if (h.isPeak) primePeakBookings += h.bookings;
      if (h.bookings > maxHour.bookings) maxHour = h;
    });

    const primePercentage = totalBookings > 0
      ? Math.round((primePeakBookings / totalBookings) * 100)
      : 0;

    return {
      busiestHour: totalBookings > 0 ? maxHour.hour : '—',
      busiestCount: maxHour.bookings,
      primePercentage,
      totalTrackedMatches: totalBookings,
    };
  }, [hourlyData]);

  // 3. Compute Monthly Revenue Trends for managed pitches
  const monthlyRevenueData = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const months: { key: string; name: string; year: number }[] = [];

    // Last 6 months
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        name: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        year: d.getFullYear(),
      });
    }

    const realByMonth: Record<string, { rev: number; count: number }> = {};
    months.forEach((m) => {
      realByMonth[m.key] = { rev: 0, count: 0 };
    });

    relevantBookings.forEach((b) => {
      if (b.date) {
        const monthKey = b.date.slice(0, 7);
        if (realByMonth[monthKey]) {
          const val = getCollectedAmount(b);
          realByMonth[monthKey].rev += val;
          realByMonth[monthKey].count += 1;
        }
      }
    });

    return months.map((m) => {
      const real = realByMonth[m.key];
      const revenue = real.rev;
      const matches = real.count;

      return {
        monthKey: m.key,
        name: m.name,
        revenue,
        matches,
        formattedRev: `UGX ${(revenue / 1000000).toFixed(2)}M`,
      };
    });
  }, [relevantBookings]);

  // Revenue metrics summary
  const revenueMetrics = useMemo(() => {
    let total = 0;
    let max = monthlyRevenueData[0];
    monthlyRevenueData.forEach((m) => {
      total += m.revenue;
      if (m.revenue > max.revenue) max = m;
    });

    const currentMonthRev = monthlyRevenueData[monthlyRevenueData.length - 1]?.revenue || 0;
    const prevMonthRev = monthlyRevenueData[monthlyRevenueData.length - 2]?.revenue || 0;
    const momGrowth = prevMonthRev > 0
      ? Math.round(((currentMonthRev - prevMonthRev) / prevMonthRev) * 100)
      : 0;

    return {
      totalRevenue: total,
      bestMonth: max,
      momGrowth,
      avgMonthly: Math.round(total / (monthlyRevenueData.length || 1)),
    };
  }, [monthlyRevenueData]);

  // Theme-aware Tooltip for Peak Hours
  const CustomHourlyTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-surface-card border border-border-prominent rounded-xl p-3 shadow-xl text-xs space-y-1.5 min-w-[175px]">
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-1.5">
            <span className="font-extrabold text-text-primary flex items-center gap-1.5 tabular-nums">
              <Clock size={13} className="text-[#38BDF8]" />
              {label} – {String(parseInt(label.split(':')[0], 10) + 1).padStart(2, '0')}:00
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                data.isPeak
                  ? 'bg-primary-lime/20 text-primary-lime border border-primary-lime/40'
                  : data.isSemiPeak
                  ? 'bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/40'
                  : 'bg-surface-raised text-text-secondary'
              }`}
            >
              {data.status}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Matches Booked:</span>
            <span className="font-mono font-bold text-text-primary tabular-nums">{data.bookings} matches</span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Collected Revenue:</span>
            <span className="font-mono font-bold text-primary-lime tabular-nums">
              UGX {(data.revenue).toLocaleString()}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  // Theme-aware Tooltip for Revenue
  const CustomRevenueTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-surface-card border border-border-prominent rounded-xl p-3 shadow-xl text-xs space-y-1.5 min-w-[185px]">
          <div className="border-b border-border-subtle pb-1.5 flex items-center justify-between gap-2">
            <span className="font-extrabold text-text-primary flex items-center gap-1.5">
              <Calendar size={13} className="text-primary-lime" />
              {label}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-status-success-tint text-status-success font-bold border border-status-success/25">
              Direct Ledger
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Collected Revenue:</span>
            <span className="font-mono font-extrabold text-primary-lime text-sm tabular-nums">
              UGX {data.revenue.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Booked Matches:</span>
            <span className="font-mono font-bold text-text-primary tabular-nums">{data.matches} matches</span>
          </div>
          <div className="flex items-center justify-between text-text-tertiary text-[11px] pt-0.5">
            <span>Avg / Match:</span>
            <span className="font-mono text-text-primary tabular-nums">
              UGX {data.matches > 0 ? Math.round(data.revenue / data.matches).toLocaleString() : '0'}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  if (loading) {
    return (
      <div className="space-y-4 w-full">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="h-24 rounded-2xl bg-surface-card border border-border-subtle animate-pulse" />
          <div className="h-24 rounded-2xl bg-surface-card border border-border-subtle animate-pulse" />
          <div className="h-24 rounded-2xl bg-surface-card border border-border-subtle animate-pulse" />
          <div className="h-24 rounded-2xl bg-surface-card border border-border-subtle animate-pulse" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="h-80 rounded-2xl bg-surface-card border border-border-subtle animate-pulse" />
          <div className="h-80 rounded-2xl bg-surface-card border border-border-subtle animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-surface-card border border-status-error/40 rounded-2xl p-6 text-center space-y-3">
        <AlertCircle size={28} className="mx-auto text-status-error" />
        <p className="text-sm font-bold text-text-primary">{loadError}</p>
        <button
          type="button"
          onClick={() => setRetryKey((k) => k + 1)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div id="owner-analytics-dashboard" className="space-y-6 w-full font-sans">
      {/* Analytics Header & Filter Bar */}
      <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
              Facility Demand &amp; Revenue Trends
            </h2>
            <p className="text-xs text-text-secondary">
              Hourly occupancy distribution and monthly direct revenue across your pitches.
            </p>
          </div>

          {/* Controls: Pitch Selector & Time Range */}
          <div className="flex flex-wrap items-center gap-2">
            {pitches.length > 1 && (
              <div className="flex items-center gap-1.5 bg-surface-raised border border-border-subtle rounded-xl px-2.5 py-1.5">
                <Building2 size={13} className="text-text-tertiary" />
                <select
                  value={activePitchId}
                  onChange={(e) => setActivePitchId(e.target.value)}
                  className="bg-transparent text-xs font-bold text-text-primary focus:outline-none cursor-pointer"
                  aria-label="Filter by pitch"
                >
                  <option value="ALL">All Managed Pitches ({pitches.length})</option>
                  {pitches.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Time Range Filter */}
            <div className="flex items-center rounded-xl p-1 tab-track-premium">
              {(['30D', '90D', 'ALL'] as const).map((r) => {
                const isSelected = timeRange === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTimeRange(r)}
                    className={`relative px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'text-accent-text font-black'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="owner-analytics-range"
                        transition={TAB_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">
                      {r === '30D' ? '30 Days' : r === '90D' ? '90 Days' : 'All Time'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center rounded-xl p-1 tab-track-premium">
              {(
                [
                  { id: 'both', label: 'Both Charts' },
                  { id: 'hours', label: 'Peak Hours' },
                  { id: 'revenue', label: 'Revenue' },
                ] as const
              ).map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'text-text-primary font-black'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="owner-analytics-view"
                        transition={TAB_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-surface-card tab-active-shadow pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top Analytics KPI Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-1 border-t border-border-subtle/80">
          <div className="p-3 rounded-xl bg-surface-raised/60 border border-border-subtle card-premium-hover">
            <div className="flex items-center justify-between text-text-tertiary mb-1">
              <span className="text-[11px] font-semibold">Peak Demand Window</span>
              <Flame size={14} className="text-amber-400" />
            </div>
            <div className="text-base sm:text-lg font-black text-text-primary tracking-tight font-display tabular-nums">
              {relevantBookings.length > 0 ? '18:00 – 21:00' : '—'}
            </div>
            <p className="text-[10px] text-text-secondary mt-0.5 tabular-nums">
              {peakInsights.primePercentage}% of total match bookings
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-raised/60 border border-border-subtle card-premium-hover">
            <div className="flex items-center justify-between text-text-tertiary mb-1">
              <span className="text-[11px] font-semibold">Busiest Hour</span>
              <Clock size={14} className="text-[#38BDF8]" />
            </div>
            <div className="text-base sm:text-lg font-black text-text-primary tracking-tight font-display tabular-nums">
              {relevantBookings.length > 0 ? `${peakInsights.busiestHour} Slot` : '—'}
            </div>
            <p className="text-[10px] text-text-secondary mt-0.5 tabular-nums">
              {peakInsights.busiestCount} bookings logged
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-raised/60 border border-border-subtle card-premium-hover">
            <div className="flex items-center justify-between text-text-tertiary mb-1">
              <span className="text-[11px] font-semibold">MoM Growth</span>
              <TrendingUp size={14} className="text-emerald-500" />
            </div>
            <div className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 tracking-tight font-display flex items-center gap-1 tabular-nums">
              {revenueMetrics.momGrowth >= 0 ? `+${revenueMetrics.momGrowth}%` : `${revenueMetrics.momGrowth}%`}
              <ArrowUpRight size={15} />
            </div>
            <p className="text-[10px] text-text-secondary mt-0.5">
              vs previous monthly cycle
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-raised/60 border border-border-subtle card-premium-hover">
            <div className="flex items-center justify-between text-text-tertiary mb-1">
              <span className="text-[11px] font-semibold">6-Month Collected</span>
              <DollarSign size={14} className="text-primary-lime" />
            </div>
            <div className="text-base sm:text-lg font-black text-primary-lime tracking-tight font-display tabular-nums">
              UGX {(revenueMetrics.totalRevenue / 1000000).toFixed(1)}M
            </div>
            <p className="text-[10px] text-text-secondary mt-0.5 tabular-nums">
              Avg UGX {(revenueMetrics.avgMonthly / 1000).toFixed(0)}k/mo
            </p>
          </div>
        </div>
      </div>

      {/* Empty State or Visual Charts Grid */}
      {relevantBookings.length === 0 ? (
        <div className="bg-surface-card rounded-2xl p-8 sm:p-10 border border-border-subtle shadow-xs text-center space-y-2">
          <TrendingUp size={32} className="mx-auto text-text-tertiary opacity-50" />
          <p className="text-sm font-bold text-text-primary">
            {bookings.length === 0
              ? 'No bookings yet. Your analytics will appear here after your first bookings.'
              : 'No bookings match the selected pitch or time range yet.'}
          </p>
          <p className="text-xs text-text-secondary max-w-md mx-auto">
            {bookings.length === 0
              ? 'Peak hours and monthly revenue charts will appear here as players book your pitches.'
              : 'Try selecting All Time or switching to All Managed Pitches.'}
          </p>
        </div>
      ) : (
      <div className={`grid gap-5 sm:gap-6 ${activeTab === 'both' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
        {/* CHART 1: PEAK BOOKING HOURS BREAKDOWN */}
        {(activeTab === 'both' || activeTab === 'hours') && (
          <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Clock size={16} className="text-[#38BDF8]" />
                  <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                    Peak Booking Hours Distribution
                  </h3>
                </div>
                <p className="text-xs text-text-secondary">
                  Booking frequency per hour across standard operating schedule (07:00 – 23:00)
                </p>
              </div>

              <div className="hidden sm:flex items-center gap-2 text-[10px] font-bold">
                <span className="flex items-center gap-1 text-primary-lime">
                  <span className="w-2.5 h-2.5 rounded bg-primary-lime inline-block" /> Prime (18-21h)
                </span>
                <span className="flex items-center gap-1 text-[#38BDF8]">
                  <span className="w-2.5 h-2.5 rounded bg-[#38BDF8] inline-block" /> High (16-17h)
                </span>
                <span className="flex items-center gap-1 text-zinc-500">
                  <span className="w-2.5 h-2.5 rounded bg-zinc-600 inline-block" /> Regular
                </span>
              </div>
            </div>

            {/* Recharts BarChart Container */}
            <div className="w-full h-72 sm:h-80 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hourlyData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" vertical={false} opacity={0.6} />
                  <XAxis
                    dataKey="hour"
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                    interval={1}
                    angle={-30}
                    textAnchor="end"
                  />
                  <YAxis
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={<CustomHourlyTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
                  <Bar dataKey="bookings" radius={[6, 6, 0, 0]}>
                    {hourlyData.map((entry, index) => {
                      let fill = '#3F3F46'; // standard zinc
                      if (entry.isPeak) fill = '#A8FF00'; // primary lime
                      else if (entry.isSemiPeak) fill = '#38BDF8'; // sky blue
                      return <Cell key={`cell-${index}`} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Smart Insight Note below Chart */}
            <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle flex items-start gap-2.5 text-xs text-text-secondary">
              <Flame size={15} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold text-text-primary">Prime Time Pricing Recommendation:</span>
                <p className="text-[11px] leading-relaxed">
                  Demand surges between <strong>18:00 and 21:00</strong>. Consider applying floodlit prime-rate pricing (UGX 140k/hr) during these slots, while offering early-bird discounts for 10:00–14:00 to maximize turf utilization.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CHART 2: MONTHLY REVENUE TRENDS */}
        {(activeTab === 'both' || activeTab === 'revenue') && (
          <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <TrendingUp size={16} className="text-primary-lime" />
                  <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                    Monthly Revenue Trends
                  </h3>
                </div>
                <p className="text-xs text-text-secondary">
                  Gross revenue trajectory and completed booking payouts over the last 6 months
                </p>
              </div>

              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-lime/10 text-primary-lime border border-primary-lime/30">
                MoM {revenueMetrics.momGrowth >= 0 ? `+${revenueMetrics.momGrowth}%` : `${revenueMetrics.momGrowth}%`}
              </span>
            </div>

            {/* Recharts AreaChart Container */}
            <div className="w-full h-72 sm:h-80 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyRevenueData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 20 }}
                >
                  <defs>
                    <linearGradient id="ownerRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#A8FF00" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#A8FF00" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" vertical={false} opacity={0.6} />
                  <XAxis
                    dataKey="name"
                    stroke="#71717A"
                    fontSize={11}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="#71717A"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) => `${(val / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip content={<CustomRevenueTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#A8FF00"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#ownerRevenueGrad)"
                    activeDot={{ r: 6, fill: '#A8FF00', stroke: '#0D0D0D', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Insight Note below Revenue Chart */}
            <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle flex items-start gap-2.5 text-xs text-text-secondary">
              <Award size={15} className="text-primary-lime shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold text-text-primary">
                  Best Revenue Month: {revenueMetrics.bestMonth.name}
                </span>
                <p className="text-[11px] leading-relaxed">
                  Collected <strong className="tabular-nums">{revenueMetrics.bestMonth.formattedRev}</strong> across{' '}
                  <span className="tabular-nums">{revenueMetrics.bestMonth.matches}</span> confirmed matches via direct MTN MoMo, Airtel Money, and venue cash payments.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Facilities Breakdown Matrix if Owner Manages Multiple Pitches */}
      {pitches.length > 1 && (
        <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-text-primary tracking-tight flex items-center gap-2">
              <Layers size={15} className="text-primary-lime" />
              Managed Pitch Performance Comparison
            </h3>
            <span className="text-xs text-text-tertiary">
              {pitches.length} arenas configured
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {pitches.map((pitch, idx) => {
              const pitchBookings = bookings.filter((b) => b.pitchId === pitch.id && b.status !== 'CANCELLED' && b.status !== 'REJECTED');
              const pitchRev = pitchBookings.reduce((sum, b) => sum + getCollectedAmount(b), 0);
              const isSelected = activePitchId === pitch.id;

              return (
                <div
                  key={pitch.id}
                  onClick={() => setActivePitchId(isSelected ? 'ALL' : pitch.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-primary-lime/10 border-primary-lime/50 shadow-sm'
                      : 'bg-surface-raised/60 hover:bg-surface-raised border-border-subtle'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h4 className="text-xs font-bold text-text-primary truncate">
                        {pitch.name}
                      </h4>
                      <p className="text-[11px] text-text-secondary truncate">
                        {pitch.location || 'Kampala, Uganda'}
                      </p>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-surface-card text-text-secondary border border-border-subtle shrink-0">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle/80">
                    <span className="text-text-secondary">Estimated Rev:</span>
                    <span className="font-mono font-bold text-primary-lime">
                      UGX {(pitchRev / 1000).toLocaleString()}k
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs mt-1">
                    <span className="text-text-secondary">Matches:</span>
                    <span className="font-mono text-text-primary font-bold">
                      {pitchBookings.length} matches
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
