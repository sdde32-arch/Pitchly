import React, { useState } from "react";
import { Layout } from "../components/Layout";
import { useTheme } from "../ThemeContext";
import { Toggle } from "../components/ui/Toggle";
import {
  Bell,
  Shield,
  ChevronRight,
  LogOut,
  ArrowLeft,
  Zap,
  PlayCircle,
  HelpCircle,
  Compass,
  RotateCcw,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../context/UserContext";
import { useInteractiveWalkthrough } from "../context/InteractiveWalkthroughContext";
import { RoleOnboarding } from "../components/onboarding/RoleOnboarding";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Moon, Sun } from "lucide-react";
import { PWAInstallButton } from "../components/PWAInstallButton";
import { offlineCacheService } from "../services/offlineCacheService";
import { Database, RefreshCw, Wifi, Building2, Loader2, Send } from "lucide-react";
import { FEATURES } from "../config/features";
import { alertDispatchService } from "../services/alertDispatchService";


const SectionHeader = ({ title }: { title: string }) => (
  <h2 className="text-[11px] font-bold text-text-secondary uppercase tracking-widest mb-3 mt-8 px-4">
    {title}
  </h2>
);

const SettingItem = ({
  icon: Icon,
  title,
  description,
  action,
  destructive = false,
  stackOnMobile = false,
  onClick,
}: any) => (
  <div
    onClick={onClick}
    className={`flex ${
      stackOnMobile
        ? "flex-col sm:flex-row sm:items-center"
        : "items-start sm:items-center"
    } justify-between gap-3.5 p-4 bg-surface-card border-b border-border-subtle last:border-0 hover:bg-surface-raised/50 transition-colors ${onClick ? "cursor-pointer" : ""}`}
  >
    <div className="flex items-start gap-3.5 min-w-0 flex-1">
      <div
        className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${destructive ? "bg-red-500/10 text-red-500 border border-red-500/20" : "bg-surface-raised border border-border-subtle text-text-secondary"}`}
      >
        <Icon size={18} />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <h3
          className={`font-bold text-[15px] leading-snug ${destructive ? "text-red-500" : "text-text-primary"}`}
        >
          {title}
        </h3>
        {description && (
          <p className="text-xs font-medium text-text-secondary mt-0.5 leading-relaxed">
            {description}
          </p>
        )}
      </div>
    </div>
    <div
      className={`flex items-center shrink-0 ${
        stackOnMobile ? "pl-[54px] sm:pl-0 self-start sm:self-center" : "self-center"
      }`}
    >
      {action}
    </div>
  </div>
);

export const Settings: React.FC = () => {
  const { isEcoMode, toggleEcoMode, theme, toggleTheme } = useTheme();
  const {
    user,
    userProfile,
    isAdmin,
    signOut: contextSignOut,
    switchRole,
    updateProfile,
  } = useUser();
  const { startInteractiveTour, openWalkthrough } = useInteractiveWalkthrough();
  const navigate = useNavigate();
  const [showTutorial, setShowTutorial] = useState(false);
  const [resettingTips, setResettingTips] = useState(false);
  const [notifications, setNotifications] = useState({
    push: false,
    email: true,
    upcomingMatches: true,
  });
  const [offlineStats, setOfflineStats] = useState(() => offlineCacheService.getSummary(user?.uid));
  const [cacheRefreshing, setCacheRefreshing] = useState(false);
  const [isSwitchingRole, setIsSwitchingRole] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleResetOnboardingHints = async () => {
    if (!user) return;
    setResettingTips(true);
    try {
      await updateProfile({
        onboarding: {
          ...(userProfile?.onboarding || {}),
          checklistDismissedAt: "",
          ownerChecklistDismissedAt: "",
          tipsSeen: {},
        },
      });
      showToast("Checklists and contextual tips have been restored.", "success");
    } catch (e) {
      console.warn("Failed to reset onboarding hints:", e);
      showToast("Could not reset tips right now. Try again.", "error");
    } finally {
      setResettingTips(false);
    }
  };

  const handleRefreshCache = async () => {
    setCacheRefreshing(true);
    try {
      const { pitchService } = await import("../services/pitchService");
      await pitchService.listPublic();
      setOfflineStats(offlineCacheService.getSummary(user?.uid));
    } catch (e) {
      console.warn("Failed to refresh offline cache:", e);
    } finally {
      setTimeout(() => setCacheRefreshing(false), 500);
    }
  };

  React.useEffect(() => {
    if (user) {
      const fetchPrefs = async () => {
        try {
          const docRef = doc(db, "users", user.uid);
          const snap = await getDoc(docRef);
          if (snap.exists() && snap.data().notificationPrefs) {
            setNotifications((prev) => ({
              ...prev,
              ...snap.data().notificationPrefs,
            }));
          }
        } catch (e) {
          console.error("Failed to fetch notification prefs", e);
        }
      };
      fetchPrefs();
    }
  }, [user]);

  const handleSendTestAlert = async () => {
    if (testingAlert) return;
    setTestingAlert(true);
    try {
      const pushShown = await alertDispatchService.showLocalPushNotification({
        title: "Pitchly Test Alert",
        body: "Your matchday notifications are active and ready for kickoff.",
        url: "/#/bookings",
        tag: "pitchly-test-alert",
      });

      if (pushShown) {
        showToast("Test push notification sent to your device.", "success");
      } else {
        showToast(
          "Could not display notification — allow notifications in your browser settings.",
          "error"
        );
      }
    } finally {
      setTestingAlert(false);
    }
  };

  const updateNotificationPref = async (key: string, value: boolean) => {
    const newPrefs = { ...notifications, [key]: value };
    setNotifications(newPrefs);
    if (user) {
      try {
        const docRef = doc(db, "users", user.uid);
        await setDoc(docRef, { notificationPrefs: newPrefs }, { merge: true });
      } catch (e) {
        console.error("Failed to save notification pref", e);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await contextSignOut();
      navigate("/auth");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  return (
    <Layout>
      <div className="min-h-full bg-app-base pb-32 font-body text-text-primary relative">
        {/* Floating Toast Notification */}
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-surface-card/95 backdrop-blur-xl border border-border-prominent shadow-2xl text-xs sm:text-sm font-medium animate-in fade-in slide-in-from-top-4 duration-200">
            <span
              className={`w-2 h-2 rounded-full ${
                toast.type === "success"
                  ? "bg-primary-lime shadow-[0_0_8px_rgba(168,255,0,0.8)]"
                  : toast.type === "error"
                  ? "bg-red-400"
                  : "bg-blue-400"
              }`}
            />
            <span className="text-text-primary">{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="ml-1 text-text-tertiary hover:text-text-primary cursor-pointer p-0.5"
            >
              ✕
            </button>
          </div>
        )}

        <div className="p-4 border-b border-border-subtle sticky top-0 z-30 bg-app-base/90 backdrop-blur-md">
          <div className="flex items-center max-w-xl mx-auto">
            <button
              type="button"
              onClick={() => {
                navigate("/profile");
              }}
              className="mr-3 w-10 h-10 flex items-center justify-center bg-surface-card border border-border-subtle rounded-full text-text-secondary hover:bg-surface-raised transition-colors shadow-sm cursor-pointer"
              title="Go back"
              aria-label="Go back to profile"
            >
              <ArrowLeft size={20} strokeWidth={2.5} />
            </button>
            <h1 className="text-[18px] font-black text-text-primary">
              Settings
            </h1>
          </div>
        </div>
        <div className="p-4 max-w-xl mx-auto mt-4">
          <PWAInstallButton variant="full" className="mb-6" />
          
          <SectionHeader title="Appearance & Performance" />
          <div className="overflow-hidden rounded-2xl border border-border-subtle shadow-sm mb-6">
            <SettingItem
              icon={theme === 'dark' ? Moon : Sun}
              title="Dark Mode"
              description="Switch between light and dark themes"
              action={<Toggle checked={theme === 'dark'} onChange={toggleTheme} />}
            />
            <div className="border-t border-border-subtle" />
            <SettingItem
              icon={Zap}
              title="Eco Mode"
              description="Reduce animations and power usage"
              action={<Toggle checked={isEcoMode} onChange={toggleEcoMode} />}
            />
          </div>

          <SectionHeader title="Offline & Connectivity" />
          <div className="overflow-hidden rounded-2xl border border-border-subtle shadow-sm mb-6">
            <SettingItem
              icon={Wifi}
              title="Service Worker Caching"
              description="Critical assets & shells cached for offline usage"
              action={
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-primary-lime/10 text-primary-lime border border-primary-lime/30">
                  Active
                </span>
              }
            />
            <div className="border-t border-border-subtle" />
            <SettingItem
              icon={Database}
              title="Cached Pitchly Records"
              description={`${offlineStats.pitchesCount} pitches & ${offlineStats.userBookingsCount} bookings saved`}
              action={
                <button
                  onClick={handleRefreshCache}
                  disabled={cacheRefreshing}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-raised hover:bg-border-subtle text-text-primary text-xs font-bold transition-all border border-border-subtle cursor-pointer disabled:opacity-50"
                  title="Update cached data from network"
                >
                  <RefreshCw size={12} className={cacheRefreshing ? "animate-spin text-primary-lime" : ""} />
                  <span>{cacheRefreshing ? "Syncing..." : "Sync"}</span>
                </button>
              }
            />
          </div>
          
          <SectionHeader title="Notifications" />
          <div className="overflow-hidden rounded-2xl border border-border-subtle shadow-sm">
            <SettingItem
              icon={Bell}
              title="Push Notifications"
              description={FEATURES.matchInvites ? "Match invites, updates" : "Booking confirmations and updates"}
              action={
                <Toggle
                  checked={notifications.push}
                  onChange={async (newValue) => {
                    if (newValue && typeof window !== "undefined" && "Notification" in window) {
                      try {
                        const permission = await Notification.requestPermission();
                        if (permission === "granted") {
                          updateNotificationPref("push", true);
                        } else {
                          updateNotificationPref("push", false);
                          showToast("Notifications blocked — please enable in browser settings.", "error");
                        }
                      } catch {
                        updateNotificationPref("push", false);
                        showToast("Notifications not supported or blocked in this environment.", "error");
                      }
                    } else {
                      updateNotificationPref("push", newValue);
                    }
                  }}
                />
              }
            />
            <SettingItem
              icon={Bell}
              title="Upcoming Matches"
              description="Notify 1 hour before scheduled time"
              action={
                <Toggle
                  checked={notifications.upcomingMatches}
                  onChange={(newValue) => {
                    updateNotificationPref("upcomingMatches", newValue);
                  }}
                />
              }
            />
            <SettingItem
              icon={Send}
              title="Test Device Notification"
              description="Send a test alert to verify your browser push notifications"
              stackOnMobile
              action={
                <button
                  type="button"
                  disabled={testingAlert}
                  onClick={handleSendTestAlert}
                  className="min-h-[40px] px-3.5 py-2 bg-surface-raised hover:bg-border-subtle text-text-primary rounded-xl text-[12px] font-bold transition-colors border border-border-subtle cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {testingAlert ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send size={13} />
                      <span>Send Test</span>
                    </>
                  )}
                </button>
              }
            />
          </div>
          
          <SectionHeader title="Account" />
          <div className="overflow-hidden rounded-2xl border border-border-subtle shadow-sm">
            {!isAdmin && (!userProfile?.roles || !userProfile.roles.includes("OWNER")) && (
              <SettingItem
                icon={Building2}
                title="Become a Pitch Manager"
                description="List your turf facility and manage match bookings"
                stackOnMobile
                action={
                  <button
                    onClick={async () => {
                      try {
                        await updateProfile({ roles: ["PLAYER", "OWNER"], role: "OWNER" });
                        navigate("/owner");
                      } catch (err: any) {
                        showToast(err?.message || "Failed to upgrade to manager account. Please try again.", "error");
                      }
                    }}
                    className="px-4 py-2 bg-primary-lime text-accent-text rounded-full text-[12px] font-bold hover:bg-[#96E600] transition-colors cursor-pointer shadow-xs active:scale-95 whitespace-nowrap"
                  >
                    Become Manager
                  </button>
                }
              />
            )}
            {!isAdmin && userProfile?.roles?.includes("PLAYER") &&
              userProfile?.roles?.includes("OWNER") && (
                <SettingItem
                  icon={Shield}
                  title="Switch Role"
                  description={`Currently viewing as ${userProfile?.role === "PLAYER" ? "Player" : "Pitch Manager"}`}
                  action={
                    <button
                      type="button"
                      disabled={isSwitchingRole}
                      onClick={async () => {
                        if (isSwitchingRole) return;
                        const targetRoute =
                          userProfile?.role === "PLAYER" ? "/owner" : "/home";
                        setIsSwitchingRole(true);
                        try {
                          await switchRole();
                          navigate(targetRoute);
                        } catch (err: any) {
                          showToast(
                            err?.message ||
                              "Failed to switch role. Please try again.",
                            "error",
                          );
                        } finally {
                          setIsSwitchingRole(false);
                        }
                      }}
                      className="px-4 py-2 bg-primary-lime/10 text-primary-lime rounded-full text-[12px] font-bold hover:bg-primary-lime/20 transition-colors border border-primary-lime/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                    >
                      {isSwitchingRole ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Switching...</span>
                        </>
                      ) : (
                        <span>
                          To {userProfile?.role === "PLAYER" ? "Manager" : "Player"}
                        </span>
                      )}
                    </button>
                  }
                />
              )}
            <SettingItem
              icon={HelpCircle}
              title="Help & Support"
              description="FAQs, contact support and platform guides"
              onClick={() => navigate("/support")}
              action={
                <ChevronRight size={18} className="text-[#71717A]" />
              }
            />
            <SettingItem
              icon={Compass}
              title="Interactive App Tour"
              description="Step-by-step spotlight walkthrough of key controls"
              stackOnMobile
              action={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openWalkthrough("sheet")}
                    className="min-h-[40px] px-3 py-2 bg-surface-raised text-text-secondary rounded-xl text-[12px] font-bold hover:text-text-primary hover:bg-border-subtle transition-colors border border-border-subtle cursor-pointer whitespace-nowrap"
                  >
                    Guide
                  </button>
                  <button
                    type="button"
                    onClick={() => startInteractiveTour()}
                    className="min-h-[40px] px-3.5 py-2 bg-cta-bg hover:bg-cta-bg-hover text-cta-text rounded-xl text-[12px] font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Start tour
                  </button>
                </div>
              }
            />
            <SettingItem
              icon={PlayCircle}
              title="Replay Welcome Launchpad"
              description="Revisit the role intro cards and key workflows"
              action={
                <button
                  type="button"
                  onClick={() => setShowTutorial(true)}
                  className="min-h-[40px] px-4 py-2 bg-surface-raised text-text-secondary hover:text-text-primary rounded-xl text-[12px] font-bold hover:bg-border-subtle transition-colors border border-border-subtle shadow-sm cursor-pointer"
                >
                  Replay
                </button>
              }
            />
            <SettingItem
              icon={RotateCcw}
              title="Reset Checklists & Tips"
              description="Bring back dismissed getting-started checklists and screen hints"
              action={
                <button
                  type="button"
                  disabled={resettingTips}
                  onClick={handleResetOnboardingHints}
                  className="min-h-[40px] px-4 py-2 bg-surface-raised text-text-secondary hover:text-text-primary rounded-xl text-[12px] font-bold hover:bg-border-subtle transition-colors border border-border-subtle shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {resettingTips ? "Resetting..." : "Reset"}
                </button>
              }
            />
          </div>
          
          <div className="mt-10 mb-8 px-2">
            <button
              onClick={handleLogout}
              className="w-full bg-red-500/10 border border-red-500/20 text-red-500 py-4 rounded-full font-bold text-[14px] flex items-center justify-center shadow-sm hover:bg-red-500/20 transition-colors cursor-pointer"
            >
              <LogOut size={18} className="mr-2" />
              Log Out
            </button>
          </div>
        </div>
      </div>
      {showTutorial && (
        <RoleOnboarding onComplete={() => setShowTutorial(false)} />
      )}
    </Layout>
  );
};


export default Settings;
