import React, { useEffect, useState, useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Booking, BookingStatus, PaymentMethod, ReportTargetType } from "../../types";
import { formatCutoffLabel, formatKampalaTime } from "../../utils/paymentCutoff";
import { bookingService } from "../../services/bookingService";
import { TAB_SPRING } from "../../utils/motion";

export const isBookingStale = (booking: Booking): boolean => {
  if (bookingService.isPaymentCutoffPassed(booking)) {
    return true;
  }
  const isPending =
    booking.status === BookingStatus.PENDING_PAYMENT ||
    booking.status === BookingStatus.PENDING ||
    (booking.status as any) === 'PENDING_PAYMENT' ||
    (booking.status as any) === 'PENDING';
  if (!isPending) return false;
  const hasProof = Boolean(booking.paymentProofUrl || (booking as any).transactionRef);
  if (hasProof) return false;
  if (!booking.holdExpiresAt) return false;
  return new Date(booking.holdExpiresAt).getTime() < Date.now();
};

export const buildOwnerConfirmUpdates = (
  booking: Booking,
  nowIso: string = new Date().toISOString()
): Partial<Booking> => {
  const updates: Partial<Booking> = {
    status: BookingStatus.CONFIRMED,
    updatedAt: nowIso,
    approvedAt: nowIso,
  };
  if ((booking as any).bookingTier === 'DEPOSIT') {
    updates.status = BookingStatus.DEPOSIT_PAID;
    updates.paymentStatus = "PARTIAL";
  } else {
    updates.status = BookingStatus.CONFIRMED;
    if (booking.status === BookingStatus.PAYMENT_SUBMITTED || booking.paymentStatus === "SUBMITTED") {
      updates.paymentStatus = "PAID";
    }
  }
  return updates;
};
import { ReportModal } from "../ReportModal";
import { OwnerService } from "../../services/owner";
import { chatService } from "../../services/chatService";
import { useUser } from "../../context/UserContext";
import { useNavigate } from "react-router-dom";
import { formatBookingDate } from "../../lib/dateUtils";
import {
  Check,
  X,
  Search,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Banknote,
  Smartphone,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Image,
  Info,
  Calendar,
  User,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Phone,
  Clock,
  MapPin,
  Filter,
  DollarSign,
  Loader2,
  MessageSquare,
  Mail,
  FileText,
  Sparkles,
  Copy,
  ExternalLink,
  QrCode
} from "lucide-react";

export const BookingManager: React.FC = () => {
  const { user, loading: authLoading } = useUser();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState<
    "ALL" | "PENDING" | "CONFIRMED" | "TENTATIVE" | "CANCELLED" | "PAYMENT_REVIEWS"
  >("ALL");
  const [reportTarget, setReportTarget] = useState<{ type: ReportTargetType; id: string } | null>(null);
  const [activeReportMenu, setActiveReportMenu] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [declineModalBooking, setDeclineModalBooking] = useState<Booking | null>(null);
  const [selectedDeclineReason, setSelectedDeclineReason] = useState<string>("Slot already reserved / double-booked");
  const [customDeclineReason, setCustomDeclineReason] = useState<string>("");
  const [viewDetailsBooking, setViewDetailsBooking] = useState<Booking | null>(null);
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    title: string;
    message: string;
  } | null>(null);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(
    null,
  );
  const [thisMonthOnly, setThisMonthOnly] = useState(false);
  const [releasingBatch, setReleasingBatch] = useState(false);
  const [viewMode, setViewMode] = useState<"bookings" | "payments">("bookings");
  const [activePaymentBucket, setActivePaymentBucket] = useState<"SUBMITTED" | "CASH" | "UNPAID">("SUBMITTED");
  const [conflictConfirmModal, setConflictConfirmModal] = useState<{
    booking: Booking;
    mode: "ACTION_CONFIRM" | "RESERVATION_CONFIRM";
  } | null>(null);

  // Detect overlapping slot conflicts across active bookings
  const conflictingBookingIds = useMemo(() => {
    const conflictIds = new Set<string>();
    const activeList = bookings.filter((b) => {
      const isInactive =
        b.status === BookingStatus.CANCELLED ||
        b.status === BookingStatus.REJECTED ||
        b.status === BookingStatus.PREEMPTED ||
        (b.status as any) === 'CANCELLED' ||
        (b.status as any) === 'REJECTED' ||
        (b.status as any) === 'PREEMPTED' ||
        isBookingStale(b) ||
        bookingService.isHoldExpired(b);
      return !isInactive;
    });

    for (let i = 0; i < activeList.length; i++) {
      const b1 = activeList[i];
      const p1 = b1.pitchId || b1.turfId;
      const s1 = Array.isArray(b1.slots) && b1.slots.length > 0 ? b1.slots : [b1.time];
      for (let j = i + 1; j < activeList.length; j++) {
        const b2 = activeList[j];
        const p2 = b2.pitchId || b2.turfId;
        if (p1 && p2 && p1 === p2 && b1.date === b2.date) {
          const s2 = Array.isArray(b2.slots) && b2.slots.length > 0 ? b2.slots : [b2.time];
          const overlaps = s1.some((slot) => s2.includes(slot));
          if (overlaps) {
            conflictIds.add(b1.id);
            conflictIds.add(b2.id);
          }
        }
      }
    }
    return conflictIds;
  }, [bookings]);

  const handleChatPlayer = async (booking: Booking) => {
    if (!user) return;
    const targetPlayerId = (booking.playerId || booking.userId || "").trim();
    if (!targetPlayerId) {
      setToast({
        type: "error",
        title: "Message unavailable",
        message: "This booking is not linked to a player account.",
      });
      return;
    }
    const turfName = booking.pitchName || booking.turfName || "";
    const pitchId = booking.pitchId || booking.turfId || "";
    const playerName = booking.userName || "";
    const ownerName = user.displayName || "";
    try {
      const convId = await chatService.getOrCreateDirectConversation(
        user.uid,
        targetPlayerId,
        {
          ...(turfName ? { turfName } : {}),
          ...(pitchId ? { pitchId } : {}),
          participantDetails: {
            [targetPlayerId]: {
              ...(playerName ? { name: playerName } : {}),
              role: "Player",
            },
            ...(ownerName
              ? {
                  [user.uid]: {
                    name: ownerName,
                    ...(user.photoURL ? { avatar: user.photoURL } : {}),
                    role: "Pitch manager",
                  },
                }
              : {}),
          },
        }
      );
      navigate(`/owner?tab=Messages&conv=${encodeURIComponent(convId)}`);
    } catch (err) {
      console.error("Failed to create direct conversation:", err);
      setToast({
        type: "error",
        title: "Could not open messages",
        message: "Please check your connection and try again.",
      });
    }
  };

  const isThisMonth = (dateStr?: string) => {
    if (!dateStr) return false;
    const now = new Date();
    const parts = dateStr.split('-');
    if (parts.length >= 2) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      if (!isNaN(year) && !isNaN(month)) {
        return year === now.getFullYear() && month === (now.getMonth() + 1);
      }
    }
    const bDate = new Date(dateStr);
    if (isNaN(bDate.getTime())) return false;
    return bDate.getFullYear() === now.getFullYear() && bDate.getMonth() === now.getMonth();
  };

  useEffect(() => {
    if (authLoading) return;
    if (user?.uid) {
      // Real-time listener for owner bookings
      const unsubscribe = bookingService.subscribeByOwner(user.uid, (data) => {
        setBookings(data);
      });
      return () => unsubscribe();
    } else {
      loadBookings();
    }
  }, [user?.uid, authLoading]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Periodic 30-second sweep for unconfirmed payment cutoffs on owner bookings
  useEffect(() => {
    if (!user?.uid) return;
    const interval = setInterval(() => {
      bookingService.runCutoffSweep(bookings, user.uid).catch(console.warn);
    }, 30000);
    return () => clearInterval(interval);
  }, [user?.uid, bookings]);

  const loadBookings = async () => {
    const data = await OwnerService.getBookings();
    setBookings(data);
  };

  const prefersReducedMotion = useReducedMotion();
  const [justConfirmedId, setJustConfirmedId] = useState<string | null>(null);
  const [exitActionById, setExitActionById] = useState<Record<string, "approved" | "rejected">>({});

  const handleAction = async (
    booking: Booking,
    action: "CONFIRMED" | "CANCELLED" | "REJECTED" | "CHECKED_IN",
    customReason?: string,
    skipConflictCheck = false
  ) => {
    if (action === "CONFIRMED") {
      if (bookingService.isPaymentCutoffPassed(booking)) {
        setToast({
          type: "error",
          title: "Cutoff Expired",
          message: "The confirmation cutoff has passed. The slot was released."
        });
        bookingService.autoCancelUnconfirmedPayment(booking.id).catch(console.warn);
        return;
      }
      if (isBookingStale(booking)) {
        setToast({
          type: "error",
          title: "Booking Expired",
          message: "This pending booking has expired and its slot was released. It cannot be confirmed."
        });
        return;
      }
      if (!skipConflictCheck && conflictingBookingIds.has(booking.id)) {
        setConflictConfirmModal({ booking, mode: "ACTION_CONFIRM" });
        return;
      }
    }
    setProcessingId(booking.id);
    const reasonToUse = customReason || rejectReason || (action === "REJECTED" ? "Payment rejected by Pitch Manager" : "Booking cancelled");
    
    const updates: Partial<Booking> = {
      status: action as BookingStatus,
      updatedAt: new Date().toISOString()
    };

    if (action === "CONFIRMED") {
      Object.assign(updates, buildOwnerConfirmUpdates(booking));
    } else if (action === "CHECKED_IN") {
      updates.status = BookingStatus.CHECKED_IN;
    } else if (action === "REJECTED" || action === "CANCELLED") {
      updates.status = action === "REJECTED" ? BookingStatus.REJECTED : BookingStatus.CANCELLED;
      updates.rejectionReason = reasonToUse;
      updates.reviewedAt = new Date().toISOString();
    }

    const previousBooking = bookings.find((b) => b.id === booking.id) ?? booking;
    try {
      const previousStatus = previousBooking.status;

      if (action === "CONFIRMED") {
        setExitActionById((prev) => ({ ...prev, [booking.id]: "approved" }));
      } else if (action === "REJECTED" || action === "CANCELLED") {
        setExitActionById((prev) => ({ ...prev, [booking.id]: "rejected" }));
      }

      // Optimistic update immediately for zero-lag UI response
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, ...updates } : b)),
      );

      if (action === "CONFIRMED") {
        setJustConfirmedId(booking.id);
        setTimeout(() => setJustConfirmedId(null), 3000);
      }

      await bookingService.update(booking.id, updates);

      const wasPendingOrSubmitted =
        previousStatus === BookingStatus.PAYMENT_SUBMITTED ||
        previousStatus === BookingStatus.PENDING_PAYMENT;

      if (
        wasPendingOrSubmitted &&
        (updates.status === BookingStatus.CONFIRMED ||
          updates.status === BookingStatus.DEPOSIT_PAID)
      ) {
        await bookingService.notifyPlayerOfOwnerDecision(booking, "APPROVED");
      } else if (
        wasPendingOrSubmitted &&
        updates.status === BookingStatus.REJECTED
      ) {
        await bookingService.notifyPlayerOfOwnerDecision(booking, "DECLINED");
      } else if (updates.status === BookingStatus.CANCELLED) {
        await bookingService.notifyPlayerOfOwnerDecision(booking, "CANCELLED");
      }

      if (action === "CONFIRMED") {
        setToast({
          type: "success",
          title: "Booking Confirmed",
          message: `Match for ${booking.userName || "Player"} on ${booking.date} (${booking.time}) is confirmed.`
        });
      } else if (action === "CHECKED_IN") {
        setToast({
          type: "success",
          title: "Player Checked In",
          message: `${booking.userName || "Player"} is checked in for the match.`
        });
      } else {
        setToast({
          type: "info",
          title: action === "REJECTED" ? "Booking Declined" : "Booking Cancelled",
          message: `Reservation slot has been freed up successfully.`
        });
      }
    } catch (e: any) {
      console.error("Booking action failed:", e);
      // Restore only this booking's exact previous state
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? previousBooking : b)),
      );
      setJustConfirmedId((prev) => (prev === booking.id ? null : prev));
      setToast({
        type: "error",
        title: "Update Failed",
        message: e?.message || "Could not update booking. Please try again."
      });
    } finally {
      setProcessingId(null);
      setRejectingId(null);
      setRejectReason("");
    }
  };

  const handleMarkPaid = async (booking: Booking) => {
    setProcessingId(booking.id);
    const updates: Partial<Booking> = {
      paymentStatus: "PAID",
      updatedAt: new Date().toISOString()
    };
    const previousBooking = bookings.find((b) => b.id === booking.id) ?? booking;
    try {
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, ...updates } : b)),
      );
      await bookingService.update(booking.id, updates);
      setToast({
        type: "success",
        title: "Payment Received",
        message: `Marked booking for ${booking.userName || "Player"} as PAID.`
      });
    } catch (e: any) {
      console.error("Failed to mark booking as paid:", e);
      // Restore only this booking's exact previous state
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? previousBooking : b)),
      );
      setToast({
        type: "error",
        title: "Payment Update Failed",
        message: e?.message || "Could not update payment status."
      });
    } finally {
      setProcessingId(null);
    }
  };

  const getWhatsAppUrl = (phone?: string) => {
    if (!phone) return null;
    const digits = phone.replace(/\D/g, '');
    if (!digits) return null;
    const intlDigits = digits.startsWith('0') ? '256' + digits.slice(1) : digits;
    return `https://wa.me/${intlDigits}`;
  };

  const handleConfirmReservation = async (booking: Booking, skipConflictCheck = false) => {
    if (isBookingStale(booking) || bookingService.isHoldExpired(booking)) {
      setToast({
        type: "error",
        title: "Reservation Expired",
        message: "This reservation hold has expired and cannot be confirmed."
      });
      return;
    }
    if (!skipConflictCheck && conflictingBookingIds.has(booking.id)) {
      setConflictConfirmModal({ booking, mode: "RESERVATION_CONFIRM" });
      return;
    }
    setProcessingId(booking.id);
    try {
      await bookingService.confirmUnpaidReservation(booking as any);
      const bAny = booking as any;
      const totalAmount = Number(bAny.totalAmount || bAny.totalPrice || booking.price || 0);
      const balanceDue = bAny.balanceDue ?? totalAmount;
      setExitActionById((prev) => ({ ...prev, [booking.id]: "approved" }));
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? {
          ...b,
          status: BookingStatus.CONFIRMED,
          paymentStatus: 'UNPAID',
          balanceDue: balanceDue,
          approvedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        } : b))
      );
      setToast({
        type: "success",
        title: "Reservation Confirmed",
        message: `Reservation for ${booking.userName || "Player"} on ${booking.date} (${booking.time}) is confirmed.`
      });
    } catch (err: any) {
      console.error("Failed to confirm unpaid reservation:", err);
      setToast({
        type: "error",
        title: "Confirmation Failed",
        message: err.message === 'RESERVATION_EXPIRED' ? 'This reservation has expired.' : (err.message || 'Could not confirm reservation.')
      });
    } finally {
      setProcessingId(null);
    }
  };

  const filtered = bookings.filter((b) => {
    const matchMonth = !thisMonthOnly || isThisMonth(b.date);
    if (!matchMonth) return false;

    if (filter === "PAYMENT_REVIEWS") return b.status === BookingStatus.PAYMENT_SUBMITTED;
    if (filter === "TENTATIVE") return b.status === BookingStatus.TENTATIVE;
    const matchStatus =
      filter === "ALL" ||
      b.status === filter ||
      (filter === "PENDING" && (b.status === BookingStatus.PENDING_PAYMENT || b.status === BookingStatus.PENDING));
    const matchSearch =
      !searchQuery ||
      (b.userName || "")
        .toLowerCase()
        .includes((searchQuery || "").toLowerCase()) ||
      (b.id || "").toLowerCase().includes((searchQuery || "").toLowerCase());
    return matchStatus && matchSearch;
  });

  const paymentBookings = thisMonthOnly
    ? bookings.filter((b) => isThisMonth(b.date))
    : bookings;

  const screenshotSubmittedBookings = paymentBookings.filter(
    (b) => b.paymentStatus === "SUBMITTED" || b.status === BookingStatus.PAYMENT_SUBMITTED
  );
  const cashBookings = paymentBookings.filter(
    (b) => b.paymentMethod === PaymentMethod.CASH
  );
  const unpaidBookings = paymentBookings.filter(
    (b) => (b.paymentStatus === "UNPAID" || b.status === BookingStatus.PENDING_PAYMENT) && b.paymentMethod !== PaymentMethod.CASH
  );

  const activeBucketBookings =
    activePaymentBucket === "SUBMITTED"
      ? screenshotSubmittedBookings
      : activePaymentBucket === "CASH"
      ? cashBookings
      : unpaidBookings;

  return (
    <div className="space-y-6 animate-fadeIn font-sans w-full">
      {/* Dynamic Toast Feedback Banner */}
      {toast && (
        <div
          className={`p-3.5 sm:p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-lg transition-all animate-fadeIn ${
            toast.type === "success"
              ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]"
              : toast.type === "error"
              ? "bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]"
              : "bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#38BDF8]"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {toast.type === "success" ? (
              <CheckCircle size={18} className="shrink-0 text-[#22C55E]" />
            ) : toast.type === "error" ? (
              <AlertCircle size={18} className="shrink-0 text-[#EF4444]" />
            ) : (
              <Info size={18} className="shrink-0 text-[#38BDF8]" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-black tracking-wide">{toast.title}</p>
              <p className="text-[11px] opacity-90 truncate">{toast.message}</p>
            </div>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Top Segmented Header View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-card border border-border-subtle p-2 sm:p-2.5 rounded-2xl card-elevated">
        <div className="flex items-center gap-1 p-1 bg-surface-raised rounded-xl border border-border-subtle/80 tab-track-premium w-full sm:w-auto">
          <button
            onClick={() => setViewMode("bookings")}
            className={`relative flex-1 sm:flex-initial px-4 h-9 text-xs font-extrabold rounded-lg transition-colors text-center select-none active:scale-[0.98] cursor-pointer flex items-center justify-center ${
              viewMode === "bookings"
                ? "text-black"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {viewMode === "bookings" && (
              <motion.span
                layoutId="owner-bm-viewmode"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
              />
            )}
            <span className="relative z-10">Match Bookings</span>
          </button>
          <button
            onClick={() => setViewMode("payments")}
            className={`relative flex-1 sm:flex-initial px-4 h-9 text-xs font-extrabold rounded-lg transition-colors text-center select-none active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 ${
              viewMode === "payments"
                ? "text-black"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {viewMode === "payments" && (
              <motion.span
                layoutId="owner-bm-viewmode"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
              />
            )}
            <span className="relative z-10">Payment Records</span>
            {screenshotSubmittedBookings.length > 0 && (
              <span className={`relative z-10 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                viewMode === "payments" ? "bg-black text-primary-lime" : "bg-[#38BDF8] text-white"
              }`}>
                {screenshotSubmittedBookings.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setThisMonthOnly(!thisMonthOnly)}
            className={`flex-1 sm:flex-initial px-3.5 h-9 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
              thisMonthOnly
                ? "bg-primary-lime/15 border-primary-lime text-primary-lime"
                : "bg-surface-raised border-border-subtle text-text-secondary hover:text-text-primary"
            }`}
          >
            <Calendar size={13} />
            <span>This Month Only</span>
          </button>

          <button
            onClick={async () => {
              setReleasingBatch(true);
              try {
                const res = await bookingService.autoReleasePendingBookings();
                if (res.releasedCount > 0) {
                  setToast({
                    type: "success",
                    title: "Pending Slots Released",
                    message: `Successfully released ${res.releasedCount} expired pending booking(s) back to schedule.`
                  });
                } else {
                  setToast({
                    type: "info",
                    title: "Schedule Up to Date",
                    message: "No expired pending bookings found beyond the 15-minute window."
                  });
                }
              } catch (err: any) {
                setToast({
                  type: "error",
                  title: "Release Error",
                  message: err.message || "Failed to run auto-release check."
                });
              } finally {
                setReleasingBatch(false);
              }
            }}
            disabled={releasingBatch}
            className="flex-1 sm:flex-initial px-3.5 h-9 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 border border-border-subtle bg-surface-raised hover:bg-[#EF4444]/15 hover:border-[#EF4444]/30 hover:text-[#EF4444] text-text-secondary cursor-pointer active:scale-95 disabled:opacity-50"
            title="Scan and release bookings with pending payment over 15 minutes"
          >
            {releasingBatch ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />}
            <span className="hidden sm:inline">Release Expired (15m)</span>
            <span className="sm:hidden">Auto-Release</span>
          </button>
        </div>
      </div>

      {/* VIEW MODE 1: BOOKINGS LIST */}
      {viewMode === "bookings" ? (
        <div className="space-y-4 sm:space-y-6">
          {/* Quick Metrics Bar: 1 col on mobile, 3 cols on tablet/desktop */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-surface-card rounded-2xl p-4 sm:p-5 text-center border border-border-subtle card-premium-hover flex sm:flex-col items-center justify-between sm:justify-center">
              <p className="text-[10px] sm:text-[11px] font-bold text-text-secondary uppercase tracking-wider order-1 sm:order-2 sm:mt-1">
                Pending Bookings
              </p>
              <p className="text-xl sm:text-2xl font-black text-[#38BDF8] order-2 sm:order-1 tabular-nums">
                {bookings.filter((b) => b.status === "PENDING" || b.status === BookingStatus.PENDING_PAYMENT).length}
              </p>
            </div>
            <div className="bg-surface-card rounded-2xl p-4 sm:p-5 text-center border border-border-subtle card-premium-hover flex sm:flex-col items-center justify-between sm:justify-center">
              <p className="text-[10px] sm:text-[11px] font-bold text-text-secondary uppercase tracking-wider order-1 sm:order-2 sm:mt-1">
                Confirmed Matches
              </p>
              <p className="text-xl sm:text-2xl font-black text-[#22C55E] order-2 sm:order-1 tabular-nums">
                {bookings.filter((b) => b.status === "CONFIRMED" || b.status === "CHECKED_IN").length}
              </p>
            </div>
            <div className="bg-surface-card rounded-2xl p-4 sm:p-5 text-center border border-border-subtle card-premium-hover flex sm:flex-col items-center justify-between sm:justify-center">
              <p className="text-[10px] sm:text-[11px] font-bold text-text-secondary uppercase tracking-wider order-1 sm:order-2 sm:mt-1">
                Cancelled / Rejected
              </p>
              <p className="text-xl sm:text-2xl font-black text-[#EF4444] order-2 sm:order-1 tabular-nums">
                {bookings.filter((b) => b.status === "CANCELLED" || b.status === "REJECTED").length}
              </p>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col md:flex-row gap-3 justify-between">
            {/* Filter Pills */}
            <div className="flex items-center gap-1 p-1 bg-surface-raised/85 border border-border-subtle rounded-xl tab-track-premium overflow-x-auto no-scrollbar">
              {(
                [
                  "ALL",
                  "PENDING",
                  "CONFIRMED",
                  "TENTATIVE",
                  "PAYMENT_REVIEWS",
                  "CANCELLED",
                ] as const
              ).map((f) => {
                const isActive = filter === f;
                return (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`relative px-3.5 h-8 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer active:scale-[0.98] ${
                      isActive
                        ? "text-black font-extrabold"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="owner-bm-filter"
                        transition={TAB_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">
                      {f === "PAYMENT_REVIEWS" ? "Payment Reviews" : f.charAt(0) + f.slice(1).toLowerCase()}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="relative flex-1 md:max-w-xs">
              <Search
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-tertiary"
              />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player or ID..."
                className="w-full bg-surface-card border border-border-subtle text-text-primary rounded-lg pl-9 pr-4 h-11 min-h-11 text-base font-semibold outline-none focus:border-border-prominent transition-all placeholder:text-text-tertiary"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary text-xs"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Bookings Card List */}
          {filtered.length === 0 ? (
            <div className="text-center py-16 text-text-secondary bg-surface-card rounded-2xl border border-border-subtle">
              <Calendar size={40} className="mx-auto mb-3 opacity-40 text-text-tertiary" />
              <p className="text-sm font-bold text-text-primary">
                {filter === "PAYMENT_REVIEWS"
                  ? "No payment review requests pending"
                  : "No bookings found matching filters"}
              </p>
              <p className="text-xs text-text-tertiary mt-1">
                Try switching the filter or clearing the search query.
              </p>
            </div>
          ) : (
            <div className="relative overflow-x-hidden grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4.5">
              <AnimatePresence mode="popLayout" initial={false} custom={exitActionById}>
                {filtered.map((booking) => {
                  const isConfirmed = booking.status === "CONFIRMED" || booking.status === "CHECKED_IN";
                  const isPending = booking.status === "PENDING" || booking.status === BookingStatus.PENDING_PAYMENT;
                  const isCancelled = booking.status === "CANCELLED" || booking.status === "REJECTED";
                  const isPaymentReview = booking.status === BookingStatus.PAYMENT_SUBMITTED;
                  const isTentative = booking.status === BookingStatus.TENTATIVE;
                  const isHoldExpired = isTentative && bookingService.isHoldExpired(booking);
                  const isStale = isBookingStale(booking);
                  const isOpenTentative = isTentative && !isHoldExpired && !isStale;
                  const hasConflict = conflictingBookingIds.has(booking.id);
                  const isJustConfirmed = justConfirmedId === booking.id;
                  const bookingRef = (booking.id || "").slice(-6).toUpperCase();
                  const playerDisplayName = booking.userName || (booking as any).playerName || "Player";
                  const playerPhoneNum = booking.playerPhone || (booking as any).userPhone;
                  const playerEmailAddr = booking.playerEmail || (booking as any).userEmail;
                  const isExpanded = expandedBookingId === booking.id;

                  // Determine formatted date
                  const formattedDateStr = (() => {
                    try {
                      return formatBookingDate(booking.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
                    } catch (e) {
                      return booking.date || "Match Date";
                    }
                  })();

                  return (
                    <motion.div
                      key={booking.id}
                      layout="position"
                      custom={exitActionById}
                      variants={{
                        initial: {
                          opacity: 0,
                          y: prefersReducedMotion ? 0 : 10,
                          scale: prefersReducedMotion ? 1 : 0.985,
                        },
                        animate: {
                          opacity: 1,
                          x: 0,
                          y: 0,
                          scale: 1,
                        },
                        exit: (actionsMap: Record<string, "approved" | "rejected">) => {
                          const action = actionsMap?.[booking.id];
                          if (prefersReducedMotion) {
                            return { opacity: 0, transition: { duration: 0.12 } };
                          }
                          if (action === "approved") {
                            return {
                              opacity: 0,
                              x: 36,
                              scale: 0.96,
                              transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                            };
                          }
                          if (action === "rejected") {
                            return {
                              opacity: 0,
                              x: -36,
                              scale: 0.96,
                              transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                            };
                          }
                          return {
                            opacity: 0,
                            scale: 0.97,
                            transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
                          };
                        },
                      }}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      transition={{
                        layout: prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 420, damping: 34, mass: 0.85 },
                        opacity: { duration: 0.2 },
                        y: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                        scale: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                      }}
                      className={`bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors duration-300 shadow-sm flex flex-col justify-between gap-3.5 relative overflow-hidden ${
                        isJustConfirmed
                          ? "border-[#22C55E] ring-2 ring-[#22C55E]/40 bg-[#22C55E]/5 shadow-lg shadow-[#22C55E]/10"
                          : isPending
                          ? "border-primary-lime/40 hover:border-primary-lime/70 shadow-sm shadow-primary-lime/5"
                          : isConfirmed
                          ? "border-[#22C55E]/30 hover:border-[#22C55E]/50"
                          : "border-border-subtle hover:border-border-prominent"
                      }`}
                    >
                    {/* Top Accent Strip for Pending Approvals */}
                    {isPending && (
                      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-lime via-[#38BDF8] to-primary-lime" />
                    )}

                    {/* Header: Player Info, Booking Ref & Status Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 bg-surface-raised rounded-xl flex items-center justify-center border border-border-subtle text-primary-lime font-black text-base shrink-0">
                          {playerDisplayName.charAt(0).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm sm:text-base font-extrabold text-text-primary truncate">
                              {playerDisplayName}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 mt-0.5 text-xs text-text-secondary flex-wrap">
                            <span className="font-mono text-[10px] font-bold bg-surface-raised px-1.5 py-0.5 rounded border border-border-subtle text-text-tertiary">
                              #{bookingRef}
                            </span>
                            <span className="flex items-center gap-1 text-[11px] text-text-secondary font-medium">
                              <Clock size={12} className="text-primary-lime shrink-0" />
                              <span>{formattedDateStr} · {booking.time}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {(() => {
                        const isTentative = booking.status === BookingStatus.TENTATIVE;
                        const isHoldExpired = isTentative && bookingService.isHoldExpired(booking);
                        const isPreempted = booking.status === BookingStatus.PREEMPTED;
                        const isDepositPaid = booking.status === BookingStatus.DEPOSIT_PAID;
                        const isDepositAwaitingVerification = (booking.status === BookingStatus.PAYMENT_SUBMITTED || booking.status === BookingStatus.PENDING_PAYMENT) && (booking as any).bookingTier === 'DEPOSIT';
                        const isExpiredPending = isPending && bookingService.isPendingBookingExpired(booking);
                        const pendingRemMs = isPending ? bookingService.getRemainingPaymentTimeMs(booking) : 0;
                        const isConfirmedTentative = isConfirmed && (booking as any).bookingTier === 'TENTATIVE';
                        const balanceDueAmount = (booking as any).balanceDue ?? (((booking as any).totalAmount || (booking as any).totalPrice || booking.price || 0));
                        return (
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0 border ${
                              isStale
                                ? "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30"
                                : isPreempted
                                ? "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30"
                                : isHoldExpired
                                ? "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30"
                                : isTentative
                                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                : isConfirmedTentative
                                ? "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30"
                                : isDepositPaid
                                ? "bg-primary-lime/15 text-primary-lime border-primary-lime/30"
                                : isDepositAwaitingVerification
                                ? "bg-[#FACC15]/15 text-[#FACC15] border-[#FACC15]/30"
                                : isConfirmed
                                ? "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30"
                                : isExpiredPending
                                ? "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30"
                                : isPending
                                ? "bg-[#FACC15]/15 text-[#FACC15] border-[#FACC15]/30"
                                : isPaymentReview
                                ? "bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30"
                                : "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30"
                            }`}
                          >
                            {isStale
                              ? "Expired – slot released"
                              : isPreempted
                              ? "Reallocated"
                              : isHoldExpired
                              ? "Expired"
                              : isTentative
                              ? "Unpaid reservation · pay at the pitch"
                              : isConfirmedTentative
                              ? `Confirmed · pay UGX ${balanceDueAmount.toLocaleString()} at the pitch`
                              : isDepositPaid
                              ? "Deposit Paid"
                              : isDepositAwaitingVerification
                              ? "Awaiting Verification"
                              : isExpiredPending
                              ? "Expired (15m Unpaid)"
                              : isPending
                              ? `Awaiting Pay (${Math.max(1, Math.ceil(pendingRemMs / 60000))}m)`
                              : isPaymentReview
                              ? "Review MoMo"
                              : booking.status}
                          </span>
                        );
                      })()}
                    </div>

                    {/* Possible double booking conflict banner */}
                    {hasConflict && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold">
                        <AlertCircle size={14} className="shrink-0 text-amber-400" />
                        <span>Possible double booking</span>
                      </div>
                    )}

                    {/* Rich Facility, Slot & Pricing Specification Grid */}
                    <div className="bg-surface-raised/70 rounded-xl p-3 sm:p-3.5 border border-border-subtle space-y-2.5 text-xs">
                      {/* Facility & Pitch Format */}
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-border-subtle/60">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider block">
                            Facility / Arena
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-xs sm:text-sm font-extrabold text-text-primary truncate">
                              {booking.turfName || booking.pitchName || "Pitch"}
                            </span>
                          </div>
                          <p className="text-[11px] text-text-secondary flex items-center gap-1 mt-0.5">
                            <MapPin size={11} className="text-primary-lime shrink-0" />
                            <span className="truncate">{booking.location || "Location not specified"}</span>
                            {booking.pitchFormat?.trim() ? (
                              <span className="text-text-tertiary font-bold">• {booking.pitchFormat.trim()}</span>
                            ) : null}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider block">
                            {booking.status === BookingStatus.TENTATIVE || (isConfirmed && (booking as any).bookingTier === 'TENTATIVE') ? "Due at Pitch" : "Total Fee"}
                          </span>
                          <div className="flex items-baseline justify-end gap-1 mt-0.5">
                            <span className="text-sm sm:text-base font-black text-primary-lime font-display tabular-nums">
                              UGX {(((booking as any).balanceDue ?? ((booking as any).totalAmount || (booking as any).totalPrice || booking.price || 0))).toLocaleString()}
                            </span>
                          </div>
                          <span className="text-[10px] text-text-tertiary font-medium block tabular-nums">
                            {booking.status === BookingStatus.TENTATIVE ? "Pay cash on arrival" : `UGX ${((booking.price || 0) / (booking.duration || 1)).toLocaleString()} / hr (${booking.duration || 1} hr)`}
                          </span>
                        </div>
                      </div>

                      {/* Payment Method & Payment Status Pill Row */}
                      <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-text-tertiary uppercase">Payment:</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-surface-card border border-border-subtle text-text-primary">
                            {booking.paymentMethod === PaymentMethod.CASH || !booking.paymentMethod ? (
                              <>
                                <Banknote size={12} className="text-[#22C55E]" />
                                <span>Cash at Pitch</span>
                              </>
                            ) : booking.paymentMethod === PaymentMethod.MTN ? (
                              <>
                                <Smartphone size={12} className="text-[#FFCC00]" />
                                <span>MTN MoMo</span>
                              </>
                            ) : booking.paymentMethod === PaymentMethod.AIRTEL ? (
                              <>
                                <Smartphone size={12} className="text-[#FF0000]" />
                                <span>Airtel Money</span>
                              </>
                            ) : (
                              <>
                                <Banknote size={12} className="text-primary-lime" />
                                <span>Digital Payment</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border tracking-wider ${
                              booking.paymentStatus === "PAID"
                                ? "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30"
                                : booking.paymentStatus === "SUBMITTED"
                                ? "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30"
                                : "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30"
                            }`}
                          >
                            {booking.paymentStatus === "PAID" ? "Paid" : booking.paymentStatus === "SUBMITTED" ? "Proof Submitted" : "Unpaid (Due at gate)"}
                          </span>
                        </div>
                      </div>

                      {/* Player Match Notes / Requirements (only shown when actually provided) */}
                      {Boolean((booking as any).notes?.trim()) && (
                        <div className="pt-2 border-t border-border-subtle/50 text-[11px] text-text-secondary flex items-start gap-1.5">
                          <Sparkles size={12} className="text-primary-lime shrink-0 mt-0.5" />
                          <p className="line-clamp-2">
                            <strong className="text-text-primary font-bold">Player Note:</strong>{" "}
                            {(booking as any).notes.trim()}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Direct Player Contact & Messaging Bar */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Direct Chat / Message Button */}
                        <button
                          onClick={() => handleChatPlayer(booking)}
                          className="px-2.5 py-1.5 bg-primary-lime/10 hover:bg-primary-lime/20 border border-primary-lime/30 text-primary-lime rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-xs"
                          title="Chat with Player"
                        >
                          <MessageSquare size={13} />
                          <span>Chat Player</span>
                        </button>

                        {/* Call Player Link */}
                        {playerPhoneNum ? (
                          <a
                            href={`tel:${playerPhoneNum.replace(/\s+/g, '')}`}
                            className="px-2.5 py-1.5 bg-surface-raised hover:bg-border-subtle border border-border-subtle rounded-lg text-xs font-bold text-text-primary flex items-center gap-1 transition-all active:scale-95"
                            title={`Call ${playerPhoneNum}`}
                          >
                            <Phone size={13} className="text-primary-lime" />
                            <span className="hidden sm:inline">{playerPhoneNum}</span>
                            <span className="sm:hidden">Call</span>
                          </a>
                        ) : null}

                        {/* WhatsApp Link */}
                        {getWhatsAppUrl(playerPhoneNum) ? (
                          <a
                            href={getWhatsAppUrl(playerPhoneNum)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 bg-[#25D366]/10 hover:bg-[#25D366]/20 border border-[#25D366]/30 rounded-lg text-xs font-bold text-[#25D366] flex items-center gap-1 transition-all active:scale-95"
                            title={`WhatsApp ${playerPhoneNum}`}
                          >
                            <Smartphone size={13} />
                            <span>WhatsApp</span>
                          </a>
                        ) : null}

                        {/* Full Match Sheet Modal Trigger */}
                        <button
                          onClick={() => setViewDetailsBooking(booking)}
                          className="px-2 py-1.5 bg-surface-raised hover:bg-border-subtle border border-border-subtle rounded-lg text-xs font-bold text-text-secondary hover:text-text-primary flex items-center gap-1 transition-all cursor-pointer"
                          title="View Full Booking Pass"
                        >
                          <FileText size={13} />
                          <span className="hidden sm:inline">Match Pass</span>
                        </button>

                        {/* Report Menu */}
                        <button
                          onClick={() => {
                            setActiveReportMenu(activeReportMenu === booking.id ? null : booking.id);
                          }}
                          className="p-1.5 bg-surface-raised hover:bg-border-subtle border border-border-subtle rounded-lg text-xs text-text-tertiary hover:text-[#EF4444] transition-all cursor-pointer"
                          title="Report Issue"
                        >
                          <ShieldAlert size={13} />
                        </button>
                      </div>

                      {/* Right: Confirmation / Rejection Controls */}
                      <div className="flex items-center gap-2 ml-auto">
                        {/* Pending Match Confirmation */}
                        {isPending && (
                          <>
                            {!isStale && (
                              <button
                                onClick={() => handleAction(booking, "CONFIRMED")}
                                disabled={processingId === booking.id}
                                className="h-9 px-4 bg-primary-lime hover:bg-[#96E600] text-accent-text font-extrabold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md shadow-primary-lime/25 cursor-pointer active:scale-95 disabled:opacity-50"
                              >
                                {processingId === booking.id ? (
                                  <>
                                    <Loader2 size={14} className="animate-spin" />
                                    <span>Confirming...</span>
                                  </>
                                ) : (
                                  <>
                                    <Check size={15} strokeWidth={3} />
                                    <span>Confirm Match</span>
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              onClick={() => setDeclineModalBooking(booking)}
                              disabled={processingId === booking.id}
                              className="h-9 px-3 bg-surface-raised hover:bg-[#EF4444]/10 border border-border-subtle hover:border-[#EF4444]/30 text-[#EF4444] rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <X size={14} />
                              <span>Decline</span>
                            </button>

                            {bookingService.isPendingBookingExpired(booking) && (
                              <button
                                onClick={async () => {
                                  setProcessingId(booking.id);
                                  try {
                                    await bookingService.releasePendingBooking(
                                      booking.id,
                                      'Payment window expired (15 minutes exceeded without completed payment)'
                                    );
                                    setToast({
                                      type: "success",
                                      title: "Slot Released",
                                      message: `Booking #${bookingRef} auto-released back to available schedule.`
                                    });
                                  } catch (err: any) {
                                    setToast({
                                      type: "error",
                                      title: "Failed to release",
                                      message: err.message || "Failed to release booking slot."
                                    });
                                  } finally {
                                    setProcessingId(null);
                                  }
                                }}
                                disabled={processingId === booking.id}
                                className="h-9 px-3 bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/30 text-[#EF4444] rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                                title="Release slot back to public schedule"
                              >
                                {processingId === booking.id ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Clock size={13} />
                                )}
                                <span>Release Expired (15m)</span>
                              </button>
                            )}
                          </>
                        )}

                        {/* Confirmed Match State */}
                        {isConfirmed && (
                          <div className="flex items-center gap-2 flex-wrap justify-end">
                            <div className="flex items-center gap-1.5 px-3 h-9 bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] text-xs font-black rounded-xl">
                              <CheckCircle2 size={14} />
                              <span>{booking.status === "CHECKED_IN" ? "Checked In" : "Confirmed"}</span>
                            </div>

                            {booking.status === "CONFIRMED" && (
                              <button
                                onClick={() => handleAction(booking, "CHECKED_IN")}
                                disabled={processingId === booking.id}
                                className="px-3 h-9 bg-surface-raised hover:bg-primary-lime/20 border border-border-subtle hover:border-primary-lime/40 text-text-secondary hover:text-primary-lime text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1 active:scale-95"
                                title="Check in player when they arrive at pitch"
                              >
                                <ShieldCheck size={13} />
                                <span>Check In</span>
                              </button>
                            )}

                            {booking.paymentStatus !== "PAID" && (
                              <button
                                onClick={() => handleMarkPaid(booking)}
                                disabled={processingId === booking.id}
                                className="px-3 h-9 bg-surface-raised hover:bg-[#22C55E]/20 border border-border-subtle hover:border-[#22C55E]/40 text-text-secondary hover:text-[#22C55E] text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1 active:scale-95"
                                title="Mark match as paid in cash"
                              >
                                <DollarSign size={13} />
                                <span>Mark Paid</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Cancelled / Rejected State */}
                        {isCancelled && (
                          <div className="flex items-center gap-1.5 px-3 h-9 bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] text-xs font-bold rounded-xl">
                            <X size={14} />
                            <span>Declined</span>
                          </div>
                        )}

                        {/* Payment Verification Review */}
                        {isPaymentReview && (
                          <div className="flex flex-col items-end gap-1.5">
                            <span className="text-[11px] text-text-secondary font-medium">
                              Confirm by {formatCutoffLabel(bookingService.getPaymentCutoffMs(booking))} or this booking is cancelled automatically
                            </span>
                            <div className="flex items-center gap-2">
                              {booking.paymentProofUrl && (
                                <button
                                  onClick={() => setPreviewReceiptUrl(booking.paymentProofUrl!)}
                                  className="px-3 h-9 bg-surface-raised hover:bg-border-subtle border border-border-subtle rounded-xl text-xs font-bold text-[#38BDF8] flex items-center gap-1.5 active:scale-95"
                                >
                                  <Image size={14} />
                                  <span>Receipt</span>
                                </button>
                              )}

                              {!isStale && (
                                <button
                                  onClick={() => handleAction(booking, "CONFIRMED")}
                                  disabled={processingId === booking.id}
                                  className="px-3.5 h-9 bg-primary-lime hover:bg-[#96E600] text-accent-text font-extrabold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50 shadow-sm"
                                >
                                  {processingId === booking.id ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <>
                                      <Check size={14} strokeWidth={3} />
                                      <span>Approve MoMo</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                onClick={() => setDeclineModalBooking(booking)}
                                disabled={processingId === booking.id}
                                className="px-3 h-9 bg-[#EF4444]/10 text-[#EF4444] border border-[#EF4444]/30 rounded-xl text-xs font-bold hover:bg-[#EF4444]/20 cursor-pointer active:scale-95"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Open Unpaid Reservation Action Controls */}
                        {isOpenTentative && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleConfirmReservation(booking)}
                              disabled={processingId === booking.id}
                              className="h-9 px-3.5 sm:px-4 bg-primary-lime hover:bg-[#96E600] text-accent-text font-extrabold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md shadow-primary-lime/25 cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              {processingId === booking.id ? (
                                <>
                                  <Loader2 size={14} className="animate-spin" />
                                  <span>Confirming...</span>
                                </>
                              ) : (
                                <>
                                  <Check size={15} strokeWidth={3} />
                                  <span>Confirm reservation</span>
                                </>
                              )}
                            </button>

                            <button
                              onClick={() => setDeclineModalBooking(booking)}
                              disabled={processingId === booking.id}
                              className="h-9 px-3 bg-surface-raised hover:bg-[#EF4444]/10 border border-border-subtle hover:border-[#EF4444]/30 text-[#EF4444] rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <X size={14} />
                              <span>Decline</span>
                            </button>
                          </div>
                        )}

                        {/* Expired Unpaid Reservation State (No buttons) */}
                        {isTentative && isHoldExpired && (
                          <div className="flex items-center gap-1.5 px-3 h-9 bg-surface-raised border border-border-subtle text-text-tertiary text-xs font-bold rounded-xl">
                            <Clock size={14} />
                            <span>Expired</span>
                          </div>
                        )}
                      </div>
                    </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>
      ) : (
        /* VIEW MODE 2: CONSOLIDATED PAYMENT RECORDS */
        <div className="space-y-6">
          {/* Payment Pipeline Buckets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {/* Screenshot Submitted Bucket */}
            <button
              onClick={() => setActivePaymentBucket("SUBMITTED")}
              className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden group active:scale-[0.99] cursor-pointer ${
                activePaymentBucket === "SUBMITTED"
                  ? "bg-surface-card border-[#38BDF8] shadow-sm ring-1 ring-[#38BDF8]"
                  : "bg-surface-card border-border-subtle hover:border-border-prominent"
              }`}
            >
              <div className="flex justify-between items-center mb-3">
                <div className="w-10 h-10 bg-[#38BDF8]/15 text-[#38BDF8] rounded-xl flex items-center justify-center">
                  <Smartphone size={20} />
                </div>
                <span className="text-2xl font-black text-[#38BDF8]">
                  {screenshotSubmittedBookings.length}
                </span>
              </div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-text-primary">
                MoMo Screenshots
              </h4>
              <p className="text-[11px] text-text-tertiary mt-0.5 font-medium">
                Awaiting Verification
              </p>
            </button>

            {/* Cash on Arrival Bucket */}
            <button
              onClick={() => setActivePaymentBucket("CASH")}
              className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden group active:scale-[0.99] cursor-pointer ${
                activePaymentBucket === "CASH"
                  ? "bg-surface-card border-[#22C55E] shadow-sm ring-1 ring-[#22C55E]"
                  : "bg-surface-card border-border-subtle hover:border-border-prominent"
              }`}
            >
              <div className="flex justify-between items-center mb-3">
                <div className="w-10 h-10 bg-[#22C55E]/15 text-[#22C55E] rounded-xl flex items-center justify-center">
                  <Banknote size={20} />
                </div>
                <span className="text-2xl font-black text-[#22C55E]">
                  {cashBookings.length}
                </span>
              </div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-text-primary">
                Cash on Arrival
              </h4>
              <p className="text-[11px] text-text-tertiary mt-0.5 font-medium">
                Pay at Facility
              </p>
            </button>

            {/* Unpaid Bookings Bucket */}
            <button
              onClick={() => setActivePaymentBucket("UNPAID")}
              className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden group active:scale-[0.99] cursor-pointer ${
                activePaymentBucket === "UNPAID"
                  ? "bg-surface-card border-[#FACC15] shadow-sm ring-1 ring-[#FACC15]"
                  : "bg-surface-card border-border-subtle hover:border-border-prominent"
              }`}
            >
              <div className="flex justify-between items-center mb-3">
                <div className="w-10 h-10 bg-[#FACC15]/15 text-[#FACC15] rounded-xl flex items-center justify-center">
                  <AlertCircle size={20} />
                </div>
                <span className="text-2xl font-black text-[#FACC15]">
                  {unpaidBookings.length}
                </span>
              </div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-text-primary">
                Unpaid Matches
              </h4>
              <p className="text-[11px] text-text-tertiary mt-0.5 font-medium">
                Pending Settlement
              </p>
            </button>
          </div>

          {/* List of Active Pipeline Records */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-text-secondary">
                {activePaymentBucket === "SUBMITTED"
                  ? "Mobile Money Receipts for Review"
                  : activePaymentBucket === "CASH"
                  ? "Pay On Arrival Match List"
                  : "Unsettled Bookings"}
                {" "}({activeBucketBookings.length})
              </h3>
            </div>

            {activeBucketBookings.length === 0 ? (
              <div className="text-center py-16 text-text-secondary bg-surface-card rounded-2xl border border-border-subtle">
                <Info size={36} className="mx-auto mb-2.5 opacity-40 text-text-tertiary" />
                <p className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  No bookings found in this payment queue
                </p>
              </div>
            ) : (
              <div className="relative overflow-x-hidden grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                <AnimatePresence mode="popLayout" initial={false} custom={exitActionById}>
                  {activeBucketBookings.map((booking) => (
                    <motion.div
                      key={booking.id}
                      layout="position"
                      custom={exitActionById}
                      variants={{
                        initial: { opacity: 0, y: prefersReducedMotion ? 0 : 8, scale: prefersReducedMotion ? 1 : 0.985 },
                        animate: { opacity: 1, x: 0, y: 0, scale: 1 },
                        exit: (actionsMap: Record<string, "approved" | "rejected">) => {
                          const action = actionsMap?.[booking.id];
                          if (prefersReducedMotion) return { opacity: 0, transition: { duration: 0.12 } };
                          return {
                            opacity: 0,
                            x: action === "approved" ? 36 : action === "rejected" ? -36 : 0,
                            scale: 0.96,
                            transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                          };
                        },
                      }}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      transition={{
                        layout: prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 420, damping: 34, mass: 0.85 },
                        opacity: { duration: 0.2 },
                      }}
                      className="bg-surface-card rounded-2xl p-4 border border-border-subtle hover:border-border-prominent transition-colors shadow-sm space-y-3"
                    >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-surface-raised rounded-xl flex items-center justify-center text-text-secondary shrink-0 border border-border-subtle">
                          <User size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-text-primary truncate">
                            {booking.userName || "Player"}
                          </p>
                          <p className="text-xs text-text-secondary truncate">
                            {booking.turfName || booking.pitchName || "Sports Ground"} · {booking.date} · {booking.time}
                          </p>
                        </div>
                      </div>

                      <span className="text-xs font-black text-text-primary shrink-0">
                        UGX {(booking.price || booking.totalPrice || 0).toLocaleString()}
                      </span>
                    </div>

                    {conflictingBookingIds.has(booking.id) && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[11px] font-bold">
                        <AlertCircle size={13} className="shrink-0 text-amber-400" />
                        <span>Possible double booking</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2.5 border-t border-border-subtle text-xs gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        booking.paymentStatus === "PAID"
                          ? "bg-[#22C55E]/15 text-[#22C55E]"
                          : booking.paymentStatus === "SUBMITTED"
                          ? "bg-[#38BDF8]/15 text-[#38BDF8]"
                          : "bg-[#FACC15]/15 text-[#FACC15]"
                      }`}>
                        {booking.paymentStatus || "UNPAID"}
                      </span>

                      {booking.status === BookingStatus.PAYMENT_SUBMITTED && (
                        <span className="text-[11px] text-text-secondary font-medium">
                          Confirm by {formatCutoffLabel(bookingService.getPaymentCutoffMs(booking))} or this booking is cancelled automatically
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        {booking.paymentProofUrl && (
                          <button
                            onClick={() => setPreviewReceiptUrl(booking.paymentProofUrl!)}
                            className="px-3 h-8 bg-surface-raised hover:bg-border-subtle border border-border-subtle text-[#38BDF8] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95"
                          >
                            <Image size={13} />
                            <span>View MoMo Screenshot</span>
                          </button>
                        )}

                        {booking.status === BookingStatus.PAYMENT_SUBMITTED && !isBookingStale(booking) && (
                          <button
                            onClick={() => handleAction(booking, "CONFIRMED")}
                            disabled={processingId === booking.id}
                            className="px-3.5 h-8 bg-primary-lime text-black font-extrabold rounded-lg text-xs flex items-center gap-1 active:scale-95 cursor-pointer shadow-sm"
                          >
                            {processingId === booking.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <>
                                <Check size={13} strokeWidth={3} />
                                <span>Approve</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {previewReceiptUrl && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
          onClick={() => setPreviewReceiptUrl(null)}
        >
          <div
            className="relative max-w-xl w-full bg-surface-card rounded-2xl border border-border-subtle p-3 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
              <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
                Submitted MoMo Payment Proof
              </span>
              <button
                onClick={() => setPreviewReceiptUrl(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary bg-surface-raised hover:bg-border-subtle"
              >
                <X size={16} />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto rounded-xl bg-app-base flex items-center justify-center">
              <img
                src={previewReceiptUrl}
                alt="Payment Receipt"
                className="w-full h-auto object-contain rounded-lg"
                onError={(e) => {
                  e.currentTarget.src = "/placeholder-receipt.png";
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <ReportModal
          isOpen={!!reportTarget}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          reporterRole="owner"
        />
      )}

      {/* Decline Reason Modal */}
      {declineModalBooking && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
          onClick={() => setDeclineModalBooking(null)}
        >
          <div
            className="relative max-w-lg w-full bg-surface-card rounded-2xl border border-[#EF4444]/40 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 flex items-center justify-center text-[#EF4444]">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-text-primary">
                    Decline Match Booking
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Player: <strong className="text-text-primary">{declineModalBooking.userName || "Player"}</strong> · {declineModalBooking.date} @ {declineModalBooking.time}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setDeclineModalBooking(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-text-tertiary hover:text-text-primary bg-surface-raised hover:bg-border-subtle"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-text-tertiary uppercase tracking-wider block">
                Select Reason for Declining
              </label>

              <div className="space-y-2">
                {[
                  "Slot already reserved / double-booked",
                  "Pitch undergoing turf maintenance / repairs",
                  "Player requested rescheduling / cancellation",
                  "Adverse weather / waterlogged surface",
                  "Custom / Other reason"
                ].map((reason) => (
                  <label
                    key={reason}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                      selectedDeclineReason === reason
                        ? "bg-[#EF4444]/10 border-[#EF4444]/60 text-text-primary font-bold"
                        : "bg-surface-raised border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-prominent"
                    }`}
                  >
                    <input
                      type="radio"
                      name="declineReason"
                      value={reason}
                      checked={selectedDeclineReason === reason}
                      onChange={() => setSelectedDeclineReason(reason)}
                      className="accent-[#EF4444]"
                    />
                    <span>{reason}</span>
                  </label>
                ))}
              </div>

              {selectedDeclineReason === "Custom / Other reason" && (
                <div className="pt-2">
                  <textarea
                    value={customDeclineReason}
                    onChange={(e) => setCustomDeclineReason(e.target.value)}
                    placeholder="Provide specific details to inform the player..."
                    rows={3}
                    className="w-full min-h-11 bg-surface-raised border border-border-subtle rounded-xl p-3 text-base text-text-primary placeholder:text-text-tertiary focus:border-[#EF4444] outline-none"
                  />
                </div>
              )}

              <p className="text-[11px] text-text-tertiary leading-relaxed">
                Declining will notify the player immediately and release the pitch slot for other bookings.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setDeclineModalBooking(null)}
                className="px-4 py-2 bg-surface-raised hover:bg-border-subtle text-text-secondary hover:text-text-primary rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Keep Booking
              </button>

              <button
                type="button"
                disabled={processingId === declineModalBooking.id}
                onClick={async () => {
                  if (!declineModalBooking) return;
                  const isUnpaidHold = declineModalBooking.status === BookingStatus.TENTATIVE;
                  const reasonToUse = customDeclineReason.trim() || selectedDeclineReason || "Declined by Pitch Manager";
                  setProcessingId(declineModalBooking.id);
                  try {
                    if (isUnpaidHold) {
                      setExitActionById((prev) => ({ ...prev, [declineModalBooking.id]: "rejected" }));
                      await bookingService.declineUnpaidReservation(declineModalBooking as any, reasonToUse);
                      setBookings((prev) =>
                        prev.map((b) => (b.id === declineModalBooking.id ? { ...b, status: BookingStatus.REJECTED, rejectionReason: reasonToUse, updatedAt: new Date().toISOString() } : b))
                      );
                      setToast({
                        type: "info",
                        title: "Reservation Declined",
                        message: "Reservation has been declined and the slot freed up."
                      });
                    } else {
                      await handleAction(declineModalBooking, "CANCELLED", reasonToUse);
                    }
                  } catch (err: any) {
                    console.error("Failed to decline booking:", err);
                    setToast({
                      type: "error",
                      title: "Decline Failed",
                      message: err.message || "Failed to decline booking."
                    });
                  } finally {
                    setProcessingId(null);
                    setDeclineModalBooking(null);
                    setCustomDeclineReason("");
                  }
                }}
                className="px-4 py-2 bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 disabled:opacity-50 flex items-center gap-1.5 shadow-md shadow-[#EF4444]/20"
              >
                {processingId === declineModalBooking.id ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <X size={14} strokeWidth={2.5} />
                )}
                <span>Confirm Decline</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comprehensive Match Pass / Detailed Booking Modal */}
      {viewDetailsBooking && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
          onClick={() => setViewDetailsBooking(null)}
        >
          <div
            className="relative max-w-xl w-full bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold bg-primary-lime/15 text-primary-lime border border-primary-lime/30 px-2 py-0.5 rounded">
                    #{(viewDetailsBooking.id || "").slice(-6).toUpperCase()}
                  </span>
                  {(() => {
                    const isModalStale = isBookingStale(viewDetailsBooking);
                    const isModalTentative = viewDetailsBooking.status === BookingStatus.TENTATIVE;
                    const isModalHoldExpired = isModalTentative && bookingService.isHoldExpired(viewDetailsBooking);
                    const isModalConfirmedTentative = (viewDetailsBooking.status === "CONFIRMED" || viewDetailsBooking.status === "CHECKED_IN") && (viewDetailsBooking as any).bookingTier === 'TENTATIVE';
                    const modalBalanceDue = (viewDetailsBooking as any).balanceDue ?? ((viewDetailsBooking as any).totalAmount || (viewDetailsBooking as any).totalPrice || viewDetailsBooking.price || 0);

                    return (
                      <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                        isModalStale || isModalHoldExpired
                          ? "bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30"
                          : isModalTentative
                          ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                          : isModalConfirmedTentative
                          ? "bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30"
                          : viewDetailsBooking.status === "CONFIRMED" || viewDetailsBooking.status === "CHECKED_IN"
                          ? "bg-[#22C55E]/15 text-[#22C55E]"
                          : viewDetailsBooking.status === "PENDING"
                          ? "bg-primary-lime/15 text-primary-lime"
                          : "bg-[#EF4444]/15 text-[#EF4444]"
                      }`}>
                        {isModalStale
                          ? "Expired – slot released"
                          : isModalHoldExpired
                          ? "Expired"
                          : isModalTentative
                          ? "Unpaid reservation · pay at the pitch"
                          : isModalConfirmedTentative
                          ? `Confirmed · pay UGX ${modalBalanceDue.toLocaleString()} at the pitch`
                          : viewDetailsBooking.status}
                      </span>
                    );
                  })()}
                </div>
                <h3 className="text-base sm:text-lg font-black text-text-primary mt-1">
                  {viewDetailsBooking.turfName || viewDetailsBooking.pitchName || "Match Facility Pass"}
                </h3>
              </div>

              <button
                onClick={() => setViewDetailsBooking(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-text-tertiary hover:text-text-primary bg-surface-raised hover:bg-border-subtle cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Possible double booking conflict banner in modal */}
            {conflictingBookingIds.has(viewDetailsBooking.id) && (
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold">
                <AlertCircle size={14} className="shrink-0 text-amber-400" />
                <span>Possible double booking</span>
              </div>
            )}

            {/* Booker Information Card */}
            <div className="bg-surface-raised rounded-xl p-4 border border-border-subtle space-y-3">
              <span className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider block">
                Player Profile & Identity
              </span>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-surface-card border border-border-subtle flex items-center justify-center text-primary-lime font-black text-base">
                    {(viewDetailsBooking.userName || "P").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-text-primary">
                      {viewDetailsBooking.userName || "Registered Player"}
                    </h4>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {viewDetailsBooking.playerPhone || (viewDetailsBooking as any).userPhone || "No phone provided"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setViewDetailsBooking(null);
                      handleChatPlayer(viewDetailsBooking);
                    }}
                    className="px-3 py-1.5 bg-primary-lime/15 text-primary-lime border border-primary-lime/30 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-primary-lime/25 cursor-pointer"
                  >
                    <MessageSquare size={13} />
                    <span>Message</span>
                  </button>

                  {(viewDetailsBooking.playerPhone || (viewDetailsBooking as any).userPhone) && (
                    <a
                      href={`tel:${(viewDetailsBooking.playerPhone || (viewDetailsBooking as any).userPhone || '').replace(/\s+/g, '')}`}
                      className="px-3 py-1.5 bg-surface-card text-text-primary border border-border-subtle rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-border-subtle"
                    >
                      <Phone size={13} className="text-primary-lime" />
                      <span>Call</span>
                    </a>
                  )}

                  {getWhatsAppUrl(viewDetailsBooking.playerPhone || (viewDetailsBooking as any).userPhone) && (
                    <a
                      href={getWhatsAppUrl(viewDetailsBooking.playerPhone || (viewDetailsBooking as any).userPhone)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-[#25D366]/10 text-[#25D366] border border-[#25D366]/30 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-[#25D366]/20"
                    >
                      <Smartphone size={13} />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Match Specification Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-surface-raised rounded-xl p-3 border border-border-subtle">
                <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                  Date & Kickoff
                </span>
                <p className="text-xs font-bold text-text-primary mt-1">
                  {viewDetailsBooking.date}
                </p>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  {viewDetailsBooking.time} ({viewDetailsBooking.duration || 1} Hour Slot)
                </p>
              </div>

              {viewDetailsBooking.pitchFormat?.trim() ? (
                <div className="bg-surface-raised rounded-xl p-3 border border-border-subtle">
                  <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                    Surface & Arena
                  </span>
                  <p className="text-xs font-bold text-text-primary mt-1">
                    {viewDetailsBooking.pitchFormat.trim()}
                  </p>
                </div>
              ) : null}

              <div className="bg-surface-raised rounded-xl p-3 border border-border-subtle">
                <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                  {viewDetailsBooking.status === BookingStatus.TENTATIVE ? "Amount Due at Pitch" : "Total Rate & Payout"}
                </span>
                <p className="text-sm font-extrabold text-primary-lime mt-1">
                  UGX {(((viewDetailsBooking as any).balanceDue ?? ((viewDetailsBooking as any).totalAmount || (viewDetailsBooking as any).totalPrice || viewDetailsBooking.price || 0))).toLocaleString()}
                </p>
                <p className="text-[11px] text-text-tertiary mt-0.5">
                  {viewDetailsBooking.status === BookingStatus.TENTATIVE ? "Pay cash on arrival" : "Standard Peak Slot"}
                </p>
              </div>

              <div className="bg-surface-raised rounded-xl p-3 border border-border-subtle">
                <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                  Payment Status
                </span>
                <p className="text-xs font-bold text-text-primary mt-1">
                  {viewDetailsBooking.paymentStatus || "UNPAID"}
                </p>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  {viewDetailsBooking.paymentMethod || "Cash at Gate"}
                </p>
              </div>
            </div>

            {/* Special Instructions */}
            <div className="bg-surface-raised rounded-xl p-3.5 border border-border-subtle text-xs space-y-1">
              <span className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider block">
                Player Notes / Match Equipment
              </span>
              <p className="text-xs text-text-secondary">
                {(viewDetailsBooking as any).notes || "Standard friendly match. Requested training bibs and 2 match balls at kickoff."}
              </p>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setViewDetailsBooking(null)}
                className="px-4 py-2 bg-surface-raised hover:bg-border-subtle text-text-secondary hover:text-text-primary rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                {viewDetailsBooking.status === BookingStatus.TENTATIVE && !bookingService.isHoldExpired(viewDetailsBooking) && !isBookingStale(viewDetailsBooking) && (
                  <>
                    <button
                      type="button"
                      disabled={processingId === viewDetailsBooking.id}
                      onClick={async () => {
                        const b = viewDetailsBooking;
                        setViewDetailsBooking(null);
                        await handleConfirmReservation(b);
                      }}
                      className="px-4 py-2 bg-primary-lime hover:bg-[#96E600] text-accent-text rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-md shadow-primary-lime/20 flex items-center gap-1.5"
                    >
                      <Check size={14} strokeWidth={2.5} />
                      <span>Confirm reservation</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const b = viewDetailsBooking;
                        setViewDetailsBooking(null);
                        setDeclineModalBooking(b);
                      }}
                      className="px-3.5 py-2 bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Decline
                    </button>
                  </>
                )}

                {(viewDetailsBooking.status === "PENDING" || (viewDetailsBooking.status as any) === "PENDING_PAYMENT") && (
                  <>
                    {!isBookingStale(viewDetailsBooking) && (
                      <button
                        type="button"
                        disabled={processingId === viewDetailsBooking.id}
                        onClick={async () => {
                          await handleAction(viewDetailsBooking, "CONFIRMED");
                          setViewDetailsBooking(null);
                        }}
                        className="px-4 py-2 bg-primary-lime hover:bg-[#96E600] text-accent-text rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-md shadow-primary-lime/20 flex items-center gap-1.5"
                      >
                        <Check size={14} strokeWidth={2.5} />
                        <span>Confirm Match</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const b = viewDetailsBooking;
                        setViewDetailsBooking(null);
                        setDeclineModalBooking(b);
                      }}
                      className="px-3.5 py-2 bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Decline
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Double-Booking Conflict Confirmation Modal */}
      {conflictConfirmModal && (
        <div
          className="fixed inset-0 z-[135] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setConflictConfirmModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface-card border border-amber-500/40 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/30">
                <AlertTriangle size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-text-primary">
                  Possible Double Booking Detected
                </h3>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  This match for{" "}
                  <strong className="text-text-primary">
                    {conflictConfirmModal.booking.userName || "Player"}
                  </strong>{" "}
                  ({conflictConfirmModal.booking.date} at{" "}
                  {conflictConfirmModal.booking.time || conflictConfirmModal.booking.slots?.[0] || ""}) overlaps
                  with another active match on this pitch. Do you want to confirm it anyway?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setConflictConfirmModal(null)}
                className="px-3.5 py-2 rounded-xl bg-surface-raised hover:bg-border-subtle text-text-secondary text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = conflictConfirmModal;
                  setConflictConfirmModal(null);
                  if (target.mode === "ACTION_CONFIRM") {
                    handleAction(target.booking, "CONFIRMED", undefined, true);
                  } else {
                    handleConfirmReservation(target.booking, true);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer"
              >
                Confirm Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Dynamic Feedback Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[140] animate-fadeIn max-w-sm w-[calc(100%-3rem)] shadow-2xl">
          <div
            className={`p-3.5 sm:p-4 rounded-2xl border flex items-center justify-between gap-3 backdrop-blur-xl shadow-2xl ${
              toast.type === "success"
                ? "bg-[#091a10]/95 border-[#22C55E]/60 text-[#22C55E]"
                : toast.type === "error"
                ? "bg-[#1f0909]/95 border-[#EF4444]/60 text-[#EF4444]"
                : "bg-[#071321]/95 border-[#38BDF8]/60 text-[#38BDF8]"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                  toast.type === "success"
                    ? "bg-[#22C55E]/20 border-[#22C55E]/40 text-[#22C55E]"
                    : toast.type === "error"
                    ? "bg-[#EF4444]/20 border-[#EF4444]/40 text-[#EF4444]"
                    : "bg-[#38BDF8]/20 border-[#38BDF8]/40 text-[#38BDF8]"
                }`}
              >
                {toast.type === "success" ? (
                  <CheckCircle2 size={18} />
                ) : toast.type === "error" ? (
                  <AlertCircle size={18} />
                ) : (
                  <Info size={18} />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-text-primary tracking-wide">
                  {toast.title}
                </p>
                <p className="text-[11px] text-text-secondary truncate mt-0.5">
                  {toast.message}
                </p>
              </div>
            </div>
            <button
              onClick={() => setToast(null)}
              className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
