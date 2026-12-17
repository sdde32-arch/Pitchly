import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  ArrowRight,
  ArrowLeft,
  Check,
  Compass,
  Image as ImageIcon,
} from 'lucide-react';
import { useUser } from '../../context/UserContext';
import { useInteractiveWalkthrough } from '../../context/InteractiveWalkthroughContext';

import playerDiscoverImg from '../../src/assets/images/onboarding_player_discover_1797459628326.jpg';
import playerCheckoutImg from '../../src/assets/images/onboarding_player_checkout_1797459626846.jpg';
import matchPassGateImg from '../../src/assets/images/onboarding_match_pass_gate_1797459628680.jpg';
import managerVenueImg from '../../src/assets/images/onboarding_manager_venue_1797459628321.jpg';
import managerMatchdayImg from '../../src/assets/images/onboarding_manager_matchday_1797459629489.jpg';

interface RoleOnboardingProps {
  forceOpen?: boolean;
  onComplete?: () => void;
  onClose?: () => void;
}

interface SlideItem {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  image: string;
  imageAlt: string;
  caption: string;
  points: string[];
  callout: string;
  primaryCtaLabel?: string;
  primaryCtaRoute?: string;
}

const PLAYER_SLIDES: SlideItem[] = [
  {
    id: 'player-discover',
    eyebrow: 'Welcome Player · 01 of 03',
    title: 'Discover Kampala pitches with live open slots',
    summary:
      'Browse floodlit synthetic pitches across Kampala, compare hourly UGX rates, and pick an exact kickoff hour without calling around.',
    image: playerDiscoverImg,
    imageAlt: 'Floodlit Kampala synthetic grass football pitch at dusk with players warming up',
    caption: 'Real-time availability · Verified pitch photos',
    points: [
      'Filter by neighborhood, turf size, and open evening slots',
      'See upfront hourly rates and venue deposit requirements',
      'Save favorite venues for fast weekly squad bookings',
    ],
    callout: 'Tip: Check the live calendar on any pitch page to see open vs. booked hours instantly.',
  },
  {
    id: 'player-deposit',
    eyebrow: 'Simple Checkout · 02 of 03',
    title: 'Send your deposit and attach your screenshot',
    summary:
      'Pay the booking deposit directly to the Pitch Manager via MTN MoMo (*165#) or Airtel Money (*185#), then upload your screenshot inside checkout.',
    image: playerCheckoutImg,
    imageAlt: 'Football player holding a smartphone pitch-side confirming a mobile money deposit',
    caption: 'Direct deposit · Screenshot confirmation',
    points: [
      'Deposit goes straight to the Pitch Manager’s Mobile Money line',
      'Your time slot is held while your screenshot is verified',
      'Pay any remaining balance at the pitch gate before kickoff',
    ],
    callout: 'Include your booking reference in the Mobile Money reason for faster approval.',
  },
  {
    id: 'player-pass',
    eyebrow: 'Matchday Ready · 03 of 03',
    title: 'Walk straight onto the pitch with your Match Pass',
    summary:
      'As soon as the Pitch Manager confirms your deposit, your scannable QR Match Pass appears in My Bookings—ready at the gate even offline.',
    image: matchPassGateImg,
    imageAlt: 'Player presenting a QR Match Pass on a smartphone to a pitch coordinator at the arena gate',
    caption: 'Offline QR Match Pass · Fast gate entry',
    points: [
      'Show your QR code or 6-character booking code at arrival',
      'Chat directly with the Pitch Manager from your booking card',
      'Leave a verified turf review after full-time',
    ],
    callout: 'You can replay this guide or launch the interactive tour anytime from Settings.',
    primaryCtaLabel: 'Explore Pitches',
    primaryCtaRoute: '/home',
  },
];

const MANAGER_SLIDES: SlideItem[] = [
  {
    id: 'manager-setup',
    eyebrow: 'Pitch Manager Account · 01 of 03',
    title: 'Set up your pitch and direct Mobile Money payout',
    summary:
      'Your Manager Account puts your turf in front of Kampala captains. Add venue photos, hourly rates, deposit percentage, and the Mobile Money number players pay directly.',
    image: managerVenueImg,
    imageAlt: 'East African sports facility manager standing beside a synthetic football pitch holding a tablet',
    caption: 'Manager Hub · Full control over rates & slots',
    points: [
      'Add one or multiple pitches under your Manager Account',
      'Define peak/off-peak UGX rates and your deposit policy',
      'Players send deposits straight to your MTN or Airtel number',
    ],
    callout: 'Start by adding your first pitch and completing your Business Settings payout number.',
  },
  {
    id: 'manager-confirm',
    eyebrow: 'Daily Operations · 02 of 03',
    title: 'Confirm deposit screenshots and stop double bookings',
    summary:
      'Review every incoming booking request with its uploaded deposit screenshot from Today’s Board. Approve in one tap and log walk-in bookings on the same live calendar.',
    image: managerMatchdayImg,
    imageAlt: 'Modern turf clubhouse reception counter overlooking an illuminated synthetic football pitch',
    caption: 'Today’s Board · Online & walk-in schedule in sync',
    points: [
      'Tap any pending deposit to inspect the player’s payment screenshot',
      'Confirm or decline with a clear note—the slot updates immediately',
      'Record cash walk-ins so online players see real-time availability',
    ],
    callout: 'Every confirmed booking automatically generates a verifiable QR Match Pass.',
  },
  {
    id: 'manager-gate',
    eyebrow: 'Gate & Revenue · 03 of 03',
    title: 'Scan Match Passes at the gate and track collections',
    summary:
      'Use Gate Check-In to scan arriving players, mark remaining gate balances collected, and track your venue’s daily and monthly revenue from Finance.',
    image: matchPassGateImg,
    imageAlt: 'Pitch coordinator checking a player smartphone Match Pass at the football facility entrance',
    caption: 'QR Gate Check-In · Clear revenue tracking',
    points: [
      'Scan player QR passes or search by short booking reference code',
      'Track deposits received vs. balances due at the pitch',
      'Chat with team captains right inside your Manager Inbox',
    ],
    callout: 'Open Manager Guide inside your dashboard anytime for quick operational lessons.',
    primaryCtaLabel: 'Add My First Pitch',
    primaryCtaRoute: '/owner/add-pitch',
  },
];

const ADMIN_SLIDES: SlideItem[] = [
  {
    id: 'admin-overview',
    eyebrow: 'Admin Console · 01 of 03',
    title: 'Oversee Pitchly venues and marketplace health',
    summary:
      'Monitor active Pitch Managers, published Kampala turfs, booking volume, and open support reports from a unified operations workspace.',
    image: managerVenueImg,
    imageAlt: 'Sports facility manager overlooking a floodlit synthetic turf pitch',
    caption: 'Platform Overview · Live operational visibility',
    points: [
      'Review newly submitted pitches before they go live',
      'Verify Pitch Manager accounts and business details',
      'Track marketplace booking activity across all neighborhoods',
    ],
    callout: 'Switch cleanly between the main app and the Admin Console from the navigation bar.',
  },
  {
    id: 'admin-managers',
    eyebrow: 'Approvals · 02 of 03',
    title: 'Verify Pitch Managers and review venue listings',
    summary:
      'Ensure every listed venue has accurate location details, real turf photos, and a verified Pitch Manager account before players book.',
    image: managerMatchdayImg,
    imageAlt: 'Football turf clubhouse desk overlooking a floodlit synthetic pitch',
    caption: 'Quality Control · Trusted Kampala venues',
    points: [
      'Approve or request updates on pending pitch submissions',
      'Audit Pitch Manager verification badges and payout setups',
      'Keep venue listings accurate and trustworthy for captains',
    ],
    callout: 'All approval actions take effect immediately across the player discovery feed.',
  },
  {
    id: 'admin-support',
    eyebrow: 'Trust & Safety · 03 of 03',
    title: 'Resolve disputes and support tickets quickly',
    summary:
      'Inspect reported deposit screenshots, booking timelines, and user reports to protect both players and Pitch Managers.',
    image: matchPassGateImg,
    imageAlt: 'Player and pitch coordinator completing a smooth check-in at a floodlit football gate',
    caption: 'Dispute Resolution · Protected community',
    points: [
      'Review flagged deposit proofs and refund requests',
      'Respond to player and Pitch Manager support tickets',
      'Maintain high booking completion rates across Pitchly',
    ],
    callout: 'You are ready to manage Pitchly operations.',
    primaryCtaLabel: 'Open Admin Console',
    primaryCtaRoute: '/admin',
  },
];

export const RoleOnboarding: React.FC<RoleOnboardingProps> = ({
  forceOpen = false,
  onComplete,
  onClose,
}) => {
  const { user, userProfile, loading, isOwner, isAdmin, updateProfile } = useUser();
  const { startWalkthrough } = useInteractiveWalkthrough();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const isExplicitReplay = forceOpen || Boolean(onComplete);

  useEffect(() => {
    if (isExplicitReplay) {
      setStep(0);
      setDismissedLocally(false);
    }
  }, [isExplicitReplay]);

  const shouldShow =
    isExplicitReplay ||
    (!loading &&
      Boolean(user) &&
      Boolean(userProfile) &&
      userProfile?.hasCompletedOnboarding === false &&
      !dismissedLocally);

  if (!shouldShow || !user) return null;

  const slides = isAdmin ? ADMIN_SLIDES : isOwner ? MANAGER_SLIDES : PLAYER_SLIDES;
  const current = slides[step] || slides[0];
  const isLast = step === slides.length - 1;

  const markCompleted = async () => {
    setDismissedLocally(true);
    try {
      if (userProfile?.hasCompletedOnboarding !== true) {
        await updateProfile({
          hasCompletedOnboarding: true,
          onboardingCompletedAt: new Date().toISOString(),
        });
      }
    } catch {
      // Non-blocking persistence
    }
  };

  const handleFinish = async (targetRoute?: string) => {
    await markCompleted();
    if (onComplete) onComplete();
    if (onClose) onClose();
    if (targetRoute) {
      navigate(targetRoute);
    }
  };

  const handleStartTour = async () => {
    await markCompleted();
    if (onComplete) onComplete();
    if (onClose) onClose();
    startWalkthrough();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center lg:bg-black/75 lg:backdrop-blur-sm lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-onboarding-title"
    >
      {/* =================================================================== */}
      {/* MOBILE & TABLET (< lg): Full-Page Background Photo, Clean & Direct  */}
      {/* =================================================================== */}
      <div className="lg:hidden relative w-full h-[100dvh] flex flex-col justify-between overflow-hidden bg-neutral-950 text-white">
        {!imgErrors[current.id] ? (
          <img
            key={`role-mobile-${current.image}`}
            src={current.image}
            alt={current.imageAlt}
            referrerPolicy="no-referrer"
            onError={() => setImgErrors((prev) => ({ ...prev, [current.id]: true }))}
            className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-neutral-900 to-black" />
        )}

        {/* Editorial Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/30 to-black/95 pointer-events-none"
        />

        {/* Top Progress + Close */}
        <div className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-6 md:px-8 pt-[max(1rem,env(safe-area-inset-top))] md:pt-6 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 grid grid-cols-3 gap-1.5 sm:gap-2.5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(idx)}
                  aria-label={`Go to step ${idx + 1}`}
                  className="py-2 focus:outline-none cursor-pointer"
                >
                  <div className="h-1 md:h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        idx <= step ? 'w-full bg-primary-lime' : 'w-0'
                      }`}
                    />
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleFinish()}
              aria-label="Close welcome guide"
              className="min-h-[44px] min-w-[44px] rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Breathing Space for Full-Bleed Photo */}
        <div className="relative z-10 flex-1 min-h-[120px] md:min-h-[180px]" />

        {/* Bottom Direct Narrative + Thumb-Zone Controls */}
        <div className="relative z-10 w-full max-w-2xl mx-auto px-5 sm:px-6 md:px-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-10 space-y-4 md:space-y-5">
          <div className="space-y-2 md:space-y-2.5">
            <p className="text-[11px] md:text-xs font-extrabold uppercase tracking-[0.16em] text-primary-lime">
              {current.eyebrow}
            </p>
            <h2
              id="role-onboarding-title"
              className="text-[26px] sm:text-3xl md:text-4xl font-extrabold tracking-tight leading-[1.14] text-white"
            >
              {current.title}
            </h2>
            <p className="text-sm md:text-base text-white/85 leading-relaxed max-w-xl">
              {current.summary}
            </p>
          </div>

          <ul className="space-y-2 md:space-y-2.5">
            {current.points.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2.5 text-xs sm:text-sm md:text-base text-white/95"
              >
                <span className="mt-0.5 w-4 h-4 md:w-5 md:h-5 rounded-full bg-primary-lime/20 text-primary-lime flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
                <span className="leading-snug">{point}</span>
              </li>
            ))}
          </ul>

          {/* Action Row */}
          <div className="flex items-center gap-2.5 md:gap-3 pt-1">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                aria-label="Previous step"
                className="min-h-[50px] md:min-h-[54px] min-w-[50px] md:min-w-[54px] rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md text-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleFinish()}
                className="min-h-[50px] md:min-h-[54px] px-4 md:px-5 rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md text-white/90 text-xs sm:text-sm font-bold active:scale-95 transition-transform cursor-pointer"
              >
                Skip
              </button>
            )}

            {isLast && !isAdmin && (
              <button
                type="button"
                onClick={handleStartTour}
                aria-label="Start interactive tour"
                className="min-h-[50px] md:min-h-[54px] px-3.5 md:px-4 rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
              >
                <Compass className="w-4 h-4 text-primary-lime" />
                Tour
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  handleFinish(current.primaryCtaRoute);
                } else {
                  setStep((s) => s + 1);
                }
              }}
              className="flex-1 min-h-[50px] md:min-h-[54px] px-5 rounded-2xl bg-primary-lime text-neutral-950 text-sm md:text-base font-extrabold active:scale-[0.98] transition-transform flex items-center justify-center gap-2 shadow-lg shadow-black/30 cursor-pointer"
            >
              {isLast ? current.primaryCtaLabel || 'Get Started' : 'Next Step'}
              <ArrowRight className="w-4 h-4 md:w-5 md:h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* DESKTOP (lg+): Balanced 2-Column Split Modal                        */}
      {/* =================================================================== */}
      <div className="hidden lg:grid lg:grid-cols-12 w-full max-w-4xl min-h-[500px] max-h-[90vh] rounded-3xl bg-surface-card border border-border-subtle shadow-2xl overflow-hidden">
        {/* Left Visual Column (Full-Height Editorial Photo) */}
        <div className="lg:col-span-5 relative bg-surface-raised overflow-hidden">
          {!imgErrors[current.id] ? (
            <img
              key={`role-desktop-${current.image}`}
              src={current.image}
              alt={current.imageAlt}
              referrerPolicy="no-referrer"
              onError={() => setImgErrors((prev) => ({ ...prev, [current.id]: true }))}
              className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-text-secondary p-6 text-center">
              <ImageIcon className="w-8 h-8 mb-2 opacity-60" />
              <p className="text-xs font-semibold">{current.caption}</p>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15 pointer-events-none" />

          <div className="absolute bottom-0 inset-x-0 p-6 text-white">
            <p className="text-[11px] font-bold uppercase tracking-widest text-lime-300">
              {current.eyebrow}
            </p>
            <p className="text-sm font-semibold text-white/90 mt-1 leading-snug">
              {current.caption}
            </p>
          </div>
        </div>

        {/* Right Narrative & Controls Column */}
        <div className="lg:col-span-7 flex flex-col justify-between p-6 lg:p-8 overflow-y-auto">
          <div className="space-y-5">
            {/* Step Bar + Close */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 grid grid-cols-3 gap-2">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStep(idx)}
                    aria-label={`Go to step ${idx + 1}`}
                    className="py-2 focus:outline-none cursor-pointer"
                  >
                    <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          idx <= step ? 'w-full bg-primary-lime' : 'w-0'
                        }`}
                      />
                    </div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleFinish()}
                aria-label="Skip welcome guide"
                className="min-h-[40px] min-w-[40px] rounded-full bg-surface-raised hover:bg-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-text-primary leading-snug">
                {current.title}
              </h2>
              <p className="text-sm text-text-secondary leading-relaxed mt-2">
                {current.summary}
              </p>
            </div>

            <ul className="space-y-2.5">
              {current.points.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-sm text-text-primary"
                >
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span className="leading-snug">{point}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-2xl bg-surface-raised/70 border border-border-subtle px-4 py-3 text-xs sm:text-sm text-text-secondary leading-relaxed">
              {current.callout}
            </div>
          </div>

          {/* Aligned Footer */}
          <div className="pt-6 mt-6 border-t border-border-subtle flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="min-h-[44px] px-4 rounded-xl border border-border-subtle bg-surface-raised text-text-primary text-sm font-semibold hover:bg-surface-card transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleFinish()}
                  className="min-h-[44px] px-3 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                >
                  Skip for now
                </button>
              )}

              {isLast && !isAdmin && (
                <button
                  type="button"
                  onClick={handleStartTour}
                  className="min-h-[44px] px-3.5 rounded-xl border border-border-subtle bg-surface-raised text-text-primary text-xs font-semibold hover:bg-surface-card transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-primary-lime" />
                  Interactive Tour
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  handleFinish(current.primaryCtaRoute);
                } else {
                  setStep((s) => s + 1);
                }
              }}
              className="min-h-[46px] px-6 rounded-xl bg-cta-bg text-cta-text text-sm font-bold hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLast ? current.primaryCtaLabel || 'Get Started' : 'Next Step'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoleOnboarding;
