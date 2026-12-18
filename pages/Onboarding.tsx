import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { TAB_SPRING } from '../utils/motion';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Calendar,
  Clock,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
  Building2,
  ClipboardCheck,
  Wallet,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import { Logo } from '../components/Logo';

import playerDiscoverImg from '../src/assets/images/onboarding_player_discover_1797459628326.jpg';
import playerCheckoutImg from '../src/assets/images/onboarding_player_checkout_1797459626846.jpg';
import matchPassGateImg from '../src/assets/images/onboarding_match_pass_gate_1797459628680.jpg';
import managerVenueImg from '../src/assets/images/onboarding_manager_venue_1797459628321.jpg';
import managerMatchdayImg from '../src/assets/images/onboarding_manager_matchday_1797459629489.jpg';

type RoleView = 'player' | 'manager';

interface StepConfig {
  id: string;
  shortLabel: string;
  eyebrow: string;
  title: string;
  mobileTitle: string;
  description: string;
  mobileDescription: string;
  image: string;
  imageAlt: string;
  photoCaption: string;
  photoSubcaption: string;
  highlights: string[];
}

const PLAYER_STEPS: StepConfig[] = [
  {
    id: 'discover',
    shortLabel: 'Pick a Pitch',
    eyebrow: 'Step 01 · Live Availability',
    title: 'Find floodlit pitches with real-time open slots',
    mobileTitle: 'Find open Kampala pitches in seconds',
    description:
      'Compare synthetic turfs across Kololo, Bukoto, Bugolobi, and Ntinda. See exact hourly rates, pitch sizes, and open kickoff times without calling around.',
    mobileDescription:
      'Check live hourly slots, verified photos, and exact UGX rates across Kampala without calling around.',
    image: playerDiscoverImg,
    imageAlt: 'Floodlit synthetic grass football pitch in Kampala at twilight with players warming up',
    photoCaption: 'Live turf schedules across Kampala',
    photoSubcaption: 'Verified pitch photos · Exact hourly UGX rates · Zero double bookings',
    highlights: [
      'Filter by 5-a-side, 7-a-side, or full 11-a-side pitches',
      'See open and booked hours before you commit your squad',
      'Save favorite venues and invite teammates in one tap',
    ],
  },
  {
    id: 'deposit',
    shortLabel: 'Pay Deposit',
    eyebrow: 'Step 02 · Direct MoMo Deposit',
    title: 'Send your deposit and upload the screenshot',
    mobileTitle: 'Pay deposit & attach your screenshot',
    description:
      'Pay the venue deposit directly to the Pitch Manager via MTN MoMo (*165#) or Airtel Money (*185#), then attach your confirmation screenshot to lock your slot.',
    mobileDescription:
      'Send your deposit via MTN MoMo or Airtel Money directly to the Pitch Manager and upload your proof.',
    image: playerCheckoutImg,
    imageAlt: 'Football player pitch-side holding a smartphone confirming a booking at twilight',
    photoCaption: 'Simple deposit & screenshot confirmation',
    photoSubcaption: 'MTN MoMo & Airtel Money · Pay balance at the pitch gate',
    highlights: [
      'Transparent deposit breakdown with zero hidden fees',
      'Upload your payment screenshot right inside checkout',
      'Slot stays reserved while the Pitch Manager verifies',
    ],
  },
  {
    id: 'match-pass',
    shortLabel: 'Match Pass',
    eyebrow: 'Step 03 · Gate Check-In',
    title: 'Show your QR Match Pass and walk straight on',
    mobileTitle: 'Show your QR Match Pass at the gate',
    description:
      'Once the Pitch Manager approves your deposit, your scannable QR Match Pass is ready—even offline. Present it at the gate and kick off on time.',
    mobileDescription:
      'Once confirmed, your scannable QR Match Pass unlocks offline in My Bookings for fast entry.',
    image: matchPassGateImg,
    imageAlt: 'Player showing smartphone QR Match Pass to pitch coordinator at a floodlit football arena gate',
    photoCaption: 'Fast, paperless entry at the gate',
    photoSubcaption: 'Unique QR Pass · Works offline · Instant booking proof',
    highlights: [
      'Booking reference code and QR pass saved in My Bookings',
      'Clear balance due shown for quick gate settlement',
      'Direct in-app chat with the Pitch Manager anytime',
    ],
  },
];

const MANAGER_STEPS: StepConfig[] = [
  {
    id: 'setup',
    shortLabel: 'List Venue',
    eyebrow: 'Step 01 · Manager Account',
    title: 'Publish your pitch under your Manager Account',
    mobileTitle: 'List your pitch on your Manager Account',
    description:
      'Create a dedicated Pitch Manager profile, add pitch photos, set your UGX hourly pricing, choose your deposit percentage, and add your direct Mobile Money number.',
    mobileDescription:
      'Set your hourly UGX rates, deposit percentage, and direct Mobile Money payout line in minutes.',
    image: managerVenueImg,
    imageAlt: 'Sports facility manager holding a tablet beside a pristine floodlit synthetic turf pitch at golden hour',
    photoCaption: 'Built for pitch managers & coordinators',
    photoSubcaption: 'Your rates · Your deposit policy · Your Mobile Money number',
    highlights: [
      'List multiple pitches or split 5-a-side / 7-a-side fields',
      'Control peak hours, floodlight rates, and deposit rules',
      'Receive player deposits directly—no funds held in escrow',
    ],
  },
  {
    id: 'verify',
    shortLabel: 'Confirm Slots',
    eyebrow: 'Step 02 · Live Schedule',
    title: 'Verify deposit screenshots and prevent double bookings',
    mobileTitle: 'Verify screenshots & lock slots in one tap',
    description:
      'Every incoming request includes the player’s payment screenshot and reference code. Approve in one tap to lock the slot, or log walk-ins onto the same live board.',
    mobileDescription:
      'Inspect uploaded MTN & Airtel proofs in one tap and log walk-ins so slots never clash.',
    image: managerMatchdayImg,
    imageAlt: 'Modern football turf clubhouse reception desk with tablet and match balls overlooking a floodlit pitch',
    photoCaption: 'One live board for online & walk-in bookings',
    photoSubcaption: '1-tap deposit review · Instant slot lock · Full booking history',
    highlights: [
      'Inspect uploaded MTN/Airtel screenshots from Today’s Board',
      'Add cash walk-in bookings so online players never clash',
      'Message captains directly inside the Manager Hub',
    ],
  },
  {
    id: 'gate',
    shortLabel: 'Gate & Revenue',
    eyebrow: 'Step 03 · Check-In & Revenue',
    title: 'Scan player passes at the gate and track collections',
    mobileTitle: 'Scan Match Passes & track collections',
    description:
      'Verify arriving teams in seconds with Gate Check-In, mark remaining balances paid, and view clean daily and monthly revenue summaries.',
    mobileDescription:
      'Check arriving teams in with QR scan and monitor daily deposits and gate balances cleanly.',
    image: matchPassGateImg,
    imageAlt: 'Pitch coordinator verifying a player QR Match Pass at the entrance of a floodlit football turf',
    photoCaption: 'Smooth gate operations every evening',
    photoSubcaption: 'QR check-in · Balance tracking · Pitch Manager analytics',
    highlights: [
      'Scan QR Match Passes or look up short booking codes',
      'Track confirmed deposits, gate balances, and utilization',
      'Coordinate gate check-ins across your pitch staff',
    ],
  },
];

const DEMO_SLOTS = [
  { time: '6:00 PM', status: 'booked' as const, price: 150000 },
  { time: '7:00 PM', status: 'available' as const, price: 150000 },
  { time: '8:00 PM', status: 'available' as const, price: 180000 },
];

export const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialRole: RoleView =
    searchParams.get('role') === 'owner' || searchParams.get('role') === 'manager'
      ? 'manager'
      : 'player';

  const [roleView, setRoleView] = useState<RoleView>(initialRole);
  const [stepIndex, setStepIndex] = useState(0);
  const [imgError, setImgError] = useState<Record<string, boolean>>({});

  // Interactive preview states
  const [selectedSlot, setSelectedSlot] = useState('7:00 PM');
  const [depositPct, setDepositPct] = useState<25 | 50 | 100>(50);
  const [demoApproved, setDemoApproved] = useState(false);

  const steps = roleView === 'player' ? PLAYER_STEPS : MANAGER_STEPS;
  const currentStep = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;

  useEffect(() => {
    const paramRole = searchParams.get('role');
    if (paramRole === 'owner' || paramRole === 'manager') {
      setRoleView('manager');
      setStepIndex(0);
    } else if (paramRole === 'player') {
      setRoleView('player');
      setStepIndex(0);
    }
  }, [searchParams]);

  const handleRoleSwitch = (nextRole: RoleView) => {
    setRoleView(nextRole);
    setStepIndex(0);
    setDemoApproved(false);
    setSearchParams(nextRole === 'manager' ? { role: 'owner' } : { role: 'player' }, {
      replace: true,
    });
  };

  const handlePrimaryAction = () => {
    if (!isLastStep) {
      setStepIndex((prev) => prev + 1);
      return;
    }
    if (roleView === 'manager') {
      navigate('/auth?mode=signup&role=owner');
    } else {
      navigate('/auth?mode=signup&role=player');
    }
  };

  const renderInteractivePreview = (surface: 'glass' | 'card') => {
    const isGlass = surface === 'glass';
    const wrapperClass = isGlass
      ? 'rounded-2xl border border-white/15 bg-black/50 backdrop-blur-md p-3.5 text-white'
      : 'rounded-2xl border border-border-subtle bg-surface-raised/60 p-4';
    const subTextClass = isGlass ? 'text-white/70' : 'text-text-secondary';
    const mainTextClass = isGlass ? 'text-white' : 'text-text-primary';
    const tileClass = isGlass
      ? 'border-white/15 bg-white/10 text-white'
      : 'border-border-subtle bg-surface-card text-text-primary';
    const dividerClass = isGlass ? 'border-white/15' : 'border-border-subtle';

    if (roleView === 'player' && stepIndex === 0) {
      const activeSlotObj = DEMO_SLOTS.find((s) => s.time === selectedSlot) || DEMO_SLOTS[1];
      return (
        <div className={wrapperClass}>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <p className={`text-[11px] font-semibold ${subTextClass}`}>Try picking a slot</p>
              <p className={`text-xs sm:text-sm font-bold truncate flex items-center gap-1.5 mt-0.5 ${mainTextClass}`}>
                <MapPin className="w-3.5 h-3.5 text-primary-lime shrink-0" />
                Kololo Arena · 7-a-Side
              </p>
            </div>
            <span className={`text-xs font-bold tabular-nums shrink-0 ${mainTextClass}`}>
              UGX {activeSlotObj.price.toLocaleString()}/hr
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_SLOTS.map((slot) => {
              const isBooked = slot.status === 'booked';
              const isSelected = selectedSlot === slot.time;
              return (
                <button
                  key={slot.time}
                  type="button"
                  disabled={isBooked}
                  onClick={() => setSelectedSlot(slot.time)}
                  className={`min-h-[46px] rounded-xl border px-2.5 py-1.5 text-left transition-all ${
                    isBooked
                      ? isGlass
                        ? 'border-white/10 bg-white/5 text-white/35 cursor-not-allowed line-through'
                        : 'border-border-subtle bg-surface-card/40 text-text-secondary/50 cursor-not-allowed line-through'
                      : isSelected
                      ? 'border-primary-lime bg-primary-lime/20 text-white shadow-sm'
                      : `${tileClass} hover:border-primary-lime/50`
                  }`}
                >
                  <div className={`text-xs font-bold tabular-nums ${!isGlass && isSelected ? 'text-text-primary' : ''}`}>
                    {slot.time}
                  </div>
                  <div className={`text-[10px] mt-0.5 ${isBooked ? 'opacity-60' : subTextClass}`}>
                    {isBooked ? 'Booked' : isSelected ? 'Selected' : 'Open'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (roleView === 'player' && stepIndex === 1) {
      const total = 150000;
      const depositNow = Math.round((total * depositPct) / 100);
      const gateBalance = total - depositNow;
      return (
        <div className={wrapperClass}>
          <div className="flex items-center justify-between mb-2.5">
            <p className={`text-[11px] font-semibold ${subTextClass}`}>Deposit preview</p>
            <span className={`text-[11px] ${subTextClass}`}>MTN *165# · Airtel *185#</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-2.5">
            {([25, 50, 100] as const).map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setDepositPct(pct)}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition-colors ${
                  depositPct === pct
                    ? isGlass
                      ? 'border-primary-lime bg-primary-lime/20 text-white'
                      : 'border-primary-lime bg-primary-lime/15 text-text-primary'
                    : `${tileClass}`
                }`}
              >
                {pct === 100 ? 'Full' : `${pct}%`}
              </button>
            ))}
          </div>
          <div className={`grid grid-cols-2 gap-3 pt-2 border-t ${dividerClass}`}>
            <div>
              <p className={`text-[10px] ${subTextClass}`}>Deposit via MoMo</p>
              <p className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 ${mainTextClass}`}>
                UGX {depositNow.toLocaleString()}
              </p>
            </div>
            <div className="text-right">
              <p className={`text-[10px] ${subTextClass}`}>Balance at gate</p>
              <p className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${subTextClass}`}>
                UGX {gateBalance.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (roleView === 'player' && stepIndex === 2) {
      return (
        <div className={`${wrapperClass} flex items-center gap-3.5`}>
          <div className="w-14 h-14 rounded-xl bg-white text-neutral-950 flex items-center justify-center shrink-0 shadow-sm">
            <QrCode className="w-9 h-9" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-primary-lime uppercase tracking-wider">
                Confirmed Pass
              </span>
              <span className={`text-xs font-mono font-bold ${mainTextClass}`}>#PL-8492</span>
            </div>
            <p className={`text-sm font-bold truncate mt-0.5 ${mainTextClass}`}>
              Kololo Arena · Pitch B
            </p>
            <p className={`text-xs mt-0.5 flex items-center gap-2 ${subTextClass}`}>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Tonight
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> 7:00 PM
              </span>
            </p>
          </div>
        </div>
      );
    }

    if (roleView === 'manager' && stepIndex === 0) {
      return (
        <div className={wrapperClass}>
          <p className={`text-[11px] font-semibold mb-2.5 ${subTextClass}`}>
            Configure once on your Manager Account
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className={`rounded-xl border p-2.5 ${tileClass}`}>
              <Building2 className="w-4 h-4 text-primary-lime mb-1" />
              <p className={`text-xs font-bold ${mainTextClass}`}>Pitch Info</p>
              <p className={`text-[10px] mt-0.5 ${subTextClass}`}>Photos & size</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${tileClass}`}>
              <Wallet className="w-4 h-4 text-primary-lime mb-1" />
              <p className={`text-xs font-bold ${mainTextClass}`}>Direct MoMo</p>
              <p className={`text-[10px] mt-0.5 ${subTextClass}`}>Your payout line</p>
            </div>
            <div className={`rounded-xl border p-2.5 ${tileClass}`}>
              <Clock className="w-4 h-4 text-primary-lime mb-1" />
              <p className={`text-xs font-bold ${mainTextClass}`}>Slot Rules</p>
              <p className={`text-[10px] mt-0.5 ${subTextClass}`}>Rates & deposit</p>
            </div>
          </div>
        </div>
      );
    }

    if (roleView === 'manager' && stepIndex === 1) {
      return (
        <div className={wrapperClass}>
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className={`text-[11px] font-semibold ${subTextClass}`}>One-tap proof approval</p>
            <span className={`text-[11px] font-semibold tabular-nums ${mainTextClass}`}>
              UGX 75,000 deposit
            </span>
          </div>
          <div className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 ${tileClass}`}>
            <div className="min-w-0">
              <p className={`text-xs sm:text-sm font-bold truncate ${mainTextClass}`}>
                Kato Ivan · 7:00 PM
              </p>
              <p className={`text-[11px] flex items-center gap-1.5 mt-0.5 ${subTextClass}`}>
                <Upload className="w-3 h-3 text-primary-lime shrink-0" />
                MTN MoMo proof attached
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDemoApproved((prev) => !prev)}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                demoApproved
                  ? 'bg-emerald-600 text-white'
                  : isGlass
                  ? 'bg-primary-lime text-neutral-950'
                  : 'bg-cta-bg text-cta-text hover:opacity-90'
              }`}
            >
              {demoApproved ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Confirmed
                </>
              ) : (
                'Confirm'
              )}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={`${wrapperClass} grid grid-cols-2 gap-2.5`}>
        <div className={`rounded-xl border p-2.5 ${tileClass}`}>
          <div className="flex items-center gap-1.5 text-primary-lime mb-0.5">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Gate Check-In</span>
          </div>
          <p className={`text-base sm:text-lg font-extrabold tabular-nums ${mainTextClass}`}>6 / 6</p>
          <p className={`text-[10px] ${subTextClass}`}>Verified tonight</p>
        </div>
        <div className={`rounded-xl border p-2.5 ${tileClass}`}>
          <div className="flex items-center gap-1.5 text-primary-lime mb-0.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Direct Revenue</span>
          </div>
          <p className={`text-base sm:text-lg font-extrabold tabular-nums ${mainTextClass}`}>UGX 900k</p>
          <p className={`text-[10px] ${subTextClass}`}>Straight to venue</p>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-app-base text-text-primary flex flex-col">
      {/* =================================================================== */}
      {/* MOBILE & TABLET (< lg): Full-Page Background Photo, Clean & Direct  */}
      {/* =================================================================== */}
      <div className="lg:hidden relative min-h-[100dvh] w-full flex flex-col justify-between overflow-hidden bg-neutral-950 text-white">
        {/* Full-Page Background Photography */}
        {!imgError[currentStep.id] ? (
          <img
            key={`mobile-${currentStep.image}`}
            src={currentStep.image}
            alt={currentStep.imageAlt}
            referrerPolicy="no-referrer"
            onError={() =>
              setImgError((prev) => ({ ...prev, [currentStep.id]: true }))
            }
            className="fixed inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
          />
        ) : (
          <div className="fixed inset-0 bg-gradient-to-b from-neutral-900 to-black" />
        )}

        {/* Atmospheric Editorial Scrim: clean top & rich bottom readability, open center */}
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-gradient-to-b from-black/75 via-black/30 to-black/95 pointer-events-none"
        />

        {/* Mobile & Tablet Top Navigation & Role Switch */}
        <header className="relative z-20 w-full max-w-2xl mx-auto px-4 sm:px-6 md:px-8 pt-[max(0.85rem,env(safe-area-inset-top))] md:pt-6 pb-2 space-y-3 md:space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] flex items-center focus:outline-none"
              aria-label="Go to Pitchly home"
            >
              <Logo size={26} showText={true} showTagline={false} variant="dark" />
            </button>

            {/* Compact Glass Role Toggle */}
            <div
              role="tablist"
              aria-label="Choose onboarding role"
              className="flex items-center rounded-full bg-black/50 backdrop-blur-md border border-white/15 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleView === 'player'}
                onClick={() => handleRoleSwitch('player')}
                className={`relative min-h-[34px] px-3 sm:px-4 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  roleView === 'player'
                    ? 'text-neutral-950'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                {roleView === 'player' && (
                  <motion.span
                    layoutId="onboarding-mobile-role-pill"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-primary-lime tab-active-lime-shadow pointer-events-none"
                  />
                )}
                <span className="relative z-10">Players</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleView === 'manager'}
                onClick={() => handleRoleSwitch('manager')}
                className={`relative min-h-[34px] px-3 sm:px-4 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  roleView === 'manager'
                    ? 'text-neutral-950'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                {roleView === 'manager' && (
                  <motion.span
                    layoutId="onboarding-mobile-role-pill"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-primary-lime tab-active-lime-shadow pointer-events-none"
                  />
                )}
                <span className="relative z-10">Managers</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('/auth?mode=login')}
              className="min-h-[44px] px-2 sm:px-3 text-xs sm:text-sm font-bold text-white/90 hover:text-white transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </div>

          {/* Minimalist 3-Segment Story Progress Bar */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5" role="tablist" aria-label="Onboarding progress">
            {steps.map((step, idx) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Step ${idx + 1}: ${step.shortLabel}`}
                className="py-1.5 focus:outline-none cursor-pointer"
              >
                <div className="h-1 md:h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      idx <= stepIndex ? 'w-full bg-primary-lime' : 'w-0'
                    }`}
                  />
                </div>
              </button>
            ))}
          </div>
        </header>

        {/* Open Visual Breathing Room (lets background photo shine cleanly) */}
        <div className="relative z-10 flex-1 min-h-[110px] md:min-h-[180px]" />

        {/* Bottom Direct Content + Thumb-Zone Controls */}
        <section className="relative z-20 w-full max-w-2xl mx-auto px-5 sm:px-6 md:px-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-10 space-y-4 md:space-y-5">
          <div className="space-y-2 md:space-y-2.5">
            <p className="text-[11px] md:text-xs font-extrabold uppercase tracking-[0.16em] text-primary-lime">
              {currentStep.eyebrow}
            </p>
            <h1 className="text-[28px] sm:text-3xl md:text-4xl font-extrabold tracking-tight leading-[1.12] text-white">
              {currentStep.mobileTitle}
            </h1>
            <p className="text-sm md:text-base text-white/85 leading-relaxed max-w-xl">
              {currentStep.mobileDescription}
            </p>
          </div>

          {/* Compact Frosted Interactive Demo */}
          {renderInteractivePreview('glass')}

          {/* Direct Thumb-Zone Action Row */}
          <div className="flex items-center gap-2.5 md:gap-3 pt-1">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => prev - 1)}
                aria-label="Previous step"
                className="min-h-[50px] md:min-h-[54px] min-w-[50px] md:min-w-[54px] rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md text-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/home')}
                className="min-h-[50px] md:min-h-[54px] px-4 md:px-5 rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md text-white/90 text-xs sm:text-sm font-bold active:scale-95 transition-transform cursor-pointer"
              >
                Explore
              </button>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              className="flex-1 min-h-[50px] md:min-h-[54px] px-5 rounded-2xl bg-primary-lime text-neutral-950 text-sm md:text-base font-extrabold active:scale-[0.98] transition-transform flex items-center justify-center gap-2 shadow-lg shadow-black/30 cursor-pointer"
            >
              {isLastStep
                ? roleView === 'manager'
                  ? 'Create Manager Account'
                  : 'Create Player Account'
                : `Next · ${steps[stepIndex + 1].shortLabel}`}
              <ArrowRight className="w-4 h-4 md:w-5 md:h-5" />
            </button>
          </div>
        </section>
      </div>

      {/* =================================================================== */}
      {/* DESKTOP VIEW (lg+): Perfectly Balanced 2-Column Editorial           */}
      {/* =================================================================== */}
      <div className="hidden lg:flex flex-col min-h-screen w-full bg-app-base text-text-primary">
        {/* Clean Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-app-base/90 backdrop-blur-md border-b border-border-subtle">
          <div className="max-w-6xl mx-auto h-full px-6 lg:px-8 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] flex items-center focus:outline-none"
              aria-label="Go to Pitchly home"
            >
              <Logo size={28} showText={true} showTagline={false} />
            </button>

            {/* Centered Role Switcher */}
            <div
              role="tablist"
              aria-label="Choose onboarding track"
              className="flex items-center rounded-xl tab-track-premium p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleView === 'player'}
                onClick={() => handleRoleSwitch('player')}
                className={`relative min-h-[36px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  roleView === 'player'
                    ? 'text-cta-text font-bold'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {roleView === 'player' && (
                  <motion.span
                    layoutId="onboarding-desktop-role-pill"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-cta-bg tab-active-lime-shadow pointer-events-none"
                  />
                )}
                <span className="relative z-10">For Players</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleView === 'manager'}
                onClick={() => handleRoleSwitch('manager')}
                className={`relative min-h-[36px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  roleView === 'manager'
                    ? 'text-cta-text font-bold'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {roleView === 'manager' && (
                  <motion.span
                    layoutId="onboarding-desktop-role-pill"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-cta-bg tab-active-lime-shadow pointer-events-none"
                  />
                )}
                <span className="relative z-10">For Pitch Managers</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('/auth?mode=login')}
              className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </header>

        {/* Centered Stage */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-6 lg:px-8 py-6 lg:py-8 flex flex-col justify-center">
          {/* Aligned 3-Step Chapter Bar */}
          <nav aria-label="Onboarding steps" className="mb-6">
            <div className="grid grid-cols-3 gap-4 lg:gap-6">
              {steps.map((step, idx) => {
                const isActive = idx === stepIndex;
                const isDone = idx < stepIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setStepIndex(idx)}
                    className="group text-left min-h-[44px] flex flex-col justify-center cursor-pointer focus:outline-none"
                  >
                    <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden mb-2">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isActive
                            ? 'w-full bg-primary-lime'
                            : isDone
                            ? 'w-full bg-primary-lime/55'
                            : 'w-0'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-xs font-bold tracking-tight transition-colors ${
                        isActive
                          ? 'text-text-primary'
                          : isDone
                          ? 'text-text-secondary group-hover:text-text-primary'
                          : 'text-text-secondary/60 group-hover:text-text-secondary'
                      }`}
                    >
                      0{idx + 1}. {step.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Perfectly Balanced 2-Column Split (50/50 on Tablet md, 7/5 on Wide xl) */}
          <div className="grid md:grid-cols-12 gap-5 lg:gap-7 items-stretch md:min-h-[540px] lg:min-h-[560px]">
            {/* Left Photography Card */}
            <div className="md:col-span-6 xl:col-span-7 relative rounded-3xl overflow-hidden border border-border-subtle bg-surface-card shadow-sm">
              {!imgError[currentStep.id] ? (
                <img
                  key={`desktop-${currentStep.image}`}
                  src={currentStep.image}
                  alt={currentStep.imageAlt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgError((prev) => ({ ...prev, [currentStep.id]: true }))
                  }
                  className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-raised text-text-secondary p-6 text-center">
                  <ImageIcon className="w-10 h-10 mb-2 opacity-50" />
                  <p className="text-sm font-semibold text-text-primary">
                    {currentStep.photoCaption}
                  </p>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />

              <div className="absolute bottom-0 inset-x-0 p-6 lg:p-8 text-white">
                <p className="text-xs font-bold uppercase tracking-widest text-lime-300 mb-1.5">
                  {roleView === 'manager' ? 'Pitch Manager Guide' : 'Player Guide'} · 0
                  {stepIndex + 1} / 0{steps.length}
                </p>
                <h2 className="text-xl lg:text-2xl font-extrabold tracking-tight leading-snug">
                  {currentStep.photoCaption}
                </h2>
                <p className="text-xs lg:text-sm text-white/80 mt-1">
                  {currentStep.photoSubcaption}
                </p>
              </div>
            </div>

            {/* Right Narrative + Interactive Panel (Exact Matched Height) */}
            <div className="md:col-span-6 xl:col-span-5 rounded-3xl border border-border-subtle bg-surface-card p-6 lg:p-7 flex flex-col justify-between">
              <div className="space-y-4 lg:space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-primary-lime mb-1.5">
                    {currentStep.eyebrow}
                  </p>
                  <h1 className="text-2xl lg:text-[28px] font-extrabold tracking-tight text-text-primary leading-[1.15]">
                    {currentStep.title}
                  </h1>
                  <p className="text-sm text-text-secondary leading-relaxed mt-2.5">
                    {currentStep.description}
                  </p>
                </div>

                {renderInteractivePreview('card')}

                <ul className="space-y-2 pt-0.5">
                  {currentStep.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-xs lg:text-sm text-text-primary"
                    >
                      <span className="mt-0.5 w-4 h-4 lg:w-5 lg:h-5 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <span className="leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Aligned Footer Actions */}
              <div className="pt-5 mt-5 border-t border-border-subtle space-y-3">
                <div className="flex items-center gap-2.5">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setStepIndex((prev) => prev - 1)}
                      className="min-h-[48px] px-4 rounded-xl border border-border-subtle bg-surface-raised text-text-primary text-sm font-semibold hover:bg-surface-card transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-cta-bg text-cta-text text-sm font-bold hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLastStep ? (
                      <>
                        <Sparkles className="w-4 h-4" />
                        {roleView === 'manager'
                          ? 'Create Manager Account'
                          : 'Create Player Account'}
                      </>
                    ) : (
                      <>
                        Continue
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
                  <button
                    type="button"
                    onClick={() => navigate('/home')}
                    className="hover:text-text-primary transition-colors py-1 cursor-pointer"
                  >
                    Explore pitches first
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleRoleSwitch(roleView === 'player' ? 'manager' : 'player')
                    }
                    className="font-semibold text-text-primary hover:underline py-1 flex items-center gap-1 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    {roleView === 'player'
                      ? 'Switch to Pitch Managers'
                      : 'Switch to Players'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Onboarding;
