import React, { useState, useEffect } from "react";
import { Layout } from "../components/Layout";
import { useUser } from "../context/UserContext";
import { useBooking } from "../context/BookingContext";
import { useInteractiveWalkthrough } from "../context/InteractiveWalkthroughContext";
import { PlayerAvatar, AVATARS_LIST } from "../components/PlayerAvatars";
import { Toggle } from "../components/ui/Toggle";
import { slotAlertService } from "../services/slotAlertService";
import { FEATURES } from "../config/features";
import {
  ArrowLeft, ChevronLeft,
  Settings,
  User,
  CreditCard,
  Bell,
  Shield,
  HelpCircle,
  LogOut,
  ChevronRight,
  X,
  Check,
  History,
  MessageSquare,
  Sparkles,
  Compass,
  Copy,
  Mail,
  CheckCircle2,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { sendEmailVerification, sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../lib/firebase";
import {
  SUPPORT_EMAIL,
  getSupportMailto,
  hasWhatsApp,
  getWhatsAppUrl,
} from "../utils/contact";
import { AnimatePresence, motion } from "motion/react";
import { MODAL_SPRING, EASE_OUT_EXPO } from "../utils/motion";

export const Profile: React.FC = () => {
  const navigate = useNavigate();
  const {
    userProfile,
    signOut,
    user,
    updateProfile,
    emailVerified,
    isPasswordUser,
    refreshEmailVerified,
  } = useUser();
  const { bookings } = useBooking();
  const { startWalkthrough } = useInteractiveWalkthrough();

  const [activeAlerts, setActiveAlerts] = useState<any[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [confirmRemoveAlertId, setConfirmRemoveAlertId] = useState<string | null>(null);

  // Modal active state: null | 'personal_info' | 'payment_methods' | 'notifications' | 'privacy_security' | 'help_support'
  const [activeModal, setActiveModal] = useState<string | null>(null);

  // Edit Profile / Personal Info form states
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editAvatarId, setEditAvatarId] = useState("avatar_01");
  const [savingProfile, setSavingProfile] = useState(false);

  // Notification toggles states
  const [notifPreferences, setNotifPreferences] = useState({
    slots: true,
    reminders: true,
    invites: true,
  });
  const [savingNotifs, setSavingNotifs] = useState(false);

  // Privacy & Security states
  const [profileVisibility, setProfileVisibility] = useState<"public" | "teams" | "private">("public");
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [sendingVerification, setSendingVerification] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [checkingVerified, setCheckingVerified] = useState(false);

  // Help & Support faq index
  const [faqOpenIndex, setFaqOpenIndex] = useState<number | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(SUPPORT_EMAIL);
    setCopiedEmail(true);
    showToast("Support email copied to clipboard", "success");
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  const showToast = (message: string, type: "success" | "error" | "info" = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!user) return;
    const fetchAlerts = async () => {
      setLoadingAlerts(true);
      try {
        const list = await slotAlertService.listByUser(user.uid);
        setActiveAlerts(list);
      } catch (err) {
        console.error("Error fetching slot subscriptions:", err);
      } finally {
        setLoadingAlerts(false);
      }
    };
    fetchAlerts();
  }, [user]);

  // Sync profile data when modal opens
  useEffect(() => {
    if (userProfile) {
      setEditName(userProfile.name || "");
      setEditPhone(userProfile.phone || "");
      setEditEmail(userProfile.email || "");
      setEditBio(userProfile.bio || "");
      setEditAvatarId(userProfile.avatarId || "avatar_01");
      setNotifPreferences({
        slots: userProfile.notificationPrefs?.slots ?? true,
        reminders: userProfile.notificationPrefs?.reminders ?? true,
        invites: userProfile.notificationPrefs?.invites ?? true,
      });
      setProfileVisibility(userProfile.privacyPrefs?.visibility || "public");
    }
  }, [userProfile, activeModal]);

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/auth", { replace: true });
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({
        name: editName,
        phone: editPhone,
        bio: editBio,
        avatarId: editAvatarId,
      });
      showToast("Profile updated successfully!", "success");
      setActiveModal(null);
    } catch (err) {
      console.error("Error updating profile:", err);
      showToast("Failed to update profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveNotifs = async () => {
    setSavingNotifs(true);
    try {
      await updateProfile({
        notificationPrefs: {
          ...userProfile?.notificationPrefs,
          slots: notifPreferences.slots,
          reminders: notifPreferences.reminders,
          invites: notifPreferences.invites,
        },
      });
      showToast("Notification preferences saved.", "success");
      setActiveModal(null);
    } catch (err) {
      console.error("Error saving notification preferences:", err);
      showToast("Could not save notification preferences.", "error");
    } finally {
      setSavingNotifs(false);
    }
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrivacy(true);
    try {
      await updateProfile({
        privacyPrefs: {
          visibility: profileVisibility,
        },
      });
      showToast("Privacy settings saved.", "success");
      setActiveModal(null);
    } catch (err) {
      console.error("Error saving privacy settings:", err);
      showToast("Could not save privacy settings.", "error");
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user || sendingVerification) return;
    setSendingVerification(true);
    try {
      await sendEmailVerification(user);
      showToast("Verification link sent to your email.", "success");
    } catch (err: any) {
      showToast(err?.message || "Could not send verification email right now.", "error");
    } finally {
      setSendingVerification(false);
    }
  };

  const handleCheckVerification = async () => {
    if (checkingVerified) return;
    setCheckingVerified(true);
    try {
      const verified = await refreshEmailVerified();
      showToast(
        verified ? "Your email is verified." : "Not verified yet — check your inbox.",
        verified ? "success" : "info"
      );
    } catch {
      showToast("Could not refresh verification status.", "error");
    } finally {
      setCheckingVerified(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const email = user?.email || userProfile?.email;
    if (!email || sendingReset) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, email);
      showToast(`Password reset link sent to ${email}.`, "success");
    } catch (err: any) {
      showToast(err?.message || "Could not send password reset email.", "error");
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <Layout>
      <div className="min-h-full bg-app-base text-text-primary font-body pb-24 relative">
        {/* Floating Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-surface-card/95 backdrop-blur-xl border border-border-prominent shadow-2xl text-xs sm:text-sm font-medium"
            >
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
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header */}
        <div className="max-w-xl mx-auto p-4 flex items-center justify-between sticky top-0 bg-app-base/90 backdrop-blur-md z-40 border-b border-border-subtle">
          <button
            onClick={() => navigate("/home")}
            className="w-9 h-9 rounded-full bg-surface-card border border-border-subtle flex items-center justify-center text-text-primary hover:bg-surface-raised transition-colors shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
            title="Back to Home"
            aria-label="Back to Home"
          >
            <ArrowLeft size={18} strokeWidth={2.5} />
          </button>
          <h1 id="heading-user-profile" className="text-[15px] font-bold text-text-primary scroll-mt-24">Profile</h1>
          <button
            onClick={() => navigate("/settings")}
            className="w-9 h-9 rounded-full bg-surface-card border border-border-subtle flex items-center justify-center text-text-primary hover:bg-surface-raised transition-colors shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            <Settings size={17} />
          </button>
        </div>

        {/* Profile Card Summary */}
        <div className="max-w-xl mx-auto p-4 space-y-4">
          <div id="profile-summary-card" className="bg-surface-card border border-border-subtle rounded-2xl p-5 flex flex-col items-center justify-center text-center card-elevated scroll-mt-24">
            <div className="w-16 h-16 rounded-full mx-auto bg-surface-raised border border-primary-lime/50 flex items-center justify-center overflow-hidden mb-3">
              <PlayerAvatar id={userProfile?.avatarId || editAvatarId} className="w-full h-full" />
            </div>
            <h2 id="heading-player-name" className="text-[16px] font-black text-text-primary tracking-tight scroll-mt-24">
              {userProfile?.name || "Player"}
            </h2>
            <p className="text-[12px] font-medium text-text-secondary mt-0.5 mb-4">
              {userProfile?.phone || userProfile?.email || user?.email || ""}
            </p>
            <button
              onClick={() => setActiveModal("personal_info")}
              className="px-5 py-2 rounded-full bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary text-[12px] font-bold transition-colors cursor-pointer shadow-xs active:scale-95"
            >
              Edit Profile
            </button>
          </div>

          {/* Quick Menu Options */}
          <div id="walkthrough-profile-hub" className="bg-surface-card border border-border-subtle rounded-2xl divide-y divide-border-subtle card-elevated overflow-hidden scroll-mt-24">
            <button
              onClick={() => startWalkthrough()}
              className="w-full p-4 flex items-center justify-between gap-3 bg-primary-lime/5 hover:bg-primary-lime/10 transition-colors text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-primary-lime/20 text-primary-lime flex items-center justify-center shrink-0">
                  <Compass size={17} className="group-hover:rotate-45 transition-transform" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[13.5px] font-bold text-text-primary block leading-snug">
                    How it works
                  </span>
                  <span className="text-xs text-primary-lime font-medium block mt-0.5 leading-snug">
                    A short guide to booking on Pitchly
                  </span>
                </div>
              </div>
              <ChevronRight size={17} className="text-primary-lime shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              onClick={() => setActiveModal("personal_info")}
              className="w-full p-4 flex items-center justify-between gap-3 hover:bg-surface-raised transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-surface-raised flex items-center justify-center text-text-secondary shrink-0">
                  <User size={17} />
                </div>
                <span className="text-[13.5px] font-bold text-text-primary truncate">
                  Personal Info
                </span>
              </div>
              <ChevronRight size={17} className="text-slate-400 shrink-0" />
            </button>

            <button
              onClick={() => setActiveModal("payment_methods")}
              className="w-full p-4 flex items-center justify-between gap-3 hover:bg-surface-raised transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-surface-raised flex items-center justify-center text-text-secondary shrink-0">
                  <CreditCard size={17} />
                </div>
                <span className="text-[13.5px] font-bold text-text-primary truncate">
                  Payment Methods
                </span>
              </div>
              <ChevronRight size={17} className="text-slate-400 shrink-0" />
            </button>

            <button
              onClick={() => setActiveModal("notifications")}
              className="w-full p-4 flex items-center justify-between gap-3 hover:bg-surface-raised transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-surface-raised flex items-center justify-center text-text-secondary shrink-0">
                  <Bell size={17} />
                </div>
                <span className="text-[13.5px] font-bold text-text-primary truncate">
                  Notifications
                </span>
              </div>
              <ChevronRight size={17} className="text-slate-400 shrink-0" />
            </button>

            <button
              onClick={() => setActiveModal("privacy_security")}
              className="w-full p-4 flex items-center justify-between gap-3 hover:bg-surface-raised transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-surface-raised flex items-center justify-center text-text-secondary shrink-0">
                  <Shield size={17} />
                </div>
                <span className="text-[13.5px] font-bold text-text-primary truncate">
                  Privacy & Security
                </span>
              </div>
              <ChevronRight size={17} className="text-slate-400 shrink-0" />
            </button>

            <button
              onClick={() => setActiveModal("help_support")}
              className="w-full p-4 flex items-center justify-between gap-3 hover:bg-surface-raised transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-surface-raised flex items-center justify-center text-text-secondary shrink-0">
                  <HelpCircle size={17} />
                </div>
                <span className="text-[13.5px] font-bold text-text-primary truncate">
                  Help & Support
                </span>
              </div>
              <ChevronRight size={17} className="text-slate-400 shrink-0" />
            </button>
          </div>

          {/* Active Slot Subscriptions */}
          {user && (
            <div className="space-y-3 pt-2">
              <h3 className="text-[13px] font-bold uppercase tracking-wider text-text-secondary px-1">
                Active Slot Alerts
              </h3>
              {loadingAlerts ? (
                <p className="text-[13px] font-medium text-slate-400 px-1">Loading alerts...</p>
              ) : activeAlerts.length === 0 ? (
                <div className="p-4 text-center text-[13px] font-medium text-text-secondary bg-surface-card rounded-2xl border border-border-subtle shadow-sm">
                  You are not subscribed to any slot open notifications yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {activeAlerts.map((alertItem) => (
                    <div
                      key={alertItem.id}
                      className="p-4 flex justify-between items-center bg-surface-card border border-border-subtle rounded-[20px] shadow-sm"
                    >
                      <div>
                        <p className="text-[15px] font-bold text-text-primary leading-tight">
                          {alertItem.pitchName}
                        </p>
                        <p className="text-[12px] font-medium text-slate-500 mt-0.5">
                          {alertItem.date} @ {alertItem.time}
                        </p>
                      </div>
                      {confirmRemoveAlertId === alertItem.id ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveAlertId(null)}
                            className="text-[11px] font-bold text-text-secondary hover:text-text-primary px-2.5 py-1.5 bg-surface-raised rounded-[8px] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await slotAlertService.unsubscribe(
                                  user.uid,
                                  alertItem.pitchId,
                                  alertItem.date,
                                  alertItem.time
                                );
                                setActiveAlerts((prev) =>
                                  prev.filter((item) => item.id !== alertItem.id)
                                );
                                showToast("Slot alert removed.", "success");
                              } catch (err) {
                                console.error("Error removing subscription:", err);
                                showToast("Could not remove alert right now.", "error");
                              } finally {
                                setConfirmRemoveAlertId(null);
                              }
                            }}
                            className="text-[11px] font-bold text-white bg-red-500 hover:bg-red-600 px-2.5 py-1.5 rounded-[8px] cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveAlertId(alertItem.id)}
                          className="text-[12px] font-bold text-red-500 hover:text-red-600 p-2 bg-red-50 dark:bg-red-900/10 rounded-[8px] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Logout button */}
          <button
            onClick={handleLogout}
            className="w-full mt-6 p-4 bg-surface-card rounded-full border border-red-500/20 text-red-500 text-[14px] font-bold flex items-center justify-center gap-2 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors cursor-pointer shadow-sm active:scale-[0.98]"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>

        <AnimatePresence>
          {/* 1. PERSONAL INFO MODAL */}
          {activeModal === "personal_info" && (
            <motion.div
              key="modal-personal-info"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={MODAL_SPRING}
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-card border border-border-subtle rounded-2xl w-full max-w-md p-4 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
              >
              <div className="flex justify-between items-center pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center">
                    <User size={16} />
                  </div>
                  <h3 className="text-sm font-medium text-text-primary">
                    Personal information
                  </h3>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-7 h-7 rounded-full hover:bg-border-subtle flex items-center justify-center text-slate-400"
                >
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Select player avatar
                  </label>
                  <div className="grid grid-cols-5 gap-2 p-2 bg-surface-raised rounded-[12px] border border-border-subtle max-h-[140px] overflow-y-auto">
                    {AVATARS_LIST.map((av) => {
                      const isSelected = editAvatarId === av.id;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => setEditAvatarId(av.id)}
                          className={`relative aspect-square rounded-full border-2 overflow-hidden flex items-center justify-center p-0.5 ${
                            isSelected
                              ? "border-primary-lime bg-primary-lime/10"
                              : "border-transparent opacity-70 hover:opacity-100"
                          }`}
                        >
                          <PlayerAvatar id={av.id} className="w-full h-full" />
                          {isSelected && (
                            <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                              <Check size={12} className="text-primary-lime" strokeWidth={3} />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    className="w-full h-11 min-h-11 px-3 rounded-[10px] bg-surface-raised border border-border-subtle text-base text-text-primary focus:outline-none focus:border-primary-lime"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    Phone number
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="e.g. 0772 123 456"
                    className="w-full h-11 min-h-11 px-3 rounded-[10px] bg-surface-raised border border-border-subtle text-base text-text-primary focus:outline-none focus:border-primary-lime"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    Bio / Positions
                  </label>
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder="Midfielder, 7-a-side enthusiast..."
                    rows={2}
                    className="w-full min-h-11 p-2.5 rounded-[10px] bg-surface-raised border border-border-subtle text-base text-text-primary focus:outline-none focus:border-primary-lime"
                  />
                </div>

                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="py-2 px-4 rounded-full border border-border-subtle text-xs font-medium text-text-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="flex-1 py-2 rounded-full bg-primary-lime hover:bg-[#96E600] text-slate-950 text-xs font-medium transition-colors cursor-pointer"
                  >
                    {savingProfile ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
              </motion.div>
            </motion.div>
          )}

          {/* 2. PAYMENT METHODS MODAL */}
          {activeModal === "payment_methods" && (
            <motion.div
              key="modal-payment-methods"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={MODAL_SPRING}
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-card border border-border-subtle rounded-2xl w-full max-w-md p-4 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
              >
              <div className="flex justify-between items-center pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center">
                    <CreditCard size={16} />
                  </div>
                  <h3 className="text-sm font-medium text-text-primary">
                    Payment methods
                  </h3>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-7 h-7 rounded-full hover:bg-border-subtle flex items-center justify-center text-slate-400"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Mobile Money Notice */}
              <div className="space-y-3">
                <div className="p-3.5 bg-surface-raised rounded-xl border border-border-subtle space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary-lime"></span>
                    <span className="text-xs font-bold text-text-primary">Direct Mobile Money Payments</span>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    To pay a deposit, send mobile money to the pitch's payment number shown at checkout, then upload your receipt or enter the transaction reference.
                  </p>
                </div>
              </div>

              {/* Transactions list */}
              <div className="space-y-2 pt-2 border-t border-border-subtle">
                <span className="text-xs font-medium text-text-secondary block">
                  Recent transactions
                </span>
                <div className="space-y-1.5">
                  {bookings.filter(b => !user || b.playerId === user.uid || b.userId === user.uid).length === 0 ? (
                    <p className="text-[11px] text-text-tertiary text-center py-2.5 bg-surface-raised/40 rounded-[10px] border border-dashed border-border-subtle">
                      No recent transactions recorded yet.
                    </p>
                  ) : (
                    bookings
                      .filter(b => !user || b.playerId === user.uid || b.userId === user.uid)
                      .slice(0, 5)
                      .map((b) => (
                        <div key={b.id} className="p-2.5 bg-surface-raised rounded-[10px] flex justify-between items-center text-xs">
                          <div>
                            <p className="font-medium text-text-primary">
                              {b.turfName || b.pitchName || "Pitch Booking"}
                            </p>
                            <p className="text-[10px] text-slate-400">{b.date} · {b.paymentMethod || "Mobile Money"}</p>
                          </div>
                          <span className="font-semibold text-text-primary">
                            UGX {(b.totalPrice || b.price || 0).toLocaleString()}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
              </motion.div>
            </motion.div>
          )}

          {/* 3. NOTIFICATIONS MODAL */}
          {activeModal === "notifications" && (
            <motion.div
              key="modal-notifications"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={MODAL_SPRING}
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-card border border-border-subtle rounded-2xl w-full max-w-md p-4 shadow-2xl space-y-4"
              >
              <div className="flex justify-between items-center pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center">
                    <Bell size={16} />
                  </div>
                  <h3 className="text-sm font-medium text-text-primary">
                    Notification preferences
                  </h3>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-7 h-7 rounded-full hover:bg-border-subtle flex items-center justify-center text-slate-400"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-white/5">
                <div className="py-3 flex justify-between items-center gap-4">
                  <div className="min-w-0 flex-1 text-left">
                    <h4 className="text-xs font-semibold text-text-primary">
                      Slot availability alerts
                    </h4>
                    <p className="text-[11px] text-text-secondary mt-0.5 leading-relaxed">
                      Get notified in-app when subscribed slots free up.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <Toggle
                      checked={notifPreferences.slots}
                      onChange={() =>
                        setNotifPreferences({ ...notifPreferences, slots: !notifPreferences.slots })
                      }
                    />
                  </div>
                </div>

                <div className="py-3 flex justify-between items-center gap-4">
                  <div className="min-w-0 flex-1 text-left">
                    <h4 className="text-xs font-semibold text-text-primary">
                      Kickoff reminders
                    </h4>
                    <p className="text-[11px] text-text-secondary mt-0.5 leading-relaxed">
                      Reminders ahead of your confirmed pitch games.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <Toggle
                      checked={notifPreferences.reminders}
                      onChange={() =>
                        setNotifPreferences({
                          ...notifPreferences,
                          reminders: !notifPreferences.reminders,
                        })
                      }
                    />
                  </div>
                </div>

                {FEATURES.matchInvites && (
                  <div className="py-3 flex justify-between items-center gap-4">
                    <div className="min-w-0 flex-1 text-left">
                      <h4 className="text-xs font-semibold text-text-primary">
                        Match invites
                      </h4>
                      <p className="text-[11px] text-text-secondary mt-0.5 leading-relaxed">
                        When other squads invite you to a game.
                      </p>
                    </div>
                    <div className="shrink-0">
                      <Toggle
                        checked={notifPreferences.invites}
                        onChange={() =>
                          setNotifPreferences({ ...notifPreferences, invites: !notifPreferences.invites })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={savingNotifs}
                  onClick={handleSaveNotifs}
                  className="w-full py-2.5 rounded-full bg-primary-lime hover:bg-[#96E600] text-slate-950 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingNotifs ? "Saving..." : "Save preferences"}
                </button>
              </div>
              </motion.div>
            </motion.div>
          )}

          {/* 4. PRIVACY & SECURITY MODAL */}
          {activeModal === "privacy_security" && (
            <motion.div
              key="modal-privacy-security"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={MODAL_SPRING}
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-card border border-border-subtle rounded-2xl w-full max-w-md p-4 shadow-2xl space-y-4"
              >
              <div className="flex justify-between items-center pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center">
                    <Shield size={16} />
                  </div>
                  <h3 className="text-sm font-medium text-text-primary">
                    Privacy & security
                  </h3>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-7 h-7 rounded-full hover:bg-border-subtle flex items-center justify-center text-slate-400"
                >
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleSavePrivacy} className="space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    Profile visibility
                  </label>
                  <select
                    value={profileVisibility}
                    onChange={(e) =>
                      setProfileVisibility(e.target.value as "public" | "teams" | "private")
                    }
                    className="w-full h-11 min-h-11 px-3 rounded-[10px] bg-surface-raised border border-border-subtle text-sm text-text-primary focus:outline-none focus:border-primary-lime"
                  >
                    <option value="public">Public (Searchable by all players)</option>
                    {FEATURES.squads && (
                      <option value="teams">Squads only (Teammates only)</option>
                    )}
                    <option value="private">Hidden (Removed from player directory)</option>
                  </select>
                </div>

                {/* Account Security Controls */}
                <div className="pt-3 border-t border-border-subtle space-y-2.5">
                  <p className="text-xs font-semibold text-text-primary">Account security</p>

                  {/* Email verification row */}
                  <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text-primary">
                          Email verification
                        </p>
                        <p className="text-[11px] text-text-secondary truncate">
                          {user?.email || userProfile?.email || "No email linked"}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 inline-flex items-center gap-1 ${
                          emailVerified
                            ? "bg-[#22C55E]/15 text-[#15803D] dark:text-[#4ADE80]"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                        }`}
                      >
                        {emailVerified && <CheckCircle2 size={11} />}
                        {emailVerified ? "Verified" : "Unverified"}
                      </span>
                    </div>
                    {!emailVerified && user && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={sendingVerification}
                          onClick={handleResendVerification}
                          className="flex-1 py-1.5 px-3 rounded-lg bg-surface-card border border-border-subtle hover:border-primary-lime/50 text-[11px] font-bold text-text-primary cursor-pointer disabled:opacity-60"
                        >
                          {sendingVerification ? "Sending..." : "Send verification link"}
                        </button>
                        <button
                          type="button"
                          disabled={checkingVerified}
                          onClick={handleCheckVerification}
                          aria-label="Refresh verification status"
                          className="py-1.5 px-2.5 rounded-lg bg-surface-card border border-border-subtle text-[11px] font-bold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw size={12} className={checkingVerified ? "animate-spin" : ""} />
                          <span>Refresh</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Sign-in method & password reset */}
                  <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-primary">
                        {isPasswordUser ? "Password protection" : "Google Sign-In"}
                      </p>
                      <p className="text-[11px] text-text-secondary leading-snug">
                        {isPasswordUser
                          ? "Send a secure reset link to update your password."
                          : "Protected by your Google account security settings."}
                      </p>
                    </div>
                    {isPasswordUser && (
                      <button
                        type="button"
                        disabled={sendingReset}
                        onClick={handleSendPasswordReset}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-surface-card border border-border-subtle hover:border-primary-lime/50 text-[11px] font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <KeyRound size={12} />
                        <span>{sendingReset ? "Sending..." : "Reset"}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingPrivacy}
                    className="w-full py-2.5 rounded-full bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingPrivacy ? "Saving..." : "Save privacy settings"}
                  </button>
                </div>
              </form>
              </motion.div>
            </motion.div>
          )}

          {/* 5. HELP & SUPPORT MODAL */}
          {activeModal === "help_support" && (
            <motion.div
              key="modal-help-support"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={MODAL_SPRING}
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-card border border-border-subtle rounded-2xl w-full max-w-md p-4 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
              >
              <div className="flex justify-between items-center pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary-lime/15 text-primary-lime flex items-center justify-center">
                    <HelpCircle size={16} />
                  </div>
                  <h3 className="text-sm font-medium text-text-primary">
                    Help & support
                  </h3>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-7 h-7 rounded-full hover:bg-border-subtle flex items-center justify-center text-slate-400"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Interactive App Tour launcher inside Help modal */}
              <div className="p-3.5 rounded-xl bg-primary-lime/10 border border-primary-lime/30 flex items-center justify-between gap-3 text-left">
                <div className="space-y-0.5 min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-primary-lime flex items-center gap-1">
                    <Sparkles size={12} />
                    How it works
                  </span>
                  <p className="text-xs font-bold text-text-primary">
                    Need a quick refresher on using Pitchly?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    startWalkthrough();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer transition-all active:scale-95 shadow-xs"
                >
                  <Compass size={13} />
                  <span>Open</span>
                </button>
              </div>

              {/* FAQs */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-text-secondary block">
                  Frequently asked questions
                </span>
                {[
                  {
                    q: "How do slot alerts work?",
                    a: "When a pitch slot you subscribed to is cancelled or released by another player, it appears in your active slot alerts so you can grab it right away.",
                  },
                  {
                    q: "What is the cancellation policy?",
                    a: "Unpaid holds and unconfirmed payments can be cancelled directly in Bookings. For confirmed or deposit-paid matches, message the Pitch Manager or contact Pitchly Support.",
                  },
                ].map((faq, idx) => {
                  const isOpen = faqOpenIndex === idx;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-border-subtle overflow-hidden text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setFaqOpenIndex(isOpen ? null : idx)}
                        className="w-full p-3 bg-surface-raised text-left flex justify-between items-center"
                      >
                        <span className="font-medium text-text-primary">{faq.q}</span>
                        <ChevronRight
                          size={14}
                          className={`text-slate-400 transition-transform ${
                            isOpen ? "rotate-90" : ""
                          }`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            key={`faq-body-${idx}`}
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                            className="overflow-hidden"
                          >
                            <div className="p-3 bg-surface-card text-text-secondary border-t border-border-subtle">
                              {faq.a}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              {/* Contact Support */}
              <div className="pt-2 border-t border-border-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-secondary">
                    Contact support team
                  </span>
                  <span className="text-[11px] text-text-tertiary">
                    We usually reply within a day.
                  </span>
                </div>

                <div className="p-3 bg-surface-raised rounded-xl border border-border-subtle space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Mail size={16} className="text-primary-lime shrink-0" />
                      <span className="text-xs font-medium text-text-primary truncate">
                        {SUPPORT_EMAIL}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyEmail}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-surface-card border border-border-subtle hover:border-primary-lime/40 transition-colors flex items-center gap-1 text-text-secondary hover:text-text-primary cursor-pointer"
                        title="Copy email address"
                      >
                        <Copy size={12} />
                        {copiedEmail ? "Copied" : "Copy"}
                      </button>
                      <a
                        href={getSupportMailto("Pitchly Support Request")}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-primary-lime text-accent-text hover:bg-[#96E600] transition-colors flex items-center gap-1 cursor-pointer font-bold"
                      >
                        <Mail size={12} />
                        Email
                      </a>
                    </div>
                  </div>

                  {hasWhatsApp() && (
                    <div className="pt-2 border-t border-border-subtle flex items-center justify-between">
                      <span className="text-xs text-text-secondary">WhatsApp</span>
                      <a
                        href={getWhatsAppUrl("Hello Pitchly Support, I need help with...") || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 text-[11px] font-medium rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
                      >
                        Chat on WhatsApp
                      </a>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    navigate("/support");
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-xs font-bold text-text-primary flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <MessageSquare size={14} className="text-primary-lime" />
                  <span>Open Support Tickets & Help Center</span>
                </button>
              </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
};

export default Profile;
