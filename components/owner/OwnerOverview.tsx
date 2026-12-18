import React, { useEffect, useState } from 'react';
import { 
  Calendar, 
  DollarSign, 
  Clock, 
  Plus, 
  Loader2, 
  Building2, 
  Lock, 
  Unlock, 
  Activity, 
  Wrench, 
  ChevronRight, 
  TrendingUp, 
  Phone, 
  ShieldCheck, 
  CalendarDays, 
  CheckCircle2, 
  AlertCircle,
  Sparkles,
  Smartphone,
  Users,
  ArrowRight,
  Compass,
  Layers,
  Zap,
  HelpCircle,
  Check,
  X,
  Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { pitchService } from '../../services/pitchService';
import { bookingService, PENDING_BOOKING_EXPIRATION_MINUTES } from '../../services/bookingService';
import { useUser } from '../../context/UserContext';
import { useInteractiveWalkthrough } from '../../context/InteractiveWalkthroughContext';
import { Pitch, SlotAvailability } from '../../types/firebase';
import { PitchStatus } from '../../types';
import { getCollectedAmount } from '../../utils/revenue';
import { WeeklyOccupancyHeatmap } from './WeeklyOccupancyHeatmap';
import { OwnerAnalyticsDashboard } from './OwnerAnalyticsDashboard';

interface BentoKpiProps {
  id: string;
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<any>;
  accentColor: string;
  badgeText?: string;
  badgeBg?: string;
  onClick?: () => void;
}

const BentoKpiCard: React.FC<BentoKpiProps> = ({
  id,
  title,
  value,
  subtitle,
  icon: Icon,
  accentColor,
  badgeText,
  badgeBg = 'bg-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/30',
  onClick
}) => (
  <div 
    id={id} 
    onClick={onClick}
    className={`bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle flex flex-col justify-between hover:border-border-prominent transition-all group shadow-xs ${
      onClick ? 'cursor-pointer active:scale-[0.98]' : ''
    }`}
  >
    <div className="flex items-center justify-between mb-3.5">
      <span className="text-xs font-bold text-text-secondary uppercase tracking-wider">
        {title}
      </span>
      <div className={`w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center ${accentColor} transition-transform group-hover:scale-105`}>
        <Icon size={18} />
      </div>
    </div>
    
    <div className="space-y-1">
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="text-2xl font-extrabold text-text-primary tracking-tight font-display">
          {value}
        </span>
        {badgeText && (
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${badgeBg}`}>
            {badgeText}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="text-xs text-text-secondary font-medium truncate">
          {subtitle}
        </p>
      )}
    </div>
  </div>
);

export const OwnerOverview: React.FC = () => {
  const { user, userProfile, loading: authLoading } = useUser();
  const { openWalkthrough } = useInteractiveWalkthrough();
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const navigate = useNavigate();

  const [selectedPitchId, setSelectedPitchId] = useState<string>('');

  useEffect(() => {
    if (authLoading) return;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const uId = userProfile?.id || user?.uid;
        if (!uId) {
          setLoading(false);
          return;
        }

        const [realPitches, realBookings] = await Promise.all([
          pitchService.listByOwnerStrict(uId),
          bookingService.listByOwner(uId)
        ]);

        setPitches(realPitches);
        setBookings(realBookings);

        if (realPitches.length > 0 && !selectedPitchId) {
          setSelectedPitchId(realPitches[0].id);
        }
        setLoading(false);
      } catch (e) {
        console.error('Dashboard load error:', e);
        setLoadError('We could not load your facility reports. Please check your connection and try again.');
        setLoading(false);
      }
    };
    load();
  }, [user, userProfile, authLoading, retryKey]);

  if (loading) {
    return (
      <div className="space-y-4 md:space-y-6 w-full overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-surface-card rounded-2xl p-4 border border-border-subtle h-28 shimmer-effect space-y-3">
              <div className="flex justify-between items-center">
                <div className="h-3 w-20 rounded bg-surface-raised" />
                <div className="w-8 h-8 rounded-xl bg-surface-raised" />
              </div>
              <div className="h-6 w-28 rounded-md bg-surface-raised" />
              <div className="h-2.5 w-36 rounded bg-surface-raised" />
            </div>
          ))}
        </div>
        <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle h-72 shimmer-effect space-y-4">
          <div className="flex justify-between items-center">
            <div className="h-4 w-36 rounded bg-surface-raised" />
            <div className="h-8 w-24 rounded-xl bg-surface-raised" />
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2">
            {[1, 2, 3, 4, 5, 6].map(s => (
              <div key={s} className="h-16 rounded-xl bg-surface-raised" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto bg-surface-card border border-border-subtle rounded-2xl p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center">
          <AlertCircle size={24} />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-text-primary">
            Could not load reports
          </h2>
          <p className="text-sm text-text-secondary">
            {loadError}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRetryKey((k) => k + 1)}
          className="px-5 py-2.5 min-h-[44px] bg-primary-lime hover:bg-[#96E600] text-accent-text font-extrabold text-sm rounded-xl transition-all cursor-pointer active:scale-95"
        >
          Try again
        </button>
      </div>
    );
  }

  // Empty state when owner has zero pitches: Facility Setup Hub
  if (pitches.length === 0) {
    return (
      <div id="owner-onboarding-hub" className="space-y-6 sm:space-y-8 animate-fadeIn max-w-7xl mx-auto">
        {/* Hero Welcome Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-surface-card border border-border-subtle p-6 sm:p-8 lg:p-10 shadow-lg">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-surface-raised text-text-secondary border border-border-subtle tracking-wide uppercase">
                  <Building2 size={13} strokeWidth={2.5} />
                  Set up your pitch
                </span>
              </div>

              <h1 id="onboarding-hero-title" className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-text-primary tracking-tight leading-tight">
                Welcome to Pitchly for Pitch Managers
              </h1>

              <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                List your pitch so players can find it, book a time, and pay a deposit. Players pay your Mobile Money number directly. You review their proof and confirm bookings from your Operations Desk.
              </p>
            </div>

            {/* Direct Action Hub */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 lg:w-72">
              <button
                id="btn-onboarding-add-pitch"
                type="button"
                onClick={() => navigate('/owner/add-pitch')}
                className="w-full min-h-[44px] px-5 py-3.5 bg-cta-bg hover:bg-cta-bg-hover text-cta-text font-extrabold uppercase tracking-wider text-xs rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <Plus size={16} strokeWidth={2.5} />
                <span>Add your pitch</span>
              </button>

              <button
                id="btn-onboarding-walkthrough"
                type="button"
                onClick={() => openWalkthrough()}
                className="w-full min-h-[44px] px-4 py-2.5 text-xs font-bold text-text-secondary hover:text-text-primary flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Compass size={14} className="text-text-secondary" />
                <span>How it works</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3-Step Setup Roadmap */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 id="heading-setup-roadmap" className="text-lg sm:text-xl font-extrabold text-text-primary tracking-tight scroll-mt-24">
                3 steps to get your pitch live
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary">
                Complete these three steps in the Add Pitch form to submit your pitch for review.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Step 1 */}
            <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle transition-all flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary">
                    <Building2 size={20} />
                  </div>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-surface-raised text-text-secondary border border-border-subtle">
                    Step 1
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-primary">
                    Add your pitch details
                  </h3>
                  <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                    Upload a cover photo, pin your location on the map, and set your match formats and opening and closing hours.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/owner/add-pitch')}
                className="w-full min-h-[44px] py-2.5 px-3 bg-surface-raised hover:bg-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-between border border-border-subtle transition-all cursor-pointer"
              >
                <span>Add your pitch</span>
                <ArrowRight size={14} className="text-text-secondary" />
              </button>
            </div>

            {/* Step 2 */}
            <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle transition-all flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary">
                    <Clock size={20} />
                  </div>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-surface-raised text-text-secondary border border-border-subtle">
                    Step 2
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-primary">
                    Set your rates and deposit
                  </h3>
                  <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                    Set your hourly rate in UGX and the deposit percentage you require (10% to 100%).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/owner/add-pitch')}
                className="w-full min-h-[44px] py-2.5 px-3 bg-surface-raised hover:bg-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-between border border-border-subtle transition-all cursor-pointer"
              >
                <span>Set rates and deposit</span>
                <ArrowRight size={14} className="text-text-secondary" />
              </button>
            </div>

            {/* Step 3 */}
            <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle transition-all flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-status-success-tint border border-status-success/30 flex items-center justify-center text-status-success">
                    <Smartphone size={20} />
                  </div>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-status-success-tint text-status-success border border-status-success/30">
                    Step 3
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-primary">
                    Add your Mobile Money number
                  </h3>
                  <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                    Enter the Mobile Money number players pay and the name it is registered under in the Add Pitch form.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/owner/add-pitch')}
                className="w-full min-h-[44px] py-2.5 px-3 bg-surface-raised hover:bg-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-between border border-border-subtle transition-all cursor-pointer"
              >
                <span>Add Mobile Money details</span>
                <ArrowRight size={14} className="text-text-secondary" />
              </button>
            </div>
          </div>
        </div>

        {/* Key Owner Capabilities */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle space-y-2">
            <div className="w-8 h-8 rounded-lg bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary mb-3">
              <ShieldCheck size={18} />
            </div>
            <h4 className="text-sm font-bold text-text-primary">
              Anti-double booking holds
            </h4>
            <p className="text-xs text-text-secondary leading-relaxed">
              When a player opens checkout, their slot is held for {PENDING_BOOKING_EXPIRATION_MINUTES} minutes while they submit payment, helping prevent double bookings.
            </p>
          </div>

          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle space-y-2">
            <div className="w-8 h-8 rounded-lg bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary mb-3">
              <Wrench size={18} />
            </div>
            <h4 className="text-sm font-bold text-text-primary">
              Walk-ins and closed slots
            </h4>
            <p className="text-xs text-text-secondary leading-relaxed">
              Tap any free hour on Today to record a walk-in or phone booking, or close the slot so players cannot book it.
            </p>
          </div>

          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle space-y-2">
            <div className="w-8 h-8 rounded-lg bg-status-success-tint border border-status-success/30 flex items-center justify-center text-status-success mb-3">
              <CheckCircle2 size={18} />
            </div>
            <h4 className="text-sm font-bold text-text-primary">
              You confirm payments
            </h4>
            <p className="text-xs text-text-secondary leading-relaxed">
              When a player sends payment proof, review it and confirm the booking from Today.
            </p>
          </div>
        </div>

        {/* Support Footer */}
        <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center text-text-secondary shrink-0">
              <Phone size={18} />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-text-primary">
                Questions? Open Support.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/support')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-surface-raised hover:bg-border-subtle text-text-primary border border-border-subtle text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <HelpCircle size={13} />
              <span>Manager FAQ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // KPI Calculations
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const activeBookings = bookings.filter(b => 
    b.status !== 'CANCELLED' && 
    b.status?.toUpperCase() !== 'CANCELLED' && 
    b.status !== 'REJECTED' && 
    b.status?.toUpperCase() !== 'REJECTED'
  );

  const todaysBookings = activeBookings.filter(b => b.date === todayStr);
  const todaysBookingsCount = todaysBookings.length;

  const revenueThisMonth = activeBookings
    .filter((b) => Boolean(b.date && b.date.startsWith(currentYearMonth)))
    .reduce((sum, b) => sum + getCollectedAmount(b), 0);

  const activePitches = pitches.filter((p) => p.status === PitchStatus.ACTIVE);
  const activePitchesCount = activePitches.length;
  const awaitingApprovalCount = pitches.filter(
    (p) =>
      p.status === PitchStatus.PENDING_APPROVAL ||
      p.status === PitchStatus.PENDING_INSPECTION
  ).length;

  // Pitch Utilization Calculation
  const totalOperatingSlotsToday = activePitches.reduce((sum, p) => {
    if (!p.openingHour || !p.closingHour) return sum;
    const openH = parseInt(p.openingHour.split(':')[0], 10);
    const closeH = parseInt(p.closingHour.split(':')[0], 10);
    if (!isNaN(openH) && !isNaN(closeH) && closeH > openH) {
      return sum + (closeH - openH);
    }
    return sum;
  }, 0);
  const pitchUtilizationRate = totalOperatingSlotsToday > 0
    ? Math.min(100, Math.round((todaysBookingsCount / totalOperatingSlotsToday) * 100))
    : 0;

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn font-sans w-full">
      {/* Top Banner with Quick Context */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5">
        <div className="space-y-1">
          <h1 id="heading-facility-overview" className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight scroll-mt-24">
            Facility Overview
          </h1>
          <p className="text-xs text-text-secondary">
            {activePitchesCount} active {activePitchesCount === 1 ? 'pitch' : 'pitches'} · Kampala, Uganda
            {awaitingApprovalCount > 0 ? ` · ${awaitingApprovalCount} awaiting approval` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-2 sm:pt-0">
          <button
            type="button"
            onClick={() => navigate('/owner?tab=Desk')}
            className="flex-1 sm:flex-initial min-h-[42px] px-3.5 py-2 bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
          >
            Operations Desk
          </button>
          <button
            type="button"
            onClick={() => navigate('/owner/add-pitch')}
            className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 bg-primary-lime hover:bg-[#96E600] text-accent-text font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus size={15} strokeWidth={2.5} />
            <span>Add Pitch</span>
          </button>
        </div>
      </div>

      {/* KPI Bento Grid: Stacks gracefully on mobile (1 col), tablet (2 col), desktop (4 col) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <BentoKpiCard
          id="kpi-todays-bookings"
          title="Today's Matches"
          value={todaysBookingsCount}
          subtitle={`${todaysBookings.filter(b => b.status === 'CONFIRMED').length} confirmed`}
          icon={Calendar}
          accentColor="text-[#38BDF8]"
          badgeText="Live"
          badgeBg="bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30"
          onClick={() => navigate('/owner?tab=Bookings')}
        />

        <BentoKpiCard
          id="kpi-revenue"
          title="Monthly Revenue"
          value={`UGX ${(revenueThisMonth / 1000).toFixed(0)}k`}
          subtitle={`UGX ${revenueThisMonth.toLocaleString()} gross`}
          icon={DollarSign}
          accentColor="text-primary-lime"
          badgeText="UGX"
          badgeBg="bg-primary-lime/10 text-primary-lime border-primary-lime/30"
          onClick={() => navigate('/owner?tab=Finances')}
        />

        <BentoKpiCard
          id="kpi-utilization"
          title="Pitch Utilization"
          value={totalOperatingSlotsToday > 0 ? `${pitchUtilizationRate}%` : "—"}
          subtitle={`${todaysBookingsCount} of ${totalOperatingSlotsToday} slots`}
          icon={Activity}
          accentColor="text-[#A78BFA]"
          badgeText={totalOperatingSlotsToday > 0 ? (pitchUtilizationRate > 50 ? "High" : "Normal") : "—"}
          badgeBg="bg-[#A78BFA]/10 text-[#A78BFA] border-[#A78BFA]/30"
        />

        <BentoKpiCard
          id="kpi-facilities"
          title="Active Grounds"
          value={activePitchesCount}
          subtitle={awaitingApprovalCount > 0 ? `${awaitingApprovalCount} awaiting approval` : 'Managed turf arenas'}
          icon={Building2}
          accentColor="text-[#FACC15]"
          badgeText="Active"
          badgeBg="bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30"
          onClick={() => navigate('/owner/pitches')}
        />
      </div>

      {/* Weekly Occupancy Heatmap Grid */}
      <WeeklyOccupancyHeatmap pitches={pitches} bookings={bookings} />

      {/* Visual Analytics Telemetry Dashboard (Peak Hours & Revenue Trends) */}
      <OwnerAnalyticsDashboard
        pitches={pitches}
        bookings={bookings}
        selectedPitchId={selectedPitchId}
        onSelectPitch={setSelectedPitchId}
      />

      {/* Unified Operations Desk Callout (replaces duplicate slot grid) */}
      <div
        id="live-slot-control-section"
        className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4 scroll-mt-24"
      >
        <div className="space-y-1">
          <h2 id="heading-live-slot-control" className="text-base font-extrabold text-text-primary tracking-tight scroll-mt-24">
            Live Slot Availability &amp; Approvals
          </h2>
          <p className="text-xs text-text-secondary max-w-xl">
            Manage open slots, walk-ins, maintenance locks, and pending booking decisions side by side on your Operations Desk.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/owner?tab=Desk')}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <span>Open Operations Desk</span>
          <ArrowRight size={14} />
        </button>
      </div>

      {/* Today's Match Queue */}
      <div id="todays-matches-section" className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle space-y-4 shadow-sm scroll-mt-24">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays size={18} className="text-primary-lime" />
            <h2 id="heading-todays-matches" className="text-base sm:text-lg font-bold text-text-primary tracking-tight scroll-mt-24">
              Today's Scheduled Matches
            </h2>
          </div>
          <button
            onClick={() => navigate('/owner?tab=Bookings')}
            className="text-xs font-bold text-primary-lime hover:underline flex items-center gap-1"
          >
            <span>View All ({todaysBookings.length})</span>
            <ChevronRight size={14} />
          </button>
        </div>

        {todaysBookings.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {todaysBookings.slice(0, 6).map((b) => (
              <div 
                key={b.id} 
                className="flex items-center justify-between p-3.5 bg-surface-raised rounded-xl border border-border-subtle hover:border-border-prominent transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-surface-card border border-border-subtle flex items-center justify-center text-primary-lime shrink-0">
                    <Clock size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-text-primary truncate">
                      {b.userName || b.playerName || 'Player Match'}
                    </p>
                    <p className="text-xs text-text-secondary truncate">
                      {b.time} · {pitches.find(p => p.id === b.pitchId)?.name || 'Main Turf'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold border uppercase tracking-wider ${
                    b.status === 'CONFIRMED' || b.status === 'CHECKED_IN'
                      ? 'bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30' 
                      : 'bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30'
                  }`}>
                    {b.status}
                  </span>
                  {b.userPhone && (
                    <a
                      href={`tel:${b.userPhone}`}
                      className="w-8 h-8 rounded-lg bg-surface-card border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary"
                      title="Call Player"
                    >
                      <Phone size={13} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center bg-surface-raised rounded-xl border border-border-subtle text-xs text-text-secondary">
            No player bookings scheduled for today yet.
          </div>
        )}
      </div>

    </div>
  );
};
