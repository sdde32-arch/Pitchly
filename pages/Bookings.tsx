import React, { useEffect, useMemo, useRef, useState } from "react";
import { Layout } from "../components/Layout";
import { useBooking } from "../context/BookingContext";
import { useUser } from "../context/UserContext";
import { chatService } from "../services/chatService";
import { ArrowLeft, ChevronLeft, MapPin, AlertTriangle, ShieldAlert, ShieldCheck, User, Calendar, Trophy, Trash2, Loader2, CheckCircle2, X, MessageSquare, Phone, QrCode, Clock, RotateCcw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ReportModal } from "../components/ReportModal";
import { ReportTargetType, BookingStatus } from "../types";
import { EmptyState } from "../components/ui/EmptyState";
import { BookingCardSkeleton } from "../components/ui/Skeleton";
import { formatBookingDate, formatBookingTime } from "../lib/dateUtils";
import { bookingService } from "../services/bookingService";
import { refundService } from "../services/refundService";
import { RefundRequest } from "../types/firebase";
import { formatCutoffLabel, formatKampalaTime } from "../utils/paymentCutoff";
import { PhotoPlaceholder } from "../components/ui/PhotoPlaceholder";
import { getSupportMailto } from "../utils/contact";
import { getBookingRefCode } from "../utils/matchPass";
import { FEATURES } from "../config/features";
import { AnimatePresence, motion } from "motion/react";
import { TAB_SPRING, MODAL_SPRING, TAB_PANEL_TRANSITION, EASE_OUT_EXPO } from "../utils/motion";

const PLAYER_CANCELLABLE_STATUSES = new Set<string>([
  BookingStatus.PENDING_PAYMENT,
  BookingStatus.PAYMENT_SUBMITTED,
  "temporarily_held",
  BookingStatus.PENDING,
  BookingStatus.TENTATIVE,
]);

export const Bookings: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile } = useUser();
  const { turfs, bookings, loading, updateBookingStatus, removeBooking } = useBooking();
  const [activeTab, setActiveTab] = useState<"upcoming" | "completed" | "cancelled">("upcoming");
  const [failedBookingIds, setFailedBookingIds] = useState<Set<string>>(new Set());
  const [reportTarget, setReportTarget] = useState<{ type: ReportTargetType; id: string } | null>(null);
  const [activeReportMenu, setActiveReportMenu] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    bookingId: string;
    action: "CANCEL" | "DELETE";
    title: string;
    message: string;
  } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Refund request workflow state
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [refundModalBooking, setRefundModalBooking] = useState<any | null>(null);
  const [refundNetwork, setRefundNetwork] = useState<"MTN" | "AIRTEL">("MTN");
  const [refundPhone, setRefundPhone] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [submittingRefund, setSubmittingRefund] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setRefundRequests([]);
      return;
    }
    const unsub = refundService.subscribeByPlayer(user.uid, (list) => {
      setRefundRequests(list);
    });
    return () => unsub();
  }, [user?.uid]);

  const refundByBookingId = useMemo(() => {
    const map: Record<string, RefundRequest> = {};
    for (const req of refundRequests) {
      if (!map[req.bookingId]) {
        map[req.bookingId] = req;
      }
    }
    return map;
  }, [refundRequests]);

  const computeRefundableAmount = (b: any): number => {
    const total = Number(b.totalPrice || b.price || 0);
    const deposit = Number(b.depositAmount || 0);
    if (b.status === BookingStatus.DEPOSIT_PAID || b.bookingTier === "DEPOSIT") {
      return deposit > 0 ? deposit : Math.round((total * 0.3) / 1000) * 1000;
    }
    return total;
  };

  const openRefundModal = (b: any) => {
    setRefundModalBooking(b);
    const method = String(b.paymentMethod || "").toUpperCase();
    setRefundNetwork(method.includes("AIRTEL") ? "AIRTEL" : "MTN");
    setRefundPhone(userProfile?.phone || b.playerPhone || "");
    setRefundReason("");
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !refundModalBooking || submittingRefund) return;
    const amount = computeRefundableAmount(refundModalBooking);
    const pitchId = refundModalBooking.pitchId || refundModalBooking.turfId || "";
    const ownerId = refundModalBooking.ownerId || "";
    if (!pitchId || !ownerId || amount <= 0) {
      setFeedbackToast({
        type: "error",
        message: "This booking cannot be linked for a refund automatically. Please contact Support.",
      });
      setTimeout(() => setFeedbackToast(null), 4000);
      return;
    }

    setSubmittingRefund(true);
    try {
      await refundService.createRequest({
        bookingId: refundModalBooking.id,
        pitchId,
        pitchName: refundModalBooking.pitchName || refundModalBooking.turfName || "Pitch",
        playerId: user.uid,
        playerName: userProfile?.name || user.displayName || "Player",
        ownerId,
        amount,
        reason: refundReason.trim(),
        momoPhone: refundPhone.trim(),
        network: refundNetwork,
      });
      setRefundModalBooking(null);
      setFeedbackToast({
        type: "success",
        message: "Refund request submitted. The Pitch Manager and Pitchly team can now review it.",
      });
      setTimeout(() => setFeedbackToast(null), 4500);
    } catch (err: any) {
      setFeedbackToast({
        type: "error",
        message: err?.message || "Could not submit refund request.",
      });
      setTimeout(() => setFeedbackToast(null), 4000);
    } finally {
      setSubmittingRefund(false);
    }
  };

  const allBookings = bookings;
  const releasedPendingIdsRef = useRef<Set<string>>(new Set());

  // Background sweep for genuinely expired 15-minute pending-payment bookings (never inside render)
  useEffect(() => {
    for (const b of allBookings) {
      const bAny = b as any;
      const isPendingPayment =
        b.status === BookingStatus.PENDING ||
        b.status === BookingStatus.PENDING_PAYMENT ||
        (b.status as any) === "temporarily_held";
      if (
        isPendingPayment &&
        b.id &&
        !releasedPendingIdsRef.current.has(b.id) &&
        bookingService.isPendingBookingExpired(bAny)
      ) {
        releasedPendingIdsRef.current.add(b.id);
        bookingService
          .releasePendingBooking(
            b.id,
            "Payment window expired (15 minutes exceeded without completed payment)"
          )
          .catch(console.warn);
      }
    }
  }, [allBookings]);

  const filteredBookings = allBookings.filter((b) => {
    const rawStatus = (b.status || "").toString().toUpperCase();
    const isHoldExpired = bookingService.isHoldExpired(b);
    const isCutoffPassed = bookingService.isPaymentCutoffPassed(b);
    const isTentative = rawStatus === "TENTATIVE";

    if (activeTab === "upcoming") {
      // Unconfirmed payment proof past cutoff moves to cancelled
      if (isCutoffPassed) return false;
      // Open unpaid reservation (TENTATIVE and not isHoldExpired) appears under Upcoming
      if (isTentative) {
        return !isHoldExpired;
      }
      return (
        rawStatus === "CONFIRMED" ||
        rawStatus === "PENDING" ||
        rawStatus === "PENDING_PAYMENT" ||
        rawStatus === "PAYMENT_SUBMITTED" ||
        rawStatus === "DEPOSIT_PAID"
      );
    } else if (activeTab === "completed") {
      return (
        rawStatus === "COMPLETED" ||
        rawStatus === "CHECKED_IN" ||
        rawStatus === "NO_SHOW" ||
        rawStatus === "DISPUTED"
      );
    } else {
      // Cancelled tab: PREEMPTED, CANCELLED, REJECTED, expired TENTATIVE holds, or unconfirmed payment cutoffs
      return (
        rawStatus === "CANCELLED" ||
        rawStatus === "REJECTED" ||
        rawStatus === "PREEMPTED" ||
        (isTentative && isHoldExpired) ||
        (rawStatus === "PAYMENT_SUBMITTED" && isCutoffPassed)
      );
    }
  });

  const handleChatOwner = async (b: any) => {
    if (!user) {
      navigate('/auth');
      return;
    }
    const targetOwnerId = typeof b.ownerId === "string" ? b.ownerId.trim() : "";
    if (!targetOwnerId) {
      setFeedbackToast({
        type: "error",
        message: "This Pitch Manager cannot be messaged right now.",
      });
      setTimeout(() => setFeedbackToast(null), 4000);
      return;
    }
    const turfName = b.pitchName || b.turfName || "";
    const pitchId = b.pitchId || b.turfId || "";
    try {
      const convId = await chatService.getOrCreateDirectConversation(
        user.uid,
        targetOwnerId,
        {
          ...(turfName ? { turfName } : {}),
          ...(pitchId ? { pitchId } : {}),
          participantDetails: {
            [user.uid]: {
              name: userProfile?.name || user.displayName || "Player",
              avatar: userProfile?.avatar || user.photoURL || "",
              role: "Player",
            },
            ...(b.managerName
              ? {
                  [targetOwnerId]: {
                    name: b.managerName,
                    role: "Pitch manager",
                  },
                }
              : {}),
          },
        }
      );
      navigate(`/chat/${convId}`);
    } catch (e) {
      console.error("Failed to start chat with owner:", e);
      setFeedbackToast({
        type: "error",
        message: "Could not open messages right now. Please try again.",
      });
      setTimeout(() => setFeedbackToast(null), 4000);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    const { bookingId, action } = confirmModal;
    setActionLoadingId(bookingId);
    setConfirmModal(null);
    try {
      if (action === "CANCEL") {
        await updateBookingStatus(bookingId, BookingStatus.CANCELLED);
        setFeedbackToast({ type: "success", message: "Booking cancelled successfully. Slot is now available." });
      } else {
        await removeBooking(bookingId);
        setFeedbackToast({ type: "success", message: "Booking record removed." });
      }
    } catch (err: any) {
      console.error("Booking action failed:", err);
      setFeedbackToast({
        type: "error",
        message:
          action === "CANCEL"
            ? "Could not cancel this booking. Please contact the Pitch Manager or support."
            : err?.message || "Failed to update booking.",
      });
    } finally {
      setActionLoadingId(null);
      setTimeout(() => setFeedbackToast(null), 4000);
    }
  };

  return (
    <Layout>
      <div className="min-h-full bg-app-base text-text-primary font-sans pb-24 relative">
        {/* Dynamic Toast Feedback */}
        <AnimatePresence>
          {feedbackToast && (
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm"
            >
              <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 shadow-xl backdrop-blur-md ${
                feedbackToast.type === "success" 
                  ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]" 
                  : "bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]"
              }`}>
                <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span className="truncate">{feedbackToast.message}</span>
                </div>
                <button onClick={() => setFeedbackToast(null)} className="p-1 text-text-tertiary hover:text-text-primary cursor-pointer">
                  <X size={14} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* Header */}
        <div className="max-w-xl mx-auto p-4 flex items-center justify-between sticky top-0 bg-app-base/90 backdrop-blur-md z-40 border-b border-border-subtle">
          <button 
            onClick={() => navigate("/home")} 
            className="w-9 h-9 rounded-full flex items-center justify-center text-text-primary hover:bg-surface-raised transition-colors cursor-pointer"
            title="Back to Home"
            aria-label="Back to Home"
          >
            <ArrowLeft size={18} strokeWidth={2.5} />
          </button>
          <h1 id="heading-my-bookings" className="text-[15px] font-bold text-text-primary scroll-mt-24">
            My Bookings
          </h1>
          <div className="w-9 h-9"></div>
        </div>

        <div className="max-w-xl mx-auto p-4 space-y-6">
          {/* Segmented Filter Control */}
          <div
            id="bookings-filter-control"
            role="tablist"
            aria-label="Booking status filter"
            className="p-1 rounded-2xl tab-track-premium flex gap-1 items-center scroll-mt-24"
          >
            {(["upcoming", "completed", "cancelled"] as const).map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button 
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`relative flex-1 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors min-h-[40px] cursor-pointer whitespace-nowrap ${
                    isActive 
                      ? "text-accent-text font-extrabold" 
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                  onClick={() => setActiveTab(tab)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="player-bookings-tab"
                      transition={TAB_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-primary-lime tab-active-lime-shadow pointer-events-none"
                    />
                  )}
                  <span className="relative z-10">{tab}</span>
                </button>
              );
            })}
          </div>

          {/* List */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              id="walkthrough-qr-pass-section"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={TAB_PANEL_TRANSITION}
              className="flex flex-col gap-4 scroll-mt-24"
            >
              {/* 15-Minute Payment Policy Notice */}
              {activeTab === "upcoming" && filteredBookings.some(b => b.status === BookingStatus.PENDING || b.status === BookingStatus.PENDING_PAYMENT) && (
                <div className="bg-[#FACC15]/10 border border-[#FACC15]/30 rounded-2xl p-3 flex items-center gap-2.5 text-[#FACC15] text-xs">
                  <Clock size={16} className="shrink-0" />
                <p>
                  <strong>15-Minute Payment Policy:</strong> Pending reservations are automatically released if payment is not completed within 15 minutes.
                </p>
              </div>
            )}

            {loading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <BookingCardSkeleton key={idx} />
              ))
            ) : allBookings.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No bookings yet"
                description="You don't have any bookings scheduled at the moment. Find a pitch near you to get playing."
                actionText="Find a pitch"
                onAction={() => navigate("/home")}
                accentColor="lime"
                className="my-4"
              />
            ) : filteredBookings.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title={`No ${activeTab} bookings`}
                description={`You don't have any ${activeTab} bookings scheduled at the moment.`}
                actionText="Find a pitch"
                onAction={() => navigate("/home")}
                accentColor="lime"
                className="my-4"
              />
            ) : (
              filteredBookings.map((b) => {
                const bAny = b as any;
                const isHoldExpired = bookingService.isHoldExpired(bAny);
                const isTentative = b.status === BookingStatus.TENTATIVE;
                const isOpenTentative = isTentative && !isHoldExpired && b.status !== BookingStatus.PREEMPTED && b.status !== BookingStatus.CANCELLED;
                const isPendingPayment =
                  b.status === BookingStatus.PENDING ||
                  b.status === BookingStatus.PENDING_PAYMENT ||
                  (b.status as any) === "temporarily_held";
                const isPendingExpired = isPendingPayment && bookingService.isPendingBookingExpired(bAny);
                const remainingMs = isPendingPayment ? bookingService.getRemainingPaymentTimeMs(bAny) : 0;
                const isPlayerCancellable = PLAYER_CANCELLABLE_STATUSES.has(String(b.status || ""));
                const matchedTurf = turfs.find((t) => t.id === (b.pitchId || bAny.turfId));
                const ownerContact = bAny.contactPhone || matchedTurf?.contactPhone || matchedTurf?.contactEmail;
                const bookingRefCode = getBookingRefCode(b);
                const supportCancelHref = getSupportMailto(
                  `Cancellation request for booking #${bookingRefCode}`,
                  `Hi Pitchly Support,\n\nPlease help me cancel booking #${bookingRefCode} at ${bAny.pitchName || bAny.turfName || "Football Pitch"} (${b.date} ${b.time}).\n`
                );

                return (
                <div key={b.id} className="bg-surface-card rounded-2xl p-4 border border-border-subtle space-y-4 card-premium-hover">
                  <div className="flex justify-between items-center pb-3 border-b border-border-subtle">
                    <div>
                      <p className="text-text-primary font-bold text-sm">
                        {formatBookingDate(b.date)}
                      </p>
                      <p className="text-text-secondary text-xs font-medium mt-0.5">
                        {formatBookingTime(b.time, (b as any).slots, (b as any).duration)}
                      </p>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1.5">
                      <p className="text-text-primary font-black text-sm">
                        UGX {((b as any).totalPrice || (b as any).price || 0).toLocaleString()}
                      </p>
                      {isPendingExpired ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30">
                          EXPIRED (15M)
                        </span>
                      ) : b.status === BookingStatus.PREEMPTED ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30">
                          Taken by another player
                        </span>
                      ) : (isTentative && isHoldExpired) ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-text-disabled/10 text-text-tertiary border-text-disabled/30 flex items-center gap-1">
                          <Clock size={10} />
                          Reservation expired
                        </span>
                      ) : isOpenTentative ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-amber-500/10 text-amber-300 border-amber-500/30 flex items-center gap-1">
                          <Clock size={10} />
                          Reservation, pay at the pitch · not guaranteed
                        </span>
                      ) : (b.status === BookingStatus.CONFIRMED && bAny.bookingTier === 'TENTATIVE') ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30 flex items-center gap-1">
                          <CheckCircle2 size={10} />
                          Confirmed · pay UGX {(bAny.balanceDue ?? ((bAny.totalPrice || bAny.price || 0))).toLocaleString()} at the pitch
                        </span>
                      ) : b.status === BookingStatus.DEPOSIT_PAID ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-primary-lime/10 text-primary-lime border-primary-lime/30">
                          DEPOSIT PAID
                        </span>
                      ) : ((b.status === BookingStatus.PAYMENT_SUBMITTED || b.status === BookingStatus.PENDING_PAYMENT) && (b as any).bookingTier === 'DEPOSIT') ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30">
                          AWAITING VERIFICATION
                        </span>
                      ) : isPendingPayment ? (
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30 flex items-center gap-1">
                          <Clock size={10} className="animate-pulse" />
                          PAY IN {Math.max(1, Math.ceil(remainingMs / 60000))}M
                        </span>
                      ) : (
                        <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${
                          b.status === BookingStatus.CONFIRMED || b.status === BookingStatus.COMPLETED || b.status === BookingStatus.CHECKED_IN
                            ? "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30"
                            : b.status === BookingStatus.CANCELLED || b.status === BookingStatus.REJECTED || b.status === BookingStatus.NO_SHOW
                              ? "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30"
                              : "bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30"
                        }`}>
                          {b.status.toUpperCase().replace('_', ' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="w-18 h-18 rounded-2xl overflow-hidden shrink-0 border border-border-subtle bg-surface-raised shadow-xs">
                      {!(b as any).image || (b.id && failedBookingIds.has(b.id)) ? (
                        <PhotoPlaceholder className="w-full h-full" />
                      ) : (
                        <img 
                          src={(b as any).image} 
                          alt="Pitch"
                          className="w-full h-full object-cover"
                          onError={() => {
                            if (b.id) {
                              setFailedBookingIds((prev) => new Set(prev).add(b.id!));
                            }
                          }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <div className="flex items-center gap-2">
                        <h3 className="text-text-primary font-extrabold text-[15px] leading-tight truncate">
                          {(b as any).pitchName || (b as any).turfName || "Football Pitch"}
                        </h3>
                        <span className="shrink-0 text-[10px] font-mono font-bold text-text-tertiary bg-surface-raised px-1.5 py-0.5 rounded border border-border-subtle">
                          #{bookingRefCode}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-1.5 text-text-secondary text-xs font-medium mt-1 truncate">
                        <MapPin size={13} className="text-primary-lime shrink-0" />
                        <span className="truncate">{(b as any).location || "Kampala, Uganda"}</span>
                      </div>

                      {(b as any).pitchFormat?.trim() ? (
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-text-secondary bg-surface-raised px-2 py-0.5 rounded-md border border-border-subtle">
                            {(b as any).pitchFormat.trim()}
                          </span>
                        </div>
                      ) : null}

                      {/* Tentative Preemption Warning Note */}
                      {b.status === BookingStatus.TENTATIVE && !isHoldExpired && (
                        <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 px-2.5 py-1.5 rounded-md border border-amber-500/20 mt-2">
                          <Clock size={12} className="shrink-0 text-amber-400" />
                          <span className="truncate">Preemptible hold: unconfirmed without deposit. Lock in now!</span>
                        </div>
                      )}

                      {/* Preempted Status Note */}
                      {b.status === BookingStatus.PREEMPTED && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#EF4444] bg-[#EF4444]/10 px-2.5 py-1.5 rounded-md border border-[#EF4444]/20 mt-2">
                          <AlertTriangle size={12} className="shrink-0" />
                          <span>Slot reallocated to a paying squad. Choose another slot.</span>
                        </div>
                      )}

                      {/* Deposit Paid Note */}
                      {b.status === BookingStatus.DEPOSIT_PAID ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-primary-lime bg-primary-lime/10 px-2.5 py-1 rounded-md border border-primary-lime/20 mt-2">
                          <CheckCircle2 size={12} className="shrink-0" />
                          <span>Deposit Paid · Balance: UGX {((b as any).balanceDue || Math.max(0, ((b as any).totalPrice || (b as any).price || 0) - ((b as any).depositAmount || 0))).toLocaleString()}</span>
                        </div>
                      ) : (b.status === BookingStatus.PAYMENT_SUBMITTED || (b.status as any) === 'PAYMENT_SUBMITTED') ? (
                        bookingService.isPaymentCutoffPassed(b) ? (
                          <div className="flex items-center gap-1.5 text-[11px] text-[#EF4444] bg-[#EF4444]/10 px-2.5 py-1.5 rounded-md border border-[#EF4444]/20 mt-2">
                            <AlertTriangle size={12} className="shrink-0" />
                            <span>Not confirmed in time. This booking has been cancelled.</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] text-[#FACC15] bg-[#FACC15]/10 px-2.5 py-1.5 rounded-md border border-[#FACC15]/20 mt-2">
                            <Clock size={12} className="shrink-0 text-amber-400" />
                            <span>Waiting for the Pitch Manager to confirm. Cancelled automatically at {formatCutoffLabel(bookingService.getPaymentCutoffMs(b))} if not confirmed.</span>
                          </div>
                        )
                      ) : (b.status === BookingStatus.PENDING_PAYMENT && (b as any).bookingTier === 'DEPOSIT') ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#FACC15] bg-[#FACC15]/10 px-2.5 py-1 rounded-md border border-[#FACC15]/20 mt-2">
                          <Clock size={12} className="shrink-0" />
                          <span>Deposit Payment Submitted · Awaiting Verification</span>
                        </div>
                      ) : null}

                      {bAny.cancellationReason && b.status !== BookingStatus.PREEMPTED && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#EF4444] bg-[#EF4444]/10 px-2 py-1 rounded-md border border-[#EF4444]/20 mt-2">
                          <AlertTriangle size={12} className="shrink-0" />
                          <span className="truncate">{bAny.cancellationReason}</span>
                        </div>
                      )}

                      {refundByBookingId[b.id] && (
                        <div className="mt-2 rounded-lg border border-border-subtle bg-surface-raised px-2.5 py-2 text-[11px] space-y-0.5 text-left">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-text-primary flex items-center gap-1">
                              <RotateCcw size={11} className="text-primary-lime" />
                              Refund Request (UGX {refundByBookingId[b.id].amount.toLocaleString()})
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                refundByBookingId[b.id].status === "COMPLETED"
                                  ? "bg-[#22C55E]/15 text-[#22C55E]"
                                  : refundByBookingId[b.id].status === "APPROVED"
                                  ? "bg-[#38BDF8]/15 text-[#38BDF8]"
                                  : refundByBookingId[b.id].status === "REJECTED"
                                  ? "bg-[#EF4444]/15 text-[#EF4444]"
                                  : "bg-[#FACC15]/15 text-[#FACC15]"
                              }`}
                            >
                              {refundByBookingId[b.id].status}
                            </span>
                          </div>
                          {refundByBookingId[b.id].refundTxRef && (
                            <p className="text-[10px] text-text-secondary font-mono">
                              Refund MoMo Ref: {refundByBookingId[b.id].refundTxRef}
                            </p>
                          )}
                          {refundByBookingId[b.id].ownerNotes && (
                            <p className="text-[10px] text-text-secondary">
                              Note: {refundByBookingId[b.id].ownerNotes}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border-subtle flex items-center justify-end gap-2 flex-wrap">
                    <button 
                      onClick={() => setActiveReportMenu(activeReportMenu === b.id ? null : b.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-tertiary hover:text-text-secondary text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer mr-auto"
                    >
                      <ShieldAlert size={13} />
                      <span>Report</span>
                    </button>

                    <button
                      onClick={() => handleChatOwner(b)}
                      className="px-3 py-1.5 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                      title="Chat with Pitch Manager"
                    >
                      <MessageSquare size={13} className="text-primary-lime" />
                      <span>Chat Host</span>
                    </button>

                    {/* Structured Refund Request trigger for paid/deposit/payment-submitted bookings */}
                    {!refundByBookingId[b.id] &&
                      Boolean(b.ownerId) &&
                      computeRefundableAmount(b) > 0 &&
                      (b.status === BookingStatus.CONFIRMED ||
                        b.status === BookingStatus.DEPOSIT_PAID ||
                        b.status === BookingStatus.PAYMENT_SUBMITTED ||
                        b.status === BookingStatus.REJECTED ||
                        b.status === BookingStatus.CANCELLED) &&
                      (bAny.bookingTier !== "TENTATIVE" ||
                        Boolean(bAny.paymentProofUrl || bAny.transactionRef || bAny.paymentStatus === "PAID" || bAny.paymentStatus === "PARTIAL" || bAny.paymentStatus === "SUBMITTED")) && (
                        <button
                          type="button"
                          onClick={() => openRefundModal(b)}
                          className="px-3 py-1.5 rounded-xl bg-surface-raised hover:bg-amber-500/15 hover:text-amber-500 border border-border-subtle text-text-secondary text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RotateCcw size={13} />
                          <span>Request Refund</span>
                        </button>
                      )}

                    {/* Preempted or Cancelled button to find new slot */}
                    {(b.status === BookingStatus.PREEMPTED || b.status === BookingStatus.CANCELLED) && (
                      <button
                        className="px-3 py-1.5 rounded-xl bg-surface-raised hover:bg-surface-card border border-border-subtle text-text-primary text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        onClick={() => navigate('/home')}
                      >
                        <Calendar size={13} className="text-primary-lime" />
                        <span>Book New Slot</span>
                      </button>
                    )}

                    {activeTab === "upcoming" && (
                      <>
                        {/* Lock in / secure tentative reservation button */}
                        {isOpenTentative && (
                          <button
                            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                            onClick={() => navigate(`/booking-confirmation/${b.id}?openUpgrade=true`)}
                          >
                            <ShieldCheck size={13} />
                            <span>Secure with a deposit</span>
                          </button>
                        )}

                        {isPlayerCancellable && (
                          <button
                            disabled={actionLoadingId === b.id}
                            className="px-3 py-1.5 rounded-xl bg-surface-raised hover:bg-[#EF4444]/20 hover:text-[#EF4444] border border-border-subtle text-text-secondary text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                            onClick={() => {
                              setConfirmModal({
                                bookingId: b.id,
                                action: "CANCEL",
                                title: "Cancel Match Booking?",
                                message: "Are you sure you want to cancel this booking? This will release the slot for other players."
                              });
                            }}
                          >
                            {actionLoadingId === b.id ? (
                              <Loader2 size={13} className="animate-spin text-[#EF4444]" />
                            ) : null}
                            <span>Cancel</span>
                          </button>
                        )}
                        <button
                          className={`px-4 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95 ${
                            isOpenTentative
                              ? "bg-surface-raised hover:bg-surface-card border border-border-subtle text-text-primary"
                              : "bg-primary-lime hover:bg-[#96E600] text-accent-text"
                          }`}
                          onClick={() => navigate(`/booking-confirmation/${b.id}`)}
                        >
                          <QrCode size={13} />
                          <span>{isOpenTentative ? "View Details" : "View Pass"}</span>
                        </button>
                        {!isPlayerCancellable && (
                          <div className="w-full pt-1 text-right">
                            <span className="text-[11px] text-text-secondary">
                              <a
                                href={supportCancelHref}
                                className="hover:text-primary-lime underline underline-offset-2 transition-colors"
                              >
                                To cancel, contact the Pitch Manager or support
                              </a>
                              {ownerContact ? ` (${ownerContact})` : ""}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                    {activeTab === "completed" && b.status === BookingStatus.CHECKED_IN && (
                      <button
                        className="px-4 py-1.5 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                        onClick={() => navigate(`/booking-confirmation/${b.id}`)}
                      >
                        <QrCode size={13} />
                        <span>View Pass</span>
                      </button>
                    )}
                    {activeTab === "completed" && FEATURES.matchInvites && FEATURES.squads && (
                      <button 
                        onClick={() => navigate(`/match-summary/${b.id}`)}
                        className="px-4 py-2 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                        id={`match-summary-btn-${b.id}`}
                      >
                        <Trophy size={14} />
                        Summary
                      </button>
                    )}
                    {activeTab === "cancelled" && (
                      <button 
                        disabled={actionLoadingId === b.id}
                        className="px-4 py-2 rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] border border-[#EF4444]/30 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        onClick={() => {
                          setConfirmModal({
                            bookingId: b.id,
                            action: "DELETE",
                            title: "Delete Booking History?",
                            message: "Are you sure you want to permanently remove this cancelled booking record?"
                          });
                        }}
                      >
                        {actionLoadingId === b.id ? (
                          <Loader2 size={13} className="animate-spin text-[#EF4444]" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  {/* Expandable Report Selection Menu */}
                  <AnimatePresence initial={false}>
                    {activeReportMenu === b.id && (
                      <motion.div
                        key={`report-${b.id}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 p-2 bg-surface-raised rounded-xl border border-border-subtle space-y-1 text-left">
                          <button
                            onClick={() => {
                              setReportTarget({ type: ReportTargetType.BOOKING, id: b.id });
                              setActiveReportMenu(null);
                            }}
                            className="w-full p-2.5 text-xs font-bold text-text-primary hover:bg-border-subtle rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                          >
                            <AlertTriangle size={15} className="text-[#FACC15]" />
                            <span>Report booking issue (no-show, condition)</span>
                          </button>
                          <button
                            onClick={() => {
                              setReportTarget({ type: ReportTargetType.USER, id: b.ownerId || "unknown_owner" });
                              setActiveReportMenu(null);
                            }}
                            className="w-full p-2.5 text-xs font-bold text-[#EF4444] hover:bg-border-subtle rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                          >
                            <User size={15} />
                            <span>Report Pitch Manager (conduct, fraud)</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {reportTarget && (
        <ReportModal
          isOpen={!!reportTarget}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          reporterRole="player"
        />
      )}

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirmModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
            onClick={() => setConfirmModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={MODAL_SPRING}
              className="bg-surface-card border border-border-subtle p-5 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-text-primary">{confirmModal.title}</h3>
                  <p className="text-xs text-text-secondary mt-1">{confirmModal.message}</p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                <button
                  onClick={() => setConfirmModal(null)}
                  className="px-3.5 py-2 rounded-xl bg-surface-raised hover:bg-border-subtle text-text-secondary text-xs font-bold transition-all cursor-pointer"
                >
                  Go Back
                </button>
                <button
                  onClick={handleConfirmAction}
                  className="px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-[#EF4444]/90 text-white text-xs font-black transition-all shadow-md cursor-pointer"
                >
                  {confirmModal.action === "CANCEL" ? "Yes, Cancel Slot" : "Yes, Delete"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Request Refund Modal */}
      <AnimatePresence>
        {refundModalBooking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
            onClick={() => setRefundModalBooking(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={MODAL_SPRING}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card border border-border-subtle rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 text-left"
            >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                  <RotateCcw size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-text-primary">Request a Refund</h3>
                  <p className="text-[11px] text-text-secondary">
                    {refundModalBooking.pitchName || refundModalBooking.turfName} · UGX{" "}
                    {computeRefundableAmount(refundModalBooking).toLocaleString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRefundModalBooking(null)}
                className="p-1.5 rounded-lg bg-surface-raised text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSubmitRefund} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">
                  Refund Mobile Money Network
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["MTN", "AIRTEL"] as const).map((net) => (
                    <button
                      key={net}
                      type="button"
                      onClick={() => setRefundNetwork(net)}
                      className={`py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                        refundNetwork === net
                          ? "bg-primary-lime/15 border-primary-lime text-primary-lime"
                          : "bg-surface-raised border-border-subtle text-text-secondary"
                      }`}
                    >
                      {net === "MTN" ? "MTN MoMo" : "Airtel Money"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">
                  Mobile Money Phone Number
                </label>
                <input
                  type="tel"
                  value={refundPhone}
                  onChange={(e) => setRefundPhone(e.target.value)}
                  placeholder="e.g. 0772 123 456"
                  required
                  minLength={7}
                  maxLength={30}
                  className="w-full h-11 px-3 rounded-xl bg-surface-raised border border-border-subtle text-sm text-text-primary focus:outline-none focus:border-primary-lime"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">
                  Reason for Refund
                </label>
                <textarea
                  rows={3}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Explain why you are requesting a refund (e.g. rainout, venue issue, double transfer)..."
                  required
                  minLength={5}
                  maxLength={1000}
                  className="w-full p-3 rounded-xl bg-surface-raised border border-border-subtle text-xs sm:text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary-lime resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setRefundModalBooking(null)}
                  className="px-4 py-2 rounded-xl bg-surface-raised text-text-secondary text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund || refundReason.trim().length < 5 || refundPhone.trim().length < 7}
                  className="px-4 py-2 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submittingRefund && <Loader2 size={13} className="animate-spin" />}
                  <span>{submittingRefund ? "Submitting..." : "Submit Refund Request"}</span>
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
};
