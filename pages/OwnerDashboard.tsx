import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from "react";
import { Layout } from "../components/Layout";
import {
  OwnerToday,
  countWaitingOwnerBookings,
} from "../components/owner/OwnerToday";
import { BookingManager } from "../components/owner/BookingManager";
import { FinanceManager } from "../components/owner/FinanceManager";
import { BusinessSettings } from "../components/owner/BusinessSettings";
import { StaffManager } from "../components/owner/StaffManager";
import { OwnerInbox } from "../components/owner/OwnerInbox";
import { OwnerGuide } from "../components/owner/OwnerGuide";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarCheck,
  CalendarDays,
  Building2,
  Wallet,
  Settings,
  Users,
  MessageSquare,
  Plus,
  Compass,
  TrendingUp,
  Loader2,
  ChevronDown,
  MoreHorizontal,
} from "lucide-react";
import { useInteractiveWalkthrough } from "../context/InteractiveWalkthroughContext";
import { useUser } from "../context/UserContext";
import { useChatUnread } from "../context/ChatUnreadContext";
import { bookingService } from "../services/bookingService";
import { Booking } from "../types/firebase";
import { AnimatePresence, motion } from "motion/react";
import { TAB_SPRING, TAB_PANEL_TRANSITION, EASE_OUT_EXPO } from "../utils/motion";

const SOUND_PREF_STORAGE_KEY = "pitchly_owner_booking_sound";

const LazyOwnerOverview = React.lazy(() =>
  import("../components/owner/OwnerOverview").then((m) => ({
    default: m.OwnerOverview,
  }))
);

const LazyOwnerAnalyticsDashboard = React.lazy(() =>
  import("../components/owner/OwnerAnalyticsDashboard").then((m) => ({
    default: m.OwnerAnalyticsDashboard,
  }))
);

const LazyTabFallback: React.FC = () => (
  <div className="w-full py-16 flex flex-col items-center justify-center gap-3 text-text-secondary">
    <Loader2 size={24} className="animate-spin text-primary-lime" />
    <span className="text-sm font-semibold">Loading view...</span>
  </div>
);

const normalizeOwnerTab = (rawTab: string | null): string => {
  if (!rawTab || rawTab === "Desk") return "Today";
  if (rawTab === "Dashboard") return "Reports";
  return rawTab;
};

function readSoundPreference(): boolean {
  try {
    const stored = window.localStorage.getItem(SOUND_PREF_STORAGE_KEY);
    if (stored === "off") return false;
  } catch {
    // Ignore storage access failures in private/restricted browsers
  }
  return true;
}

export const OwnerDashboard: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { openWalkthrough } = useInteractiveWalkthrough();
  const { user, userProfile, loading: authLoading } = useUser();
  const { unreadCount } = useChatUnread();
  const ownerId = userProfile?.id || user?.uid || "";

  const queryParams = new URLSearchParams(location.search);
  const initialTab = normalizeOwnerTab(queryParams.get("tab"));
  const [activeTab, setActiveTab] = useState(initialTab);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  // Single live bookings subscription shared with Operations Desk & alert logic
  const [ownerBookings, setOwnerBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState<boolean>(true);
  const [bookingsError, setBookingsError] = useState<boolean>(false);
  const [bookingsRetryKey, setBookingsRetryKey] = useState<number>(0);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(readSoundPreference);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const hasLoadedInitialBookingsRef = useRef<boolean>(false);
  const prevWaitingCountRef = useRef<number>(0);
  const originalTitleRef = useRef<string>(
    typeof document !== "undefined" ? document.title : "Pitchly"
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get("tab");
    setActiveTab(normalizeOwnerTab(tab));
    setMoreMenuOpen(false);
  }, [location.search]);

  // Close More dropdown when clicking outside
  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [moreMenuOpen]);

  // Unlock/resume Web Audio on first user interaction inside the dashboard
  const ensureAudioContext = useCallback(() => {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const handleFirstInteraction = () => {
      ensureAudioContext();
    };
    window.addEventListener("pointerdown", handleFirstInteraction, { once: true });
    window.addEventListener("keydown", handleFirstInteraction, { once: true });
    return () => {
      window.removeEventListener("pointerdown", handleFirstInteraction);
      window.removeEventListener("keydown", handleFirstInteraction);
    };
  }, [ensureAudioContext]);

  const playNewBookingBeep = useCallback(() => {
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const playTone = (freq: number, startOffset: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      playTone(660, 0, 0.14);
      playTone(880, 0.16, 0.22);
    } catch {
      // Ignore browsers that block or lack Web Audio
    }
  }, [ensureAudioContext]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_PREF_STORAGE_KEY, next ? "on" : "off");
      } catch {
        // Ignore storage failures
      }
      if (next) {
        ensureAudioContext();
      }
      return next;
    });
  }, [ensureAudioContext]);

  // Single live listener for all owner bookings (cleaned up on unmount)
  useEffect(() => {
    hasLoadedInitialBookingsRef.current = false;
    prevWaitingCountRef.current = 0;

    if (authLoading) return;
    if (!ownerId) {
      setOwnerBookings([]);
      setLoadingBookings(false);
      return;
    }

    setLoadingBookings(true);
    setBookingsError(false);

    const unsubscribe = bookingService.subscribeByOwner(
      ownerId,
      (list) => {
        setOwnerBookings(list);
        setLoadingBookings(false);
      },
      () => {
        setBookingsError(true);
        setLoadingBookings(false);
      }
    );

    return () => unsubscribe();
  }, [ownerId, authLoading, bookingsRetryKey]);

  const waitingCount = useMemo(
    () => countWaitingOwnerBookings(ownerBookings),
    [ownerBookings]
  );

  // Alert with Web Audio beep + vibration when waiting count increases AFTER initial load
  useEffect(() => {
    if (loadingBookings) return;

    if (!hasLoadedInitialBookingsRef.current) {
      hasLoadedInitialBookingsRef.current = true;
      prevWaitingCountRef.current = waitingCount;
      return;
    }

    if (waitingCount > prevWaitingCountRef.current) {
      if (soundEnabled) {
        playNewBookingBeep();
      }
      try {
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([200, 100, 200]);
        }
      } catch {
        // Ignore vibration failures
      }
    }

    prevWaitingCountRef.current = waitingCount;
  }, [waitingCount, loadingBookings, soundEnabled, playNewBookingBeep]);

  // Update browser tab title while bookings are waiting; restore on 0 or unmount
  useEffect(() => {
    const baseTitle = originalTitleRef.current || "Pitchly";
    if (waitingCount > 0) {
      document.title = `(${waitingCount}) Pitchly`;
    } else {
      document.title = baseTitle;
    }
    return () => {
      document.title = baseTitle;
    };
  }, [waitingCount]);

  const handleRetryBookings = useCallback(() => {
    setBookingsError(false);
    setLoadingBookings(true);
    setBookingsRetryKey((k) => k + 1);
  }, []);

  const handleTabChange = (tab: string) => {
    setMoreMenuOpen(false);
    if (tab === "Facilities") {
      navigate("/owner/pitches");
      return;
    }
    setActiveTab(tab);
    navigate(`/owner?tab=${tab}`);
  };

  const primaryTabs = [
    { id: "Today", label: "Operations Desk", shortLabel: "Desk", icon: CalendarDays },
    { id: "Bookings", label: "Bookings Log", shortLabel: "Bookings", icon: CalendarCheck },
    { id: "Messages", label: "Messages", shortLabel: "Messages", icon: MessageSquare },
    { id: "Facilities", label: "Facilities", shortLabel: "Pitches", icon: Building2 },
    { id: "Finances", label: "Finances", shortLabel: "Finances", icon: Wallet },
  ];

  const secondaryTabs = [
    { id: "Reports", label: "Reports & KPIs", icon: LayoutDashboard },
    { id: "Analytics", label: "Analytics", icon: TrendingUp },
    { id: "Staff", label: "Staff & Caretakers", icon: Users },
    { id: "Settings", label: "Venue Settings", icon: Settings },
    { id: "Guide", label: "Manager Guide", icon: Compass },
  ];

  const activeSecondaryTab = secondaryTabs.find((t) => t.id === activeTab);

  const tabMetadata: Record<string, { title: string; label: string; desc: string }> = {
    Today: {
      label: "Operations Desk",
      title: "Operations Desk",
      desc: "Review pending bookings, check live slot availability, and notify players in one view.",
    },
    Reports: {
      label: "Reports",
      title: "Reports & Facility Overview",
      desc: "Weekly occupancy heatmap, monthly revenue summary, and venue metrics.",
    },
    Analytics: {
      label: "Analytics",
      title: "Performance Analytics",
      desc: "Peak booking hours and monthly revenue demand trends.",
    },
    Bookings: {
      label: "Bookings Log",
      title: "All Bookings Archive",
      desc: "Search, filter, and audit all upcoming, past, and cancelled match bookings.",
    },
    Messages: {
      label: "Messages",
      title: "Player Inbox",
      desc: "Chat directly with players about availability, deposits, and matchday details.",
    },
    Facilities: {
      label: "Facilities",
      title: "Turf Grounds & Pitches",
      desc: "Edit pitch specifications, formats, pricing, and photos.",
    },
    Finances: {
      label: "Finances",
      title: "Revenue & Payments",
      desc: "Track collected deposits, balances due at gate, and payment totals.",
    },
    Staff: {
      label: "Staff",
      title: "Staff & Caretakers",
      desc: "Manage gate staff, caretakers, and venue contact roles.",
    },
    Settings: {
      label: "Settings",
      title: "Venue Settings",
      desc: "Update venue contacts, operating rules, and cancellation policies.",
    },
    Guide: {
      label: "Guide",
      title: "Manager Guide",
      desc: "Quick walkthroughs for running your pitch smoothly.",
    },
  };

  const currentMeta = tabMetadata[activeTab] || tabMetadata.Today;

  const renderDeskTab = () => (
    <OwnerToday
      bookings={ownerBookings}
      loadingBookings={loadingBookings}
      bookingsError={bookingsError}
      onRetryBookings={handleRetryBookings}
      soundEnabled={soundEnabled}
      onToggleSound={handleToggleSound}
    />
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case "Today":
      case "Desk":
        return renderDeskTab();
      case "Reports":
      case "Dashboard":
        return (
          <Suspense fallback={<LazyTabFallback />}>
            <LazyOwnerOverview />
          </Suspense>
        );
      case "Analytics":
        return (
          <Suspense fallback={<LazyTabFallback />}>
            <LazyOwnerAnalyticsDashboard />
          </Suspense>
        );
      case "Bookings":
        return <BookingManager />;
      case "Messages":
        return <OwnerInbox />;
      case "Finances":
        return <FinanceManager />;
      case "Staff":
        return <StaffManager />;
      case "Settings":
        return <BusinessSettings />;
      case "Guide":
        return <OwnerGuide />;
      default:
        return renderDeskTab();
    }
  };

  return (
    <Layout ownerWaitingCount={waitingCount}>
      <div className="w-full bg-app-base text-text-primary font-sans min-h-[calc(100vh-4rem)]">
        {/* Clean Single-Elevation Executive Header */}
        <div className="sticky top-0 z-20 bg-app-base/95 backdrop-blur-md border-b border-border-subtle px-3 sm:px-5 lg:px-8 py-3">
          <div className="max-w-7xl mx-auto flex flex-col gap-3">
            {/* Top Bar: Breadcrumb + Title on left, concise CTAs on right */}
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-text-tertiary uppercase tracking-wider">
                  <span>Pitch Manager</span>
                  <span className="text-border-prominent">/</span>
                  <span className="text-primary-lime">{currentMeta.label}</span>
                </div>
                <h1 className="font-display text-lg sm:text-2xl font-extrabold text-text-primary tracking-tight truncate mt-0.5">
                  {currentMeta.title}
                </h1>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openWalkthrough()}
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 bg-surface-card hover:bg-surface-raised text-text-secondary hover:text-text-primary border border-border-subtle rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="How it works"
                >
                  <Compass size={15} className="text-primary-lime" />
                  <span className="hidden md:inline">Tour</span>
                </button>

                <button
                  type="button"
                  data-tour="owner-new-pitch"
                  onClick={() => navigate("/owner/add-pitch")}
                  className="min-h-[40px] px-3.5 sm:px-4 bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] font-extrabold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer btn-premium-cta whitespace-nowrap shrink-0"
                >
                  <Plus size={15} strokeWidth={2.6} />
                  <span>New Pitch</span>
                </button>
              </div>
            </div>

            {/* Streamlined Primary Navigation Bar + Secondary Tools Dropdown */}
            <div className="flex items-center justify-between gap-3 border-t border-border-subtle/70 pt-2.5">
              <div className="flex items-center gap-2 flex-1 lg:flex-initial min-w-0">
                <div
                  data-tour="owner-tabs"
                  className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-2xl bg-surface-raised/85 border border-border-subtle tab-track-premium flex-1 lg:flex-initial"
                >
                  {primaryTabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    const showWaitingBadge = tab.id === "Today" && waitingCount > 0;
                    const showUnreadBadge = tab.id === "Messages" && unreadCount > 0;

                    return (
                      <button
                        key={tab.id}
                        type="button"
                        id={`owner-tab-${tab.id.toLowerCase()}`}
                        onClick={() => handleTabChange(tab.id)}
                        className={`relative inline-flex items-center gap-1.5 px-3 sm:px-3.5 rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer select-none min-h-[36px] whitespace-nowrap active:scale-[0.98] ${
                          isActive
                            ? "text-app-base font-extrabold"
                            : "text-text-secondary hover:text-text-primary hover:bg-surface-card/60"
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="owner-top-tab-pill"
                            transition={TAB_SPRING}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-xl bg-text-primary tab-active-shadow pointer-events-none"
                          />
                        )}
                        <Icon
                          size={14}
                          strokeWidth={isActive ? 2.4 : 2}
                          className={`relative z-10 transition-colors ${
                            isActive ? "text-primary-lime" : "text-text-tertiary"
                          }`}
                        />
                        <span className="relative z-10 hidden sm:inline">{tab.label}</span>
                        <span className="relative z-10 sm:hidden">{tab.shortLabel}</span>

                        {showWaitingBadge && (
                          <span
                            aria-label={`${waitingCount} pending bookings`}
                            className={`relative z-10 ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-extrabold tabular-nums leading-none ${
                              isActive
                                ? "bg-primary-lime text-[#0A1006] shadow-xs"
                                : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {waitingCount > 99 ? "99+" : waitingCount}
                          </span>
                        )}

                        {showUnreadBadge && (
                          <span
                            aria-label={`${unreadCount} unread conversations`}
                            className="relative z-10 ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md bg-red-600 text-white text-[11px] font-extrabold tabular-nums leading-none shadow-xs"
                          >
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Compact More Menu for Secondary Manager Tools */}
                <div ref={moreMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setMoreMenuOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer select-none min-h-[40px] whitespace-nowrap active:scale-[0.98] ${
                      activeSecondaryTab
                        ? "bg-text-primary text-app-base font-extrabold tab-active-shadow"
                        : "bg-surface-card text-text-secondary hover:bg-surface-raised hover:text-text-primary border border-border-subtle shadow-xs hover:shadow-sm"
                    }`}
                  >
                    <MoreHorizontal size={15} />
                    <span>{activeSecondaryTab ? activeSecondaryTab.label.split(" ")[0] : "More"}</span>
                    <ChevronDown
                      size={13}
                      className={`transition-transform duration-200 ${moreMenuOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  <AnimatePresence>
                    {moreMenuOpen && (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                        className="absolute right-0 sm:left-0 mt-2 w-52 rounded-2xl bg-surface-card border border-border-prominent shadow-2xl py-1.5 z-40 origin-top-right sm:origin-top-left"
                      >
                        {secondaryTabs.map((item) => {
                          const ItemIcon = item.icon;
                          const isItemActive = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitem"
                              onClick={() => handleTabChange(item.id)}
                              className={`w-full px-3.5 py-2.5 text-left text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer ${
                                isItemActive
                                  ? "bg-primary-lime/15 text-text-primary"
                                  : "text-text-secondary hover:bg-surface-raised hover:text-text-primary"
                              }`}
                            >
                              <ItemIcon
                                size={15}
                                className={isItemActive ? "text-primary-lime" : "text-text-tertiary"}
                              />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <p className="hidden xl:block text-xs text-text-tertiary font-medium truncate max-w-sm">
                {currentMeta.desc}
              </p>
            </div>
          </div>
        </div>

        {/* Main Content Viewport */}
        <main className="w-full max-w-7xl mx-auto px-3 sm:px-5 lg:px-8 py-5 sm:py-6 pb-28 sm:pb-12">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TAB_PANEL_TRANSITION}
              className="w-full"
            >
              {renderTabContent()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </Layout>
  );
};
