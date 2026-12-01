import { useCallback, useEffect, useMemo, useState } from "react";
import { useBookings } from "../context/BookingContext";
import { useUser } from "../context/UserContext";
import { bookingService } from "../services/bookingService";
import { notificationService } from "../services/notificationService";
import { Booking as FirebaseBooking, Notification } from "../types/firebase";
import { Booking as AppBooking, BookingStatus } from "../types";
import { formatCutoffLabel } from "../utils/paymentCutoff";

export type UserBookingRecord = Partial<FirebaseBooking> &
  Partial<AppBooking> & {
    id: string;
    date: string;
    status: BookingStatus | string;
    refundStatus?: string;
    refundAmount?: number;
    refundReason?: string;
  };

export interface UpcomingBookingItem {
  booking: UserBookingRecord;
  kickoffMs: number;
  statusLabel: string;
  tone: "confirmed" | "warning" | "hold";
  helperNote?: string;
  needsPaymentAction: boolean;
  balanceDue: number;
  totalAmount: number;
}

export interface CancellationOrRefundItem {
  booking: UserBookingRecord;
  alertKey: string;
  title: string;
  reason: string;
  severity: "danger" | "warning" | "info";
  refundStatusLabel?: string;
  refundTone?: "pending" | "completed" | "action" | "none";
  paidAmount: number;
  eventMs: number;
  canDismiss: boolean;
}

const DISMISSED_ALERTS_KEY = "pitchly_dismissed_home_alerts";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function toMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === "object" && value !== null) {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === "function") {
      return maybeTs.toDate().getTime();
    }
    if (typeof maybeTs.seconds === "number") {
      return maybeTs.seconds * 1000;
    }
  }
  return 0;
}

export function getBookingKickoffMs(booking: UserBookingRecord): number {
  if (!booking.date) return NaN;
  const normalized =
    Array.isArray(booking.slots) && booking.slots.length > 0
      ? booking
      : { ...booking, time: booking.time || booking.timeSlot || "23:59" };
  return bookingService.getBookingKickoffMs(normalized as FirebaseBooking);
}

function getAlertKey(booking: UserBookingRecord): string {
  const stamp =
    booking.cancelledAt ||
    booking.preemptedAt ||
    booking.updatedAt ||
    booking.refundStatus ||
    booking.status ||
    "";
  return `${booking.id}:${String(stamp)}`;
}

function formatUgx(amount: number): string {
  return `UGX ${Math.round(amount).toLocaleString()}`;
}

function getPaidAmount(booking: UserBookingRecord): number {
  if (typeof booking.refundAmount === "number" && booking.refundAmount > 0) {
    return booking.refundAmount;
  }
  const paymentStatus = String(booking.paymentStatus || "").toUpperCase();
  const deposit = Number(booking.depositAmount || 0);
  const total = Number(booking.totalPrice || booking.price || 0);

  if (paymentStatus === "PARTIAL" && deposit > 0) return deposit;
  if (
    paymentStatus === "PAID" ||
    paymentStatus === "APPROVED" ||
    paymentStatus === "DISPUTED" ||
    paymentStatus === "SUBMITTED"
  ) {
    return deposit > 0 && booking.bookingTier === "DEPOSIT" ? deposit : total;
  }
  return 0;
}

function classifyUpcoming(booking: UserBookingRecord): UpcomingBookingItem {
  const status = String(booking.status || "").toUpperCase();
  const kickoffMs = getBookingKickoffMs(booking);
  const balanceDue = Number(booking.balanceDue || 0);
  const totalAmount = Number(booking.totalPrice || booking.price || 0);

  if (status === BookingStatus.CONFIRMED || status === BookingStatus.CHECKED_IN) {
    return {
      booking,
      kickoffMs,
      statusLabel: status === BookingStatus.CHECKED_IN ? "Checked In" : "Confirmed",
      tone: "confirmed",
      needsPaymentAction: false,
      balanceDue,
      totalAmount,
    };
  }

  if (status === BookingStatus.DEPOSIT_PAID) {
    return {
      booking,
      kickoffMs,
      statusLabel: "Deposit Paid",
      tone: "confirmed",
      helperNote:
        balanceDue > 0 ? `Balance due at venue: ${formatUgx(balanceDue)}` : undefined,
      needsPaymentAction: false,
      balanceDue,
      totalAmount,
    };
  }

  if (status === BookingStatus.PAYMENT_SUBMITTED) {
    const cutoffMs = bookingService.getPaymentCutoffMs(booking as FirebaseBooking);
    return {
      booking,
      kickoffMs,
      statusLabel: "Awaiting Confirmation",
      tone: "warning",
      helperNote: Number.isFinite(cutoffMs)
        ? `Owner confirmation cutoff: ${formatCutoffLabel(cutoffMs)}`
        : "Waiting for pitch owner to verify your payment",
      needsPaymentAction: false,
      balanceDue,
      totalAmount,
    };
  }

  if (status === BookingStatus.TENTATIVE) {
    const expiryMs = toMillis(booking.holdExpiresAt);
    return {
      booking,
      kickoffMs,
      statusLabel: "Unpaid Hold",
      tone: "hold",
      helperNote:
        expiryMs > Date.now()
          ? `Hold expires ${formatCutoffLabel(expiryMs)} · Pay now to lock slot`
          : "Unpaid hold can be taken by a paid booking · Pay to lock slot",
      needsPaymentAction: true,
      balanceDue,
      totalAmount,
    };
  }

  return {
    booking,
    kickoffMs,
    statusLabel: "Payment Pending",
    tone: "warning",
    helperNote: "Complete payment to confirm your slot",
    needsPaymentAction: true,
    balanceDue,
    totalAmount,
  };
}

function classifyCancellationOrRefund(
  booking: UserBookingRecord,
  isHoldExpired: boolean,
  isCutoffPassed: boolean,
  eventMs: number
): CancellationOrRefundItem {
  const status = String(booking.status || "").toUpperCase();
  const paymentStatus = String(booking.paymentStatus || "").toUpperCase();
  const rawRefundStatus = String(booking.refundStatus || "").toUpperCase();
  const paidAmount = getPaidAmount(booking);
  const alertKey = getAlertKey(booking);

  // Explicit refund status if stored on document
  if (rawRefundStatus === "REFUNDED" || rawRefundStatus === "COMPLETED") {
    return {
      booking,
      alertKey,
      title: "Refund Completed",
      reason:
        booking.refundReason ||
        booking.cancellationReason ||
        "Your refund for this cancelled booking has been completed.",
      severity: "info",
      refundStatusLabel:
        paidAmount > 0 ? `Refunded · ${formatUgx(paidAmount)}` : "Refund Completed",
      refundTone: "completed",
      paidAmount,
      eventMs,
      canDismiss: true,
    };
  }

  if (
    rawRefundStatus === "PENDING" ||
    rawRefundStatus === "PROCESSING" ||
    rawRefundStatus === "INITIATED" ||
    rawRefundStatus === "APPROVED"
  ) {
    return {
      booking,
      alertKey,
      title: "Refund In Progress",
      reason:
        booking.refundReason ||
        booking.cancellationReason ||
        "Your cancellation refund is being processed.",
      severity: "warning",
      refundStatusLabel:
        paidAmount > 0 ? `Refund Processing · ${formatUgx(paidAmount)}` : "Refund Processing",
      refundTone: "pending",
      paidAmount,
      eventMs,
      canDismiss: false,
    };
  }

  // Active Payment Dispute / Refund Under Review
  if (status === BookingStatus.DISPUTED || paymentStatus === "DISPUTED") {
    return {
      booking,
      alertKey,
      title: "Refund & Dispute Under Review",
      reason:
        booking.cancellationReason ||
        booking.rejectionReason ||
        "Your payment dispute is under review by Pitchly support for refund resolution.",
      severity: "warning",
      refundStatusLabel:
        paidAmount > 0 ? `Refund Under Review · ${formatUgx(paidAmount)}` : "Refund Under Review",
      refundTone: "pending",
      paidAmount,
      eventMs,
      canDismiss: false,
    };
  }

  if (status === BookingStatus.PREEMPTED) {
    return {
      booking,
      alertKey,
      title: "Slot Reassigned",
      reason:
        booking.cancellationReason ||
        "Your unpaid hold was taken by a confirmed paid booking. Pick another open slot below.",
      severity: "warning",
      refundStatusLabel: "No payment charged",
      refundTone: "none",
      paidAmount: 0,
      eventMs,
      canDismiss: true,
    };
  }

  if (status === BookingStatus.REJECTED) {
    const hadSubmittedPayment =
      paymentStatus === "SUBMITTED" ||
      paymentStatus === "PAID" ||
      paymentStatus === "PARTIAL" ||
      paidAmount > 0;
    return {
      booking,
      alertKey,
      title: "Payment Rejected",
      reason:
        booking.rejectionReason ||
        booking.cancellationReason ||
        "The pitch owner could not verify your payment proof. Review details or contact support.",
      severity: "danger",
      refundStatusLabel: hadSubmittedPayment
        ? paidAmount > 0
          ? `Payment Unverified · ${formatUgx(paidAmount)}`
          : "Payment Unverified — Contact Venue"
        : "No payment confirmed",
      refundTone: hadSubmittedPayment ? "action" : "none",
      paidAmount,
      eventMs,
      canDismiss: true,
    };
  }

  if (isHoldExpired) {
    return {
      booking,
      alertKey,
      title: "Hold Expired",
      reason: "Your unpaid reservation hold timed out and the slot was released.",
      severity: "warning",
      refundStatusLabel: "No payment charged",
      refundTone: "none",
      paidAmount: 0,
      eventMs,
      canDismiss: true,
    };
  }

  if (isCutoffPassed) {
    return {
      booking,
      alertKey,
      title: "Confirmation Cutoff Passed",
      reason:
        "Payment was not verified before the kickoff cutoff and the slot was released.",
      severity: "danger",
      refundStatusLabel:
        paidAmount > 0
          ? `Refund Check Needed · ${formatUgx(paidAmount)}`
          : "Contact venue if payment was sent",
      refundTone: "action",
      paidAmount,
      eventMs,
      canDismiss: true,
    };
  }

  if (status === BookingStatus.NO_SHOW) {
    return {
      booking,
      alertKey,
      title: "Marked No-Show",
      reason:
        booking.cancellationReason || "This booking was marked as a no-show by the venue.",
      severity: "warning",
      refundStatusLabel: paidAmount > 0 ? "Non-refundable per venue policy" : "No payment charged",
      refundTone: "none",
      paidAmount,
      eventMs,
      canDismiss: true,
    };
  }

  // Standard CANCELLED booking — determine refund state from paymentStatus & cancellation window
  const wasPaid =
    paymentStatus === "PAID" ||
    paymentStatus === "PARTIAL" ||
    paymentStatus === "APPROVED" ||
    paymentStatus === "SUBMITTED";

  return {
    booking,
    alertKey,
    title: "Booking Cancelled",
    reason:
      booking.cancellationReason ||
      booking.rejectionReason ||
      "This reservation was cancelled.",
    severity: "danger",
    refundStatusLabel: wasPaid
      ? paidAmount > 0
        ? `Refund Status Pending · ${formatUgx(paidAmount)}`
        : "Refund Status Pending"
      : "No payment charged",
    refundTone: wasPaid ? "pending" : "none",
    paidAmount,
    eventMs,
    canDismiss: true,
  };
}

export function useUserBookingStatus() {
  const { user, loading: authLoading } = useUser();
  const { bookings: contextBookings, loading: contextLoading } = useBookings();

  const [freshBookings, setFreshBookings] = useState<UserBookingRecord[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState<Notification[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedKeys, setDismissedKeys] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_ALERTS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  // Reset manual override when auth user changes
  useEffect(() => {
    setFreshBookings(null);
  }, [user?.uid]);

  // Keep relative countdowns fresh every minute
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Subscribe to real-time unread notifications for the signed-in user
  useEffect(() => {
    if (!user?.uid) {
      setUnreadNotifications([]);
      return;
    }
    const unsubscribe = notificationService.subscribeUserNotifications(user.uid, (list) => {
      setUnreadNotifications(list.filter((n) => !n.isRead && !n.read));
    });
    return () => unsubscribe();
  }, [user?.uid]);

  const refresh = useCallback(async () => {
    if (!user?.uid) {
      setFreshBookings(null);
      return;
    }
    setRefreshing(true);
    try {
      const latest = await bookingService.listByUser(user.uid);
      setFreshBookings(latest as UserBookingRecord[]);
    } catch (err) {
      console.warn("Could not refresh user bookings:", err);
    } finally {
      setRefreshing(false);
    }
  }, [user?.uid]);

  // Listen for auto-release / preemption events to stay synchronized immediately
  useEffect(() => {
    if (!user?.uid) return;
    const handleSync = () => {
      refresh();
    };
    window.addEventListener("pitchly:pending_booking_released", handleSync);
    window.addEventListener("pitchly:tentative_booking_preempted", handleSync);
    return () => {
      window.removeEventListener("pitchly:pending_booking_released", handleSync);
      window.removeEventListener("pitchly:tentative_booking_preempted", handleSync);
    };
  }, [user?.uid, refresh]);

  // Combine BookingProvider live state with any manually refreshed snapshot,
  // strictly scoped to the signed-in user's own player bookings.
  const userBookings = useMemo<UserBookingRecord[]>(() => {
    if (!user?.uid) return [];

    const byId = new Map<string, UserBookingRecord>();

    for (const b of contextBookings as UserBookingRecord[]) {
      if (b.playerId === user.uid || b.userId === user.uid) {
        byId.set(b.id, b);
      }
    }

    if (freshBookings) {
      for (const b of freshBookings) {
        if (b.playerId === user.uid || b.userId === user.uid) {
          byId.set(b.id, b);
        }
      }
    }

    return Array.from(byId.values());
  }, [user?.uid, contextBookings, freshBookings]);

  const { upcomingBookings, cancellationsAndRefunds } = useMemo(() => {
    const liveStatuses = new Set<string>([
      BookingStatus.CONFIRMED,
      BookingStatus.DEPOSIT_PAID,
      BookingStatus.CHECKED_IN,
      BookingStatus.TENTATIVE,
      BookingStatus.PAYMENT_SUBMITTED,
      BookingStatus.PENDING_PAYMENT,
      BookingStatus.PENDING,
    ]);

    const disruptedStatuses = new Set<string>([
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
      BookingStatus.PREEMPTED,
      BookingStatus.DISPUTED,
      BookingStatus.NO_SHOW,
    ]);

    const upcoming: UpcomingBookingItem[] = [];
    const cancellations: CancellationOrRefundItem[] = [];

    for (const booking of userBookings) {
      const status = String(booking.status || "").toUpperCase();
      const paymentStatus = String(booking.paymentStatus || "").toUpperCase();
      const refundStatus = String(booking.refundStatus || "").toUpperCase();
      const kickoffMs = getBookingKickoffMs(booking);

      const isHoldExpired =
        status === BookingStatus.TENTATIVE &&
        bookingService.isHoldExpired(booking as FirebaseBooking);
      const isCutoffPassed =
        status === BookingStatus.PAYMENT_SUBMITTED &&
        bookingService.isPaymentCutoffPassed(booking as FirebaseBooking);

      const hasActiveRefundOrDispute =
        status === BookingStatus.DISPUTED ||
        paymentStatus === "DISPUTED" ||
        refundStatus === "PENDING" ||
        refundStatus === "PROCESSING" ||
        refundStatus === "INITIATED" ||
        refundStatus === "APPROVED";

      if (
        liveStatuses.has(status) &&
        !isHoldExpired &&
        !isCutoffPassed &&
        paymentStatus !== "DISPUTED"
      ) {
        const isCheckedInWindow =
          status === BookingStatus.CHECKED_IN &&
          Number.isFinite(kickoffMs) &&
          kickoffMs > nowMs - 2 * 60 * 60 * 1000;

        if ((Number.isFinite(kickoffMs) && kickoffMs > nowMs) || isCheckedInWindow) {
          upcoming.push(classifyUpcoming(booking));
        }
        continue;
      }

      if (
        disruptedStatuses.has(status) ||
        isHoldExpired ||
        isCutoffPassed ||
        hasActiveRefundOrDispute ||
        refundStatus === "REFUNDED" ||
        refundStatus === "COMPLETED"
      ) {
        const eventMs = Math.max(
          toMillis(booking.cancelledAt),
          toMillis(booking.preemptedAt),
          toMillis(booking.updatedAt),
          toMillis(booking.createdAt)
        );
        const item = classifyCancellationOrRefund(
          booking,
          isHoldExpired,
          isCutoffPassed,
          eventMs
        );

        if (item.canDismiss && dismissedKeys[item.alertKey]) {
          continue;
        }

        const isRecentEvent = eventMs > 0 && nowMs - eventMs <= SEVEN_DAYS_MS;
        const affectsTodayOrFuture =
          Number.isFinite(kickoffMs) && kickoffMs >= nowMs - ONE_DAY_MS;

        if (hasActiveRefundOrDispute || isRecentEvent || affectsTodayOrFuture) {
          cancellations.push(item);
        }
      }
    }

    upcoming.sort((a, b) => a.kickoffMs - b.kickoffMs);
    cancellations.sort((a, b) => {
      // Pin active pending refunds / disputes above resolved/dismissable cancellations
      const aPriority = a.refundTone === "pending" ? 1 : 0;
      const bPriority = b.refundTone === "pending" ? 1 : 0;
      if (aPriority !== bPriority) return bPriority - aPriority;
      return b.eventMs - a.eventMs;
    });

    return {
      upcomingBookings: upcoming,
      cancellationsAndRefunds: cancellations,
    };
  }, [userBookings, nowMs, dismissedKeys]);

  const dismissAlert = useCallback((alertKey: string) => {
    setDismissedKeys((prev) => {
      const next = { ...prev, [alertKey]: true };
      try {
        localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    await notificationService.markAsRead(id);
  }, []);

  const loading = authLoading || (Boolean(user) && contextLoading && userBookings.length === 0);

  return {
    userId: user?.uid || null,
    userBookings,
    upcomingBookings,
    nextUpcomingBooking: (upcomingBookings[0]?.booking as FirebaseBooking) || null,
    cancellationsAndRefunds,
    unreadNotifications,
    loading,
    refreshing,
    nowMs,
    refresh,
    dismissAlert,
    markNotificationRead,
  };
}
