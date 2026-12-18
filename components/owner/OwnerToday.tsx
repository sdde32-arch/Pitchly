import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Hourglass,
  Image as ImageIcon,
  Inbox,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Unlock,
  UserPlus,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useUser } from "../../context/UserContext";
import { pitchService } from "../../services/pitchService";
import { bookingService } from "../../services/bookingService";
import { chatService } from "../../services/chatService";
import { Booking, Pitch, SlotAvailability, SlotNote } from "../../types/firebase";
import { BookingStatus } from "../../types";
import { OwnerSetupChecklist } from "../onboarding/OwnerSetupChecklist";
import {
  buildOwnerConfirmUpdates,
  isBookingStale as checkBookingExpired,
} from "./BookingManager";
import { TAB_SPRING } from "../../utils/motion";
import { GateCheckInModal } from "./GateCheckInModal";

export type ClassifiedBooking =
  | { kind: "BOOKED"; booking: Booking }
  | { kind: "WAITING"; variant: "Payment sent" | "Not paid yet"; booking: Booking }
  | { kind: "PROBLEM"; booking: Booking }
  | { kind: "IGNORE" };

type SlotRowState =
  | {
      time: string;
      hour: number;
      kind: "BOOKED";
      booking: Booking;
    }
  | {
      time: string;
      hour: number;
      kind: "WAITING";
      variant: "Payment sent" | "Not paid yet";
      booking: Booking;
    }
  | {
      time: string;
      hour: number;
      kind: "PROBLEM";
      booking: Booking;
    }
  | {
      time: string;
      hour: number;
      kind: "BLOCKED";
      slot: SlotAvailability;
    }
  | {
      time: string;
      hour: number;
      kind: "HELD";
    }
  | {
      time: string;
      hour: number;
      kind: "BOOKED_UNAVAILABLE";
    }
  | {
      time: string;
      hour: number;
      kind: "FREE";
    };

export interface OwnerTodayProps {
  bookings: Booking[];
  loadingBookings: boolean;
  bookingsError?: boolean;
  onRetryBookings?: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
}

function formatLocalDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getOffsetDateISO(dayOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  return formatLocalDateISO(d);
}

function formatShortDate(dateStr: string, todayStr: string, tomorrowStr: string): string {
  if (!dateStr) return "";
  if (dateStr === todayStr) return "Today";
  if (dateStr === tomorrowStr) return "Tomorrow";
  const parts = dateStr.split("-").map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-UG", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split("-").map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return dateStr;
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-UG", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

function parseSlotHour(raw: string | undefined | null): number | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match12 = trimmed.match(/^(\d{1,2})(?::\d{2})?\s*(am|pm)/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const meridiem = match12[2].toLowerCase();
    if (h >= 1 && h <= 12) {
      if (meridiem === "pm" && h !== 12) h += 12;
      if (meridiem === "am" && h === 12) h = 0;
      return h;
    }
  }
  const match24 = trimmed.match(/^(\d{1,2})(?::\d{2})?/);
  if (match24) {
    const h = parseInt(match24[1], 10);
    if (h >= 0 && h < 24) return h;
  }
  return null;
}

function formatHourRange24(hour24: number): string {
  const start = `${String(((hour24 % 24) + 24) % 24).padStart(2, "0")}:00`;
  const end = `${String((((hour24 + 1) % 24) + 24) % 24).padStart(2, "0")}:00`;
  return `${start} – ${end}`;
}

function formatBookingTimeSpan(booking: Booking): string {
  const hours = getBookingHours(booking).sort((a, b) => a - b);
  if (hours.length === 0) return booking.time || "Slot TBD";
  if (hours.length === 1) return formatHourRange24(hours[0]);
  const first = `${String(hours[0]).padStart(2, "0")}:00`;
  const lastEnd = `${String((hours[hours.length - 1] + 1) % 24).padStart(2, "0")}:00`;
  return `${first} – ${lastEnd} (${hours.length}h)`;
}

export function classifyBooking(booking: Booking): ClassifiedBooking {
  const status = String(booking.status || "").toUpperCase();

  if (status === BookingStatus.DISPUTED) {
    return { kind: "PROBLEM", booking };
  }

  if (
    status === BookingStatus.CANCELLED ||
    status === BookingStatus.REJECTED ||
    status === BookingStatus.PREEMPTED ||
    status === BookingStatus.NO_SHOW
  ) {
    return { kind: "IGNORE" };
  }

  if (
    status === BookingStatus.CONFIRMED ||
    status === BookingStatus.DEPOSIT_PAID ||
    status === BookingStatus.CHECKED_IN ||
    status === BookingStatus.COMPLETED
  ) {
    return { kind: "BOOKED", booking };
  }

  if (status === BookingStatus.PAYMENT_SUBMITTED) {
    if (checkBookingExpired(booking as any)) {
      return { kind: "IGNORE" };
    }
    return { kind: "WAITING", variant: "Payment sent", booking };
  }

  if (status === BookingStatus.TENTATIVE) {
    if (bookingService.isHoldExpired(booking) || checkBookingExpired(booking as any)) {
      return { kind: "IGNORE" };
    }
    return { kind: "WAITING", variant: "Not paid yet", booking };
  }

  if (status === BookingStatus.PENDING_PAYMENT || status === BookingStatus.PENDING) {
    if (checkBookingExpired(booking as any) || bookingService.isPendingBookingExpired(booking)) {
      return { kind: "IGNORE" };
    }
    const hasPaymentSent = Boolean(
      booking.paymentProofUrl ||
        booking.transactionRef ||
        booking.paymentStatus === "SUBMITTED"
    );
    return {
      kind: "WAITING",
      variant: hasPaymentSent ? "Payment sent" : "Not paid yet",
      booking,
    };
  }

  return { kind: "IGNORE" };
}

export function countWaitingOwnerBookings(bookings: Booking[]): number {
  const ids = new Set<string>();
  for (const b of bookings) {
    if (classifyBooking(b).kind === "WAITING") {
      ids.add(b.id);
    }
  }
  return ids.size;
}

function getBookingHours(booking: Booking): number[] {
  const rawSlots =
    Array.isArray(booking.slots) && booking.slots.length > 0
      ? booking.slots
      : booking.time
      ? [booking.time]
      : [];
  const hours: number[] = [];
  for (const s of rawSlots) {
    const h = parseSlotHour(s);
    if (h !== null && !hours.includes(h)) {
      hours.push(h);
    }
  }
  return hours;
}

function formatMoneySummary(
  booking: Booking,
  kind: "BOOKED" | "WAITING",
  waitingVariant?: "Payment sent" | "Not paid yet"
): string {
  const total = Number(booking.totalPrice || booking.price || 0);
  const deposit = Number(booking.depositAmount || 0);
  const hasExplicitBalance =
    booking.balanceDue !== undefined &&
    booking.balanceDue !== null &&
    !Number.isNaN(Number(booking.balanceDue));
  const balance = hasExplicitBalance
    ? Math.max(0, Number(booking.balanceDue))
    : Math.max(0, total - deposit);

  const status = String(booking.status || "").toUpperCase();
  const paymentStatus = String(booking.paymentStatus || "").toUpperCase();
  const tier = String(booking.bookingTier || "").toUpperCase();

  if (kind === "BOOKED") {
    if (status === BookingStatus.DEPOSIT_PAID || (paymentStatus === "PARTIAL" && deposit > 0)) {
      const paidText = deposit > 0 ? `Deposit UGX ${deposit.toLocaleString()}` : "Deposit paid";
      return balance > 0 ? `${paidText} · Bal UGX ${balance.toLocaleString()}` : paidText;
    }
    if (paymentStatus === "UNPAID") {
      return balance > 0 ? `Pay at pitch · UGX ${balance.toLocaleString()}` : "Pay at pitch";
    }
    return total > 0 ? `Paid UGX ${total.toLocaleString()}` : "Paid";
  }

  if (waitingVariant === "Payment sent") {
    if (tier === "DEPOSIT" && deposit > 0) {
      return `Deposit UGX ${deposit.toLocaleString()} / ${total.toLocaleString()}`;
    }
    return total > 0 ? `UGX ${total.toLocaleString()} submitted` : "Proof submitted";
  }

  return total > 0 ? `Unpaid hold · UGX ${total.toLocaleString()}` : "Unpaid hold";
}

function formatBlockedReason(slot: SlotAvailability, slotNote?: SlotNote): {
  summary: string;
  phone: string;
  isWalkIn: boolean;
} {
  const note = (slotNote?.blockNote || "").trim();
  const phone = (slotNote?.blockPhone || "").trim();
  const reasonTag = String(slotNote?.blockReason || slot.blockReason || "").toUpperCase();
  const legacyReason = String(slot.reason || "").trim();

  if (reasonTag === "WALK_IN" || legacyReason.toLowerCase() === "walk_in") {
    const label = note ? `Walk-in: ${note}` : "Walk-in / phone booking";
    return {
      summary: phone ? `${label} (${phone})` : label,
      phone,
      isWalkIn: true,
    };
  }
  if (reasonTag === "MAINTENANCE" || legacyReason.toLowerCase() === "maintenance") {
    return {
      summary: note ? `Maintenance: ${note}` : "Closed for maintenance",
      phone: "",
      isWalkIn: false,
    };
  }
  if (note) {
    return {
      summary: phone ? `${note} (${phone})` : note,
      phone,
      isWalkIn: Boolean(phone),
    };
  }
  return {
    summary: legacyReason || "Blocked by Pitch Manager",
    phone: "",
    isWalkIn: false,
  };
}

function formatHoldRemaining(holdExpiresAt?: string): string | null {
  if (!holdExpiresAt) return null;
  const ms = new Date(holdExpiresAt).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return "Expiring";
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m left` : `${hrs}h left`;
}

export const OwnerToday: React.FC<OwnerTodayProps> = ({
  bookings,
  loadingBookings,
  bookingsError = false,
  onRetryBookings,
  soundEnabled = true,
  onToggleSound,
}) => {
  const navigate = useNavigate();
  const { user, userProfile, loading: authLoading } = useUser();
  const ownerId = userProfile?.id || user?.uid || "";

  const yesterdayStr = useMemo(() => getOffsetDateISO(-1), []);
  const todayStr = useMemo(() => getOffsetDateISO(0), []);
  const tomorrowStr = useMemo(() => getOffsetDateISO(1), []);

  // Pitches & Live Availability state
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [loadingPitches, setLoadingPitches] = useState<boolean>(true);
  const [localError, setLocalError] = useState<boolean>(false);
  const [retryKey, setRetryKey] = useState<number>(0);

  const [selectedPitchId, setSelectedPitchId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [slotsAvailability, setSlotsAvailability] = useState<SlotAvailability[]>([]);
  const [slotNotes, setSlotNotes] = useState<Record<string, SlotNote>>({});
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [slotFilter, setSlotFilter] = useState<"ALL" | "OPEN" | "WAITING" | "BOOKED" | "BLOCKED">(
    "ALL"
  );

  // Split Desk Interactive State
  const [queueFilter, setQueueFilter] = useState<"ALL" | "PROOF" | "HOLD">("ALL");
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"QUEUE" | "AVAILABILITY">("QUEUE");
  const mobileDefaultedRef = useRef<boolean>(false);

  // Minimal-Prompt Approve / Reject State
  const prefersReducedMotion = useReducedMotion();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<string>("");
  const [conflictApproveId, setConflictApproveId] = useState<string | null>(null);
  const [exitActionById, setExitActionById] = useState<Record<string, "approved" | "rejected">>({});
  const [openingChatId, setOpeningChatId] = useState<string | null>(null);
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);

  // Lightbox, Walk-In/Block Sheet, Reopen Confirmation, Gate Check-In Modal
  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    playerName: string;
    amountText: string;
    refCode?: string;
  } | null>(null);
  const [blockTarget, setBlockTarget] = useState<{ time: string; hour: number } | null>(null);
  const [blockStep, setBlockStep] = useState<"choose" | "walkin" | "maintenance">("choose");
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [maintenanceNote, setMaintenanceNote] = useState("");
  const [blockFormError, setBlockFormError] = useState("");
  const [unblockTarget, setUnblockTarget] = useState<{
    time: string;
    hour: number;
    summary: string;
  } | null>(null);
  const [savingSlotAction, setSavingSlotAction] = useState<boolean>(false);
  const [isGateCheckInOpen, setIsGateCheckInOpen] = useState<boolean>(false);

  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Periodic cutoff sweep so stale holds don't linger
  useEffect(() => {
    if (!ownerId || bookings.length === 0) return;
    const interval = setInterval(() => {
      bookingService.runCutoffSweep(bookings, ownerId).catch(console.warn);
    }, 30000);
    return () => clearInterval(interval);
  }, [ownerId, bookings]);

  // Load owner's pitches
  useEffect(() => {
    if (authLoading) return;
    if (!ownerId) {
      setPitches([]);
      setLoadingPitches(false);
      return;
    }

    let cancelled = false;
    setLoadingPitches(true);
    setLocalError(false);

    pitchService
      .listByOwnerStrict(ownerId)
      .then((list) => {
        if (cancelled) return;
        setPitches(list);
        if (list.length > 0) {
          setSelectedPitchId((prev) =>
            prev && list.some((p) => p.id === prev) ? prev : list[0].id
          );
        }
        setLoadingPitches(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Operations Desk pitch load failed:", err);
        setLocalError(true);
        setLoadingPitches(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ownerId, authLoading, retryKey]);

  const activePitch = useMemo(
    () => pitches.find((p) => p.id === selectedPitchId) || pitches[0] || null,
    [pitches, selectedPitchId]
  );

  // Subscribe to live slotAvailability for activePitch + selectedDate
  useEffect(() => {
    if (!activePitch?.id || !selectedDate) {
      setSlotsAvailability([]);
      return;
    }
    setLoadingSlots(true);
    const unsub = bookingService.subscribeSlotAvailability(
      activePitch.id,
      selectedDate,
      (list) => {
        setSlotsAvailability(list);
        setLoadingSlots(false);
      },
      (err) => {
        console.error("Operations Desk slotAvailability subscription error:", err);
        setLoadingSlots(false);
      }
    );
    return () => unsub();
  }, [activePitch?.id, selectedDate]);

  // Subscribe to private slotNotes for activePitch + selectedDate (walk-in names/phones)
  useEffect(() => {
    if (!activePitch?.id || !selectedDate || !ownerId) {
      setSlotNotes({});
      return;
    }
    const q = query(
      collection(db, "slotNotes"),
      where("ownerId", "==", ownerId),
      where("pitchId", "==", activePitch.id),
      where("date", "==", selectedDate)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, SlotNote> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as SlotNote;
          if (data.time) {
            next[data.time] = { ...data, id: d.id };
          }
        });
        setSlotNotes(next);
      },
      (err) => {
        console.warn("Operations Desk slotNotes listener error:", err);
      }
    );
    return () => unsub();
  }, [activePitch?.id, selectedDate, ownerId]);

  // Build pitch name lookup map
  const pitchNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of pitches) {
      map.set(p.id, p.name);
    }
    return map;
  }, [pitches]);

  // Compute conflict intelligence across ALL active bookings (BOOKED + WAITING)
  const conflictAnalysis = useMemo(() => {
    const slotOccupancy = new Map<
      string,
      Array<{ id: string; kind: "BOOKED" | "WAITING" }>
    >();

    for (const b of bookings) {
      const c = classifyBooking(b);
      if (c.kind !== "BOOKED" && c.kind !== "WAITING") continue;
      const pId = b.pitchId || b.turfId || "";
      if (!pId || !b.date) continue;
      const hours = getBookingHours(b);
      for (const h of hours) {
        const key = `${pId}_${b.date}_${h}`;
        const list = slotOccupancy.get(key) || [];
        list.push({ id: b.id, kind: c.kind });
        slotOccupancy.set(key, list);
      }
    }

    const byBookingId = new Map<
      string,
      { hasConfirmedConflict: boolean; hasCompetingPending: boolean }
    >();

    for (const entries of slotOccupancy.values()) {
      if (entries.length < 2) continue;
      for (const entry of entries) {
        const others = entries.filter((e) => e.id !== entry.id);
        const existing = byBookingId.get(entry.id) || {
          hasConfirmedConflict: false,
          hasCompetingPending: false,
        };
        if (others.some((o) => o.kind === "BOOKED")) {
          existing.hasConfirmedConflict = true;
        }
        if (others.some((o) => o.kind === "WAITING")) {
          existing.hasCompetingPending = true;
        }
        byBookingId.set(entry.id, existing);
      }
    }

    return byBookingId;
  }, [bookings]);

  // Prioritized Pending Queue across ALL upcoming dates & ALL pitches
  const allPendingItems = useMemo(() => {
    const items: Array<{
      booking: Booking;
      variant: "Payment sent" | "Not paid yet";
      firstHour: number;
    }> = [];

    for (const b of bookings) {
      const c = classifyBooking(b);
      if (c.kind !== "WAITING") continue;
      const hours = getBookingHours(b).sort((a, bHour) => a - bHour);
      items.push({
        booking: b,
        variant: c.variant,
        firstHour: hours.length > 0 ? hours[0] : 99,
      });
    }

    // Sort: Payment sent first -> Soonest date -> Earliest hour
    items.sort((a, b) => {
      if (a.variant !== b.variant) {
        return a.variant === "Payment sent" ? -1 : 1;
      }
      const dateCmp = (a.booking.date || "9999-99-99").localeCompare(
        b.booking.date || "9999-99-99"
      );
      if (dateCmp !== 0) return dateCmp;
      return a.firstHour - b.firstHour;
    });

    return items;
  }, [bookings]);

  const proofSentCount = useMemo(
    () => allPendingItems.filter((i) => i.variant === "Payment sent").length,
    [allPendingItems]
  );
  const unpaidHoldCount = allPendingItems.length - proofSentCount;

  const filteredPendingItems = useMemo(() => {
    if (queueFilter === "PROOF") {
      return allPendingItems.filter((i) => i.variant === "Payment sent");
    }
    if (queueFilter === "HOLD") {
      return allPendingItems.filter((i) => i.variant === "Not paid yet");
    }
    return allPendingItems;
  }, [allPendingItems, queueFilter]);

  // Set smart mobile initial pane once bookings finish loading
  useEffect(() => {
    if (loadingBookings || loadingPitches || mobileDefaultedRef.current) return;
    mobileDefaultedRef.current = true;
    setMobilePane(allPendingItems.length > 0 ? "QUEUE" : "AVAILABILITY");
  }, [loadingBookings, loadingPitches, allPendingItems.length]);

  // Keep selectedBookingId valid when items are approved/rejected
  useEffect(() => {
    if (selectedBookingId && !allPendingItems.some((i) => i.booking.id === selectedBookingId)) {
      const next = allPendingItems[0]?.booking.id || null;
      setSelectedBookingId(next);
    }
  }, [allPendingItems, selectedBookingId]);

  const selectedPendingBooking = useMemo(
    () => allPendingItems.find((i) => i.booking.id === selectedBookingId)?.booking || null,
    [allPendingItems, selectedBookingId]
  );

  const highlightedHours = useMemo(() => {
    if (!selectedPendingBooking) return new Set<number>();
    const pId = selectedPendingBooking.pitchId || selectedPendingBooking.turfId || "";
    if (pId !== activePitch?.id || selectedPendingBooking.date !== selectedDate) {
      return new Set<number>();
    }
    return new Set(getBookingHours(selectedPendingBooking));
  }, [selectedPendingBooking, activePitch?.id, selectedDate]);

  // Sync Availability Board to a booking's pitch, date, and hour
  const focusBookingOnSchedule = (booking: Booking, switchMobileToAvailability = false) => {
    setSelectedBookingId(booking.id);
    const pId = booking.pitchId || booking.turfId;
    if (pId && pitches.some((p) => p.id === pId)) {
      setSelectedPitchId(pId);
    }
    if (booking.date) {
      setSelectedDate(booking.date);
    }
    setSlotFilter("ALL");
    if (switchMobileToAvailability) {
      setMobilePane("AVAILABILITY");
    }

    const hours = getBookingHours(booking).sort((a, b) => a - b);
    if (hours.length > 0) {
      const targetHour = hours[0];
      window.setTimeout(() => {
        const el = document.getElementById(`desk-slot-${targetHour}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 120);
    }
  };

  // Pending count per pitch (for multi-pitch switcher)
  const pendingCountByPitch = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allPendingItems) {
      const pId = item.booking.pitchId || item.booking.turfId || "";
      if (pId) {
        map.set(pId, (map.get(pId) || 0) + 1);
      }
    }
    return map;
  }, [allPendingItems]);

  // Build Hourly Live Availability Rows for activePitch + selectedDate
  const { slotRows, slotSummary } = useMemo(() => {
    if (!activePitch) {
      return {
        slotRows: [] as SlotRowState[],
        slotSummary: { open: 0, booked: 0, waiting: 0, blocked: 0 },
      };
    }

    const openH = parseSlotHour(activePitch.openingHour) ?? 6;
    const rawCloseH = parseSlotHour(activePitch.closingHour) ?? 23;
    const closeH = rawCloseH > openH ? rawCloseH : 23;

    const hourSet = new Set<number>();
    for (let h = openH; h < closeH; h++) {
      hourSet.add(h);
    }

    const hourToBooking = new Map<number, ClassifiedBooking>();
    for (const b of bookings) {
      const pId = b.pitchId || b.turfId;
      if (pId !== activePitch.id || b.date !== selectedDate) continue;
      const c = classifyBooking(b);
      if (c.kind === "IGNORE") continue;

      const hours = getBookingHours(b);
      for (const h of hours) {
        hourSet.add(h);
        const existing = hourToBooking.get(h);
        // Prefer currently selected pending booking, then WAITING, then PROBLEM, then BOOKED
        if (!existing) {
          hourToBooking.set(h, c);
        } else if (selectedBookingId && b.id === selectedBookingId) {
          hourToBooking.set(h, c);
        } else if (
          existing.kind === "BOOKED" &&
          (c.kind === "WAITING" || c.kind === "PROBLEM")
        ) {
          hourToBooking.set(h, c);
        } else if (existing.kind === "PROBLEM" && c.kind === "WAITING") {
          hourToBooking.set(h, c);
        }
      }
    }

    const hourToAvailability = new Map<number, SlotAvailability>();
    for (const slot of slotsAvailability) {
      const h = parseSlotHour(slot.time);
      if (h !== null) {
        hourToAvailability.set(h, slot);
        if (slot.status && slot.status !== "open") {
          hourSet.add(h);
        }
      }
    }

    const sortedHours = Array.from(hourSet).sort((a, b) => a - b);
    let open = 0;
    let booked = 0;
    let waiting = 0;
    let blocked = 0;

    const rows: SlotRowState[] = sortedHours.map((hour) => {
      const time = `${String(hour).padStart(2, "0")}:00`;
      const bookingMatch = hourToBooking.get(hour);

      if (bookingMatch) {
        if (bookingMatch.kind === "WAITING") {
          waiting++;
          return {
            time,
            hour,
            kind: "WAITING",
            variant: bookingMatch.variant,
            booking: bookingMatch.booking,
          };
        }
        if (bookingMatch.kind === "PROBLEM") {
          return {
            time,
            hour,
            kind: "PROBLEM",
            booking: bookingMatch.booking,
          };
        }
        if (bookingMatch.kind === "BOOKED") {
          booked++;
          return {
            time,
            hour,
            kind: "BOOKED",
            booking: bookingMatch.booking,
          };
        }
      }

      const slotDoc = hourToAvailability.get(hour);
      const slotStatus = String(slotDoc?.status || "").toLowerCase();

      if (slotDoc && slotStatus === "blocked") {
        blocked++;
        return { time, hour, kind: "BLOCKED", slot: slotDoc };
      }
      if (slotDoc && slotStatus === "held") {
        waiting++;
        return { time, hour, kind: "HELD" };
      }
      if (slotDoc && (slotStatus === "booked" || slotStatus === "tentative")) {
        booked++;
        return { time, hour, kind: "BOOKED_UNAVAILABLE" };
      }

      open++;
      return { time, hour, kind: "FREE" };
    });

    return {
      slotRows: rows,
      slotSummary: { open, booked, waiting, blocked },
    };
  }, [activePitch, bookings, slotsAvailability, selectedDate, selectedBookingId]);

  const filteredSlotRows = useMemo(() => {
    if (slotFilter === "ALL") return slotRows;
    if (slotFilter === "OPEN") return slotRows.filter((r) => r.kind === "FREE");
    if (slotFilter === "WAITING") {
      return slotRows.filter((r) => r.kind === "WAITING" || r.kind === "HELD");
    }
    if (slotFilter === "BOOKED") {
      return slotRows.filter(
        (r) => r.kind === "BOOKED" || r.kind === "BOOKED_UNAVAILABLE" || r.kind === "PROBLEM"
      );
    }
    if (slotFilter === "BLOCKED") return slotRows.filter((r) => r.kind === "BLOCKED");
    return slotRows;
  }, [slotRows, slotFilter]);

  // ── ACTION HANDLERS ──

  const executeApprove = async (booking: Booking) => {
    setProcessingId(booking.id);
    setConflictApproveId(null);
    setRejectingId(null);
    setExitActionById((prev) => ({ ...prev, [booking.id]: "approved" }));
    const clearExitAction = () =>
      setExitActionById((prev) => {
        if (!(booking.id in prev)) return prev;
        const next = { ...prev };
        delete next[booking.id];
        return next;
      });

    try {
      const isUnpaidHold = booking.status === BookingStatus.TENTATIVE;

      if (isUnpaidHold) {
        if (bookingService.isHoldExpired(booking) || checkBookingExpired(booking as any)) {
          clearExitAction();
          setToast({
            type: "error",
            message: "This booking hold has already expired and the slot is open.",
          });
          return;
        }
        await bookingService.confirmUnpaidReservation(booking);
      } else {
        if (bookingService.isPaymentCutoffPassed(booking)) {
          clearExitAction();
          await bookingService.autoCancelUnconfirmedPayment(booking.id).catch(console.warn);
          setToast({
            type: "error",
            message: "The payment confirmation cutoff for this booking has passed.",
          });
          return;
        }
        if (checkBookingExpired(booking as any)) {
          clearExitAction();
          setToast({
            type: "error",
            message: "This booking has expired and can no longer be confirmed.",
          });
          return;
        }
        const updates = buildOwnerConfirmUpdates(booking as any);
        await bookingService.update(booking.id, updates as any);

        const wasPendingOrSubmitted =
          booking.status === BookingStatus.PAYMENT_SUBMITTED ||
          booking.status === BookingStatus.PENDING_PAYMENT ||
          (booking.status as any) === "PENDING";

        if (
          wasPendingOrSubmitted &&
          (updates.status === BookingStatus.CONFIRMED ||
            updates.status === BookingStatus.DEPOSIT_PAID)
        ) {
          await bookingService.notifyPlayerOfOwnerDecision(booking, "APPROVED");
        }
      }

      const playerLabel = booking.userName || (booking as any).playerName || "the player";
      setToast({
        type: "success",
        message: `Approved for ${playerLabel}. Confirmation sent.`,
      });
    } catch (err) {
      clearExitAction();
      console.error("Operations Desk approve failed:", err);
      setToast({
        type: "error",
        message: "Could not approve booking. Please check your connection and try again.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleApproveClick = (booking: Booking) => {
    const conflict = conflictAnalysis.get(booking.id);
    if (conflict?.hasConfirmedConflict && conflictApproveId !== booking.id) {
      setConflictApproveId(booking.id);
      setRejectingId(null);
      return;
    }
    executeApprove(booking);
  };

  const executeReject = async (booking: Booking) => {
    setProcessingId(booking.id);
    setExitActionById((prev) => ({ ...prev, [booking.id]: "rejected" }));
    const trimmedNote = rejectNote.trim().slice(0, 180);
    const finalReason = trimmedNote || "Declined by Pitch Manager";

    try {
      const isUnpaidHold = booking.status === BookingStatus.TENTATIVE;
      if (isUnpaidHold) {
        await bookingService.declineUnpaidReservation(booking, finalReason);
      } else {
        const nowIso = new Date().toISOString();
        await bookingService.update(booking.id, {
          status: BookingStatus.REJECTED,
          rejectionReason: finalReason,
          reviewedAt: nowIso,
          updatedAt: nowIso,
        } as any);
        await bookingService.notifyPlayerOfOwnerDecision(booking, "DECLINED", trimmedNote);
      }

      setRejectingId(null);
      setRejectNote("");
      const playerLabel = booking.userName || (booking as any).playerName || "the player";
      setToast({
        type: "success",
        message: `Rejected request for ${playerLabel}. Slot reopened & player notified.`,
      });
    } catch (err) {
      setExitActionById((prev) => {
        if (!(booking.id in prev)) return prev;
        const next = { ...prev };
        delete next[booking.id];
        return next;
      });
      console.error("Operations Desk reject failed:", err);
      setToast({
        type: "error",
        message: "Could not reject booking. Please try again.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleChatPlayer = async (booking: Booking) => {
    if (!user) return;
    const targetPlayerId = (booking.playerId || booking.userId || "").trim();
    if (!targetPlayerId) {
      setToast({
        type: "error",
        message: "This booking is not linked to a player account.",
      });
      return;
    }
    setOpeningChatId(booking.id);
    try {
      const turfName = booking.pitchName || booking.turfName || "";
      const pitchId = booking.pitchId || booking.turfId || "";
      const playerName = booking.userName || (booking as any).playerName || "";
      const ownerName = user.displayName || userProfile?.name || "";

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
      console.error("Operations Desk chat open failed:", err);
      setToast({
        type: "error",
        message: "Could not open chat right now. Please try again.",
      });
    } finally {
      setOpeningChatId(null);
    }
  };

  const handleCopyRef = (bookingId: string, refCode: string) => {
    try {
      navigator.clipboard.writeText(refCode);
      setCopiedRefId(bookingId);
      setTimeout(() => setCopiedRefId((prev) => (prev === bookingId ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  // Walk-in & Maintenance slot actions
  const openBlockSheet = (time: string, hour: number) => {
    setBlockTarget({ time, hour });
    setBlockStep("choose");
    setWalkInName("");
    setWalkInPhone("");
    setMaintenanceNote("");
    setBlockFormError("");
  };

  const closeBlockSheet = () => {
    if (savingSlotAction) return;
    setBlockTarget(null);
    setBlockStep("choose");
    setBlockFormError("");
  };

  const handleSaveWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePitch || !blockTarget) return;
    const trimmedName = walkInName.trim().slice(0, 120);
    const trimmedPhone = walkInPhone.trim().slice(0, 120);
    if (!trimmedName) {
      setBlockFormError("Enter the customer or team name.");
      return;
    }
    setBlockFormError("");
    setSavingSlotAction(true);
    try {
      await bookingService.toggleSlotBlock(
        activePitch.id,
        selectedDate,
        blockTarget.time,
        true,
        "walk_in",
        {
          blockReason: "WALK_IN",
          blockNote: trimmedName,
          blockPhone: trimmedPhone,
        }
      );
      setBlockTarget(null);
      setToast({
        type: "success",
        message: `Walk-in slot reserved for ${trimmedName}.`,
      });
    } catch (err) {
      console.error("Walk-in slot save failed:", err);
      setToast({
        type: "error",
        message: "Could not save walk-in booking. Please try again.",
      });
    } finally {
      setSavingSlotAction(false);
    }
  };

  const handleSaveMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePitch || !blockTarget) return;
    const trimmedNote = maintenanceNote.trim().slice(0, 120);
    setSavingSlotAction(true);
    try {
      await bookingService.toggleSlotBlock(
        activePitch.id,
        selectedDate,
        blockTarget.time,
        true,
        "maintenance",
        {
          blockReason: "MAINTENANCE",
          blockNote: trimmedNote,
          blockPhone: "",
        }
      );
      setBlockTarget(null);
      setToast({
        type: "success",
        message: "Slot blocked for maintenance.",
      });
    } catch (err) {
      console.error("Maintenance slot block failed:", err);
      setToast({
        type: "error",
        message: "Could not close this slot. Please try again.",
      });
    } finally {
      setSavingSlotAction(false);
    }
  };

  const handleConfirmReopenSlot = async () => {
    if (!activePitch || !unblockTarget) return;
    setSavingSlotAction(true);
    try {
      await bookingService.toggleSlotBlock(
        activePitch.id,
        selectedDate,
        unblockTarget.time,
        false
      );
      setUnblockTarget(null);
      setToast({
        type: "success",
        message: "Slot reopened for online bookings.",
      });
    } catch (err) {
      console.error("Reopen slot failed:", err);
      setUnblockTarget(null);
      setToast({
        type: "error",
        message: "Could not reopen slot. Please try again.",
      });
    } finally {
      setSavingSlotAction(false);
    }
  };

  const handleRetry = () => {
    setLocalError(false);
    setLoadingPitches(true);
    setRetryKey((k) => k + 1);
    onRetryBookings?.();
  };

  const loadError = localError || bookingsError;
  const isLoading = authLoading || loadingPitches || loadingBookings;

  // ── LOADING SKELETON ──
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
        <div className="lg:col-span-5 space-y-3">
          <div className="h-10 rounded-xl bg-surface-card border border-border-subtle" />
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-surface-card border border-border-subtle p-4 space-y-3"
            >
              <div className="h-4 w-36 bg-surface-raised rounded" />
              <div className="h-5 w-52 bg-surface-raised rounded" />
              <div className="h-10 w-full bg-surface-raised rounded-xl mt-4" />
            </div>
          ))}
        </div>
        <div className="lg:col-span-7 space-y-3">
          <div className="h-14 rounded-2xl bg-surface-card border border-border-subtle" />
          <div className="rounded-2xl bg-surface-card border border-border-subtle divide-y divide-border-subtle overflow-hidden">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-14 px-4 flex items-center justify-between">
                <div className="h-4 w-28 bg-surface-raised rounded" />
                <div className="h-7 w-24 bg-surface-raised rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── ERROR STATE ──
  if (loadError) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-surface-card border border-border-subtle p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
          <AlertCircle size={24} />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-text-primary">
            Could not load Operations Desk
          </h2>
          <p className="text-sm text-text-secondary">
            Check your internet connection and tap Try again.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw size={16} />
          <span>Try again</span>
        </button>
      </div>
    );
  }

  // ── ZERO PITCHES STATE ──
  if (pitches.length === 0) {
    const setupChecklist = [
      "Pitch name & contact phone number",
      "Location pinned on the Kampala map",
      "Hourly rate in UGX & deposit percentage (10% to 100%)",
      "Match formats and opening / closing hours",
      "Cover photo & Mobile Money details",
    ];
    return (
      <div data-tour="owner-today-board" className="max-w-2xl mx-auto space-y-4">
        <OwnerSetupChecklist pitches={pitches} bookings={bookings} loading={loadingPitches} />
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-surface-raised border border-border-subtle text-text-primary flex items-center justify-center shrink-0">
              <Building2 size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold text-text-primary tracking-tight">
                Add your first pitch to activate the Desk
              </h2>
              <p className="text-sm text-text-secondary">
                Once your pitch is live, pending requests and live availability will appear here side by side.
              </p>
            </div>
          </div>
          <ul className="space-y-2 rounded-xl bg-surface-raised border border-border-subtle p-4 text-sm text-text-primary">
            {setupChecklist.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => navigate("/owner/add-pitch")}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus size={17} strokeWidth={2.5} />
            <span>Add Your Pitch</span>
          </button>
        </div>
      </div>
    );
  }

  const isYesterday = selectedDate === yesterdayStr;
  const isToday = selectedDate === todayStr;
  const isTomorrow = selectedDate === tomorrowStr;
  const isCustomDate = !isYesterday && !isToday && !isTomorrow;

  return (
    <div data-tour="owner-today-board" className="space-y-4 w-full">
      {/* Compact Setup Checklist (auto-hides once complete) */}
      <OwnerSetupChecklist pitches={pitches} bookings={bookings} loading={loadingPitches} />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 sm:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 px-4 py-3 rounded-xl border shadow-xl flex items-center gap-2.5 text-sm font-semibold ${
            toast.type === "success"
              ? "bg-emerald-950/95 text-emerald-100 border-emerald-500/40"
              : toast.type === "error"
              ? "bg-red-950/95 text-red-100 border-red-500/40"
              : "bg-surface-card text-text-primary border-border-prominent"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle size={17} className="text-red-400 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Top Operations Strip: Quick Utility Actions + Mobile/Tablet Pane Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Mobile & Tablet Segmented Switcher (< lg) */}
        <div
          role="tablist"
          aria-label="Operations Desk View"
          className="lg:hidden grid grid-cols-2 p-1 rounded-xl tab-track-premium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === "QUEUE"}
            onClick={() => setMobilePane("QUEUE")}
            className={`relative min-h-[42px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mobilePane === "QUEUE"
                ? "text-[#0A1006] font-extrabold"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {mobilePane === "QUEUE" && (
              <motion.span
                layoutId="owner-mobile-pane-pill"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
              />
            )}
            <span className="relative z-10">Needs Action</span>
            <span
              className={`relative z-10 px-1.5 py-0.5 rounded-md text-[11px] font-extrabold tabular-nums ${
                mobilePane === "QUEUE"
                  ? "bg-black/15 text-[#0A1006]"
                  : allPendingItems.length > 0
                  ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                  : "bg-surface-raised text-text-tertiary"
              }`}
            >
              {allPendingItems.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePane === "AVAILABILITY"}
            onClick={() => setMobilePane("AVAILABILITY")}
            className={`relative min-h-[42px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mobilePane === "AVAILABILITY"
                ? "text-[#0A1006] font-extrabold"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {mobilePane === "AVAILABILITY" && (
              <motion.span
                layoutId="owner-mobile-pane-pill"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
              />
            )}
            <Calendar size={14} className="relative z-10" />
            <span className="relative z-10">Availability</span>
          </button>
        </div>

        {/* Desktop Summary Context (lg+) */}
        <div className="hidden lg:flex items-center gap-4 text-xs text-text-secondary">
          <div className="flex items-center gap-2">
            <span className="font-bold text-text-primary tabular-nums">
              {allPendingItems.length}
            </span>
            <span>pending across all dates</span>
          </div>
          <span className="text-border-prominent">·</span>
          <div className="flex items-center gap-2">
            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {slotSummary.open}
            </span>
            <span>open slots on {formatShortDate(selectedDate, todayStr, tomorrowStr)}</span>
          </div>
          <span className="text-border-prominent">·</span>
          <div className="flex items-center gap-2">
            <span className="font-bold text-text-primary tabular-nums">
              {slotSummary.booked}
            </span>
            <span>confirmed</span>
          </div>
        </div>

        {/* Desk Quick Utility Controls */}
        <div className="flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={() => setIsGateCheckInOpen(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-surface-card hover:bg-surface-raised border border-border-subtle text-text-primary text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <QrCode size={15} className="text-primary-lime" />
            <span>Gate Check-In</span>
          </button>

          {onToggleSound && (
            <button
              type="button"
              data-tour="owner-sound-toggle"
              onClick={onToggleSound}
              title={soundEnabled ? "Mute new booking alerts" : "Enable new booking alerts"}
              aria-label={soundEnabled ? "Mute booking alert sound" : "Enable booking alert sound"}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                soundEnabled
                  ? "bg-surface-card border-border-subtle text-text-primary hover:bg-surface-raised"
                  : "bg-surface-raised border-border-subtle text-text-tertiary hover:text-text-secondary"
              }`}
            >
              {soundEnabled ? (
                <Volume2 size={15} className="text-emerald-500" />
              ) : (
                <VolumeX size={15} />
              )}
              <span className="hidden sm:inline">{soundEnabled ? "Alerts On" : "Muted"}</span>
            </button>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* MAIN SPLIT ACTION DESK (5 cols Pending Queue + 7 cols Availability) */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ─────────────────────────────────────────────────────────────── */}
        {/* LEFT PANE: PRIORITIZED PENDING BOOKINGS QUEUE                   */}
        {/* ─────────────────────────────────────────────────────────────── */}
        <section
          aria-label="Pending booking approvals"
          className={`lg:col-span-5 space-y-3 ${
            mobilePane === "QUEUE" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="rounded-2xl bg-surface-card border border-border-subtle card-elevated overflow-hidden">
            {/* Queue Header + Filter Strip */}
            <div className="p-4 border-b border-border-subtle space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                    Pending Approvals
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-extrabold tabular-nums ${
                      allPendingItems.length > 0
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : "bg-surface-raised text-text-tertiary"
                    }`}
                  >
                    {allPendingItems.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/owner?tab=Bookings")}
                  className="text-xs font-semibold text-text-secondary hover:text-primary-lime transition-colors cursor-pointer"
                >
                  Full Log →
                </button>
              </div>

              {/* Filter Tabs */}
              <div className="inline-flex items-center gap-1 p-1 rounded-xl tab-track-premium overflow-x-auto no-scrollbar max-w-full">
                {(
                  [
                    { id: "ALL", label: "All", count: allPendingItems.length },
                    { id: "PROOF", label: "Proof Sent", count: proofSentCount },
                    { id: "HOLD", label: "Unpaid Hold", count: unpaidHoldCount },
                  ] as const
                ).map((f) => {
                  const isSelected = queueFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setQueueFilter(f.id)}
                      className={`relative min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors shrink-0 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? "text-text-primary font-extrabold"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="owner-queue-filter-pill"
                          transition={TAB_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-lg bg-surface-card tab-active-shadow pointer-events-none"
                        />
                      )}
                      <span className="relative z-10">{f.label}</span>
                      <span className="relative z-10 tabular-nums opacity-75">{f.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Queue Body */}
            <div className="relative overflow-x-hidden divide-y divide-border-subtle lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto">
              <AnimatePresence mode="popLayout" initial={false} custom={exitActionById}>
                {filteredPendingItems.length === 0 ? (
                  <motion.div
                    key="queue-empty"
                    layout="position"
                    initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -6 }}
                    transition={{ duration: prefersReducedMotion ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="p-8 text-center space-y-3"
                  >
                    <div className="w-11 h-11 mx-auto rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                      <Inbox size={22} />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-extrabold text-text-primary">
                        {allPendingItems.length === 0
                          ? "All caught up"
                          : "No requests in this filter"}
                      </p>
                      <p className="text-xs text-text-secondary max-w-xs mx-auto leading-relaxed">
                        {allPendingItems.length === 0
                          ? "New player bookings and Mobile Money proofs will appear here automatically."
                          : "Switch to All to see other waiting requests."}
                      </p>
                    </div>
                    {allPendingItems.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setMobilePane("AVAILABILITY")}
                        className="lg:hidden min-h-[40px] px-4 py-2 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary cursor-pointer"
                      >
                        Open Live Availability
                      </button>
                    )}
                  </motion.div>
                ) : (
                  filteredPendingItems.map(({ booking, variant }) => {
                    const isSelected = selectedBookingId === booking.id;
                    const isProcessing = processingId === booking.id;
                    const isRejecting = rejectingId === booking.id;
                    const isConflictConfirming = conflictApproveId === booking.id;
                    const pendingExitAction = exitActionById[booking.id];
                    const conflict = conflictAnalysis.get(booking.id);
                    const playerName =
                      booking.userName || (booking as any).playerName || "Player";
                    const playerPhone =
                      (booking as any).userPhone || (booking as any).playerPhone || "";
                    const pitchLabel =
                      pitchNameById.get(booking.pitchId || booking.turfId || "") ||
                      booking.pitchName ||
                      booking.turfName ||
                      "Pitch";
                    const dateBadge = formatShortDate(
                      booking.date,
                      todayStr,
                      tomorrowStr
                    );
                    const timeSpan = formatBookingTimeSpan(booking);
                    const moneyText = formatMoneySummary(booking, "WAITING", variant);
                    const holdLeft =
                      variant === "Not paid yet"
                        ? formatHoldRemaining(booking.holdExpiresAt)
                        : null;
                    const txRef = (booking as any).transactionRef as string | undefined;

                    return (
                      <motion.article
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
                                x: 40,
                                scale: 0.96,
                                transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                              };
                            }
                            if (action === "rejected") {
                              return {
                                opacity: 0,
                                x: -40,
                                scale: 0.96,
                                transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                              };
                            }
                            return {
                              opacity: 0,
                              scale: 0.97,
                              y: -6,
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
                        onClick={() => focusBookingOnSchedule(booking, false)}
                        className={`p-4 transition-colors cursor-pointer relative ${
                          pendingExitAction === "approved"
                            ? "bg-emerald-500/[0.08] ring-1 ring-inset ring-emerald-500/40"
                            : pendingExitAction === "rejected"
                            ? "bg-red-500/[0.08] ring-1 ring-inset ring-red-500/35"
                            : isSelected
                            ? "bg-primary-lime/[0.06] ring-1 ring-inset ring-primary-lime/40"
                            : "hover:bg-surface-raised/60"
                        }`}
                      >
                      {/* Top Row: Urgency Status + Date/Time */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold uppercase tracking-wide ${
                              variant === "Payment sent"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : "bg-surface-raised text-text-secondary border border-border-subtle"
                            }`}
                          >
                            {variant === "Payment sent" ? (
                              <Clock size={11} />
                            ) : (
                              <Hourglass size={11} />
                            )}
                            {variant}
                          </span>
                          {holdLeft && (
                            <span className="text-[11px] font-semibold text-text-tertiary tabular-nums">
                              {holdLeft}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-text-primary tabular-nums shrink-0">
                          {dateBadge} · {timeSpan}
                        </span>
                      </div>

                      {/* Player & Pitch Info */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <h3 className="text-sm font-extrabold text-text-primary truncate">
                            {playerName}
                          </h3>
                          <p className="text-xs text-text-secondary truncate">
                            {pitchLabel}
                            {playerPhone ? ` · ${playerPhone}` : ""}
                          </p>
                          <p className="text-xs font-bold text-text-primary tabular-nums pt-0.5">
                            {moneyText}
                          </p>
                        </div>

                        {/* Payment Receipt Thumbnail (Instant Zoom) */}
                        {booking.paymentProofUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewReceipt({
                                url: booking.paymentProofUrl!,
                                playerName,
                                amountText: moneyText,
                                refCode: txRef,
                              });
                            }}
                            aria-label="Inspect payment receipt"
                            className="group relative w-14 h-14 rounded-xl overflow-hidden border border-border-prominent shrink-0 bg-surface-raised cursor-pointer"
                          >
                            <img
                              src={booking.paymentProofUrl}
                              alt={`Payment proof from ${playerName}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <Eye size={16} />
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Transaction Reference (if present) */}
                      {txRef && (
                        <div className="mt-2 flex items-center gap-2 text-[11px] text-text-secondary">
                          <span className="uppercase tracking-wider font-semibold text-text-tertiary">
                            Ref
                          </span>
                          <code className="font-mono text-xs font-bold text-text-primary bg-surface-raised px-2 py-0.5 rounded border border-border-subtle">
                            {txRef}
                          </code>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyRef(booking.id, txRef);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-secondary hover:text-primary-lime cursor-pointer"
                          >
                            {copiedRefId === booking.id ? (
                              <>
                                <Check size={12} className="text-emerald-500" />
                                <span className="text-emerald-500">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* Live Slot Conflict / Status Strip */}
                      {conflict?.hasConfirmedConflict ? (
                        <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/25 flex items-center justify-between gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                          <span className="flex items-center gap-1.5">
                            <ShieldAlert size={14} className="shrink-0" />
                            Overlaps an already confirmed booking
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusBookingOnSchedule(booking, true);
                            }}
                            className="lg:hidden underline text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            Schedule
                          </button>
                        </div>
                      ) : conflict?.hasCompetingPending ? (
                        <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle size={14} className="shrink-0" />
                            Multiple requests for this same hour
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusBookingOnSchedule(booking, true);
                            }}
                            className="lg:hidden underline text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            Schedule
                          </button>
                        </div>
                      ) : (
                        <div className="mt-2 flex items-center justify-between text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 size={12} />
                            Slot clear on schedule
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusBookingOnSchedule(booking, true);
                            }}
                            className="lg:hidden text-text-secondary hover:text-text-primary underline font-bold cursor-pointer"
                          >
                            Check schedule
                          </button>
                        </div>
                      )}

                      {/* Conflict Safety Inline Bar (only if approving over an existing confirmed booking) */}
                      <AnimatePresence initial={false}>
                        {isConflictConfirming && (
                          <motion.div
                            key="conflict-confirm"
                            initial={{ opacity: 0, height: 0, marginTop: 0 }}
                            animate={{ opacity: 1, height: "auto", marginTop: 12 }}
                            exit={{ opacity: 0, height: 0, marginTop: 0 }}
                            transition={{ duration: prefersReducedMotion ? 0.08 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="overflow-hidden"
                          >
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-2.5">
                              <p className="text-xs font-bold text-red-600 dark:text-red-400">
                                This hour already has a confirmed match. Approve anyway?
                              </p>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => executeApprove(booking)}
                                  className="flex-1 min-h-[40px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  Approve Anyway
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConflictApproveId(null)}
                                  className="min-h-[40px] px-3 rounded-lg bg-surface-card border border-border-subtle text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Compact Inline Reject Bar (Minimal Prompt: optional 1-line note + 1 tap confirm) */}
                      <AnimatePresence mode="wait" initial={false}>
                        {isRejecting ? (
                          <motion.div
                            key="reject-inline"
                            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                            transition={{ duration: prefersReducedMotion ? 0.08 : 0.16, ease: [0.22, 1, 0.36, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-3 p-3 rounded-xl bg-surface-raised border border-red-500/30 space-y-2.5"
                          >
                            <input
                              type="text"
                              maxLength={180}
                              value={rejectNote}
                              onChange={(e) => setRejectNote(e.target.value)}
                              placeholder="Optional note to player (e.g. Slot taken, try 7 PM)"
                              autoFocus
                              className="w-full min-h-[40px] px-3 rounded-lg bg-surface-card border border-border-subtle focus:border-red-500 text-xs text-text-primary outline-none placeholder:text-text-tertiary"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => executeReject(booking)}
                                className="flex-1 min-h-[42px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                {isProcessing ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <X size={14} strokeWidth={2.5} />
                                )}
                                <span>Confirm Reject</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => {
                                  setRejectingId(null);
                                  setRejectNote("");
                                }}
                                className="min-h-[42px] px-3.5 rounded-lg bg-surface-card border border-border-subtle text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </motion.div>
                        ) : (
                          /* Primary Quick Action Row */
                          <motion.div
                            key="action-row"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: prefersReducedMotion ? 0.06 : 0.14 }}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-3 flex items-center gap-2"
                          >
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => handleApproveClick(booking)}
                              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 btn-premium-cta active:scale-[0.98] cursor-pointer disabled:opacity-50"
                            >
                              {isProcessing ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <Check size={15} strokeWidth={2.8} />
                              )}
                              <span>Approve</span>
                            </button>

                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => {
                                setRejectingId(booking.id);
                                setRejectNote("");
                                setConflictApproveId(null);
                              }}
                              className="min-h-[44px] px-3.5 rounded-xl bg-surface-raised hover:bg-red-500/10 border border-border-subtle hover:border-red-500/35 text-text-primary hover:text-red-600 dark:hover:text-red-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                            >
                              <X size={15} strokeWidth={2.5} />
                              <span>Reject</span>
                            </button>

                            <button
                              type="button"
                              disabled={openingChatId === booking.id}
                              onClick={() => handleChatPlayer(booking)}
                              title="Message player"
                              aria-label={`Message ${playerName}`}
                              className="min-h-[44px] min-w-[44px] rounded-xl bg-surface-raised hover:bg-surface-card border border-border-subtle hover:border-border-prominent text-text-secondary hover:text-text-primary inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              {openingChatId === booking.id ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <MessageSquare size={15} />
                              )}
                            </button>

                            {playerPhone && (
                              <a
                                href={`tel:${playerPhone}`}
                                title={`Call ${playerName}`}
                                aria-label={`Call ${playerName}`}
                                className="min-h-[44px] min-w-[44px] rounded-xl bg-surface-raised hover:bg-surface-card border border-border-subtle hover:border-border-prominent text-text-secondary hover:text-emerald-500 inline-flex items-center justify-center transition-colors"
                              >
                                <Phone size={15} />
                              </a>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                    );
                  })
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────── */}
        {/* RIGHT PANE: SYNCHRONIZED LIVE AVAILABILITY BOARD                */}
        {/* ─────────────────────────────────────────────────────────────── */}
        <section
          aria-label="Live pitch availability schedule"
          className={`lg:col-span-7 ${
            mobilePane === "AVAILABILITY" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="rounded-2xl bg-surface-card border border-border-subtle card-elevated overflow-hidden">
            {/* Board Header: Pitch Switcher + Date Bar */}
            <div className="p-4 border-b border-border-subtle space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                      Live Availability
                    </h2>
                    {selectedPendingBooking &&
                      (selectedPendingBooking.pitchId || selectedPendingBooking.turfId) ===
                        activePitch?.id &&
                      selectedPendingBooking.date === selectedDate && (
                        <span className="text-[11px] font-semibold text-primary-lime">
                          · Synced to selected request
                        </span>
                      )}
                  </div>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {activePitch?.name} · {formatReadableDate(selectedDate)}
                  </p>
                </div>

                {/* Multi-Pitch Selector */}
                {pitches.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {pitches.map((p) => {
                      const isActive = p.id === activePitch?.id;
                      const pPending = pendingCountByPitch.get(p.id) || 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPitchId(p.id)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            isActive
                              ? "bg-text-primary text-app-base"
                              : "bg-surface-raised text-text-secondary hover:text-text-primary border border-border-subtle"
                          }`}
                        >
                          <span className="truncate max-w-[140px]">{p.name}</span>
                          {pPending > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums ${
                                isActive
                                  ? "bg-primary-lime text-[#0A1006]"
                                  : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {pPending}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Date Switcher + Slot Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { label: "Yesterday", val: yesterdayStr, active: isYesterday },
                    { label: "Today", val: todayStr, active: isToday },
                    { label: "Tomorrow", val: tomorrowStr, active: isTomorrow },
                  ].map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      onClick={() => setSelectedDate(d.val)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        d.active
                          ? "bg-primary-lime text-[#0A1006] font-extrabold"
                          : "bg-surface-raised text-text-secondary hover:text-text-primary border border-border-subtle"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}

                  <label className="relative inline-flex items-center">
                    <span className="sr-only">Pick another date</span>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDate(e.target.value);
                      }}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold border outline-none cursor-pointer tabular-nums ${
                        isCustomDate
                          ? "bg-primary-lime/15 border-primary-lime text-text-primary"
                          : "bg-surface-raised border-border-subtle text-text-secondary hover:text-text-primary"
                      }`}
                    />
                  </label>
                </div>

                {/* Slot Filter Chips */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: "ALL", label: "All", count: slotRows.length },
                      { id: "OPEN", label: "Open", count: slotSummary.open },
                      { id: "WAITING", label: "Waiting", count: slotSummary.waiting },
                      { id: "BOOKED", label: "Booked", count: slotSummary.booked },
                      { id: "BLOCKED", label: "Blocked", count: slotSummary.blocked },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSlotFilter(f.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                        slotFilter === f.id
                          ? "bg-text-primary text-app-base"
                          : "text-text-secondary hover:text-text-primary hover:bg-surface-raised"
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="tabular-nums opacity-70">{f.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Hourly Availability Rows */}
            <div className="divide-y divide-border-subtle lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto">
              {loadingSlots && slotRows.length === 0 ? (
                <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-text-secondary">
                  <Loader2 size={20} className="animate-spin text-primary-lime" />
                  <span>Loading live slots...</span>
                </div>
              ) : filteredSlotRows.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-bold text-text-primary">
                    No slots match this filter
                  </p>
                  <button
                    type="button"
                    onClick={() => setSlotFilter("ALL")}
                    className="text-xs font-bold text-primary-lime hover:underline cursor-pointer"
                  >
                    Show all hours
                  </button>
                </div>
              ) : (
                filteredSlotRows.map((row) => {
                  const isHighlighted = highlightedHours.has(row.hour);

                  if (row.kind === "FREE") {
                    return (
                      <div
                        key={row.hour}
                        id={`desk-slot-${row.hour}`}
                        className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          isHighlighted
                            ? "bg-primary-lime/12 ring-2 ring-inset ring-primary-lime"
                            : "hover:bg-surface-raised/50"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-1 h-7 rounded-full bg-emerald-500/70 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-text-primary tabular-nums">
                              {formatHourRange24(row.hour)}
                            </p>
                            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                              Open for online booking
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openBlockSheet(row.time, row.hour)}
                          className="min-h-[38px] px-3 rounded-lg bg-surface-raised hover:bg-surface-card border border-border-subtle hover:border-border-prominent text-xs font-bold text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                        >
                          <Lock size={13} />
                          <span>Walk-In / Close</span>
                        </button>
                      </div>
                    );
                  }

                  if (row.kind === "BLOCKED") {
                    const note = slotNotes[row.time];
                    const info = formatBlockedReason(row.slot, note);
                    return (
                      <div
                        key={row.hour}
                        id={`desk-slot-${row.hour}`}
                        className={`px-4 py-3 flex items-center justify-between gap-3 bg-surface-raised/40 ${
                          isHighlighted ? "ring-2 ring-inset ring-primary-lime" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-1 h-8 rounded-full bg-slate-400 dark:bg-zinc-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-xs sm:text-sm font-extrabold text-text-primary tabular-nums">
                                {formatHourRange24(row.hour)}
                              </p>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-surface-raised border border-border-subtle text-text-secondary">
                                {info.isWalkIn ? "Walk-in" : "Closed"}
                              </span>
                            </div>
                            <p className="text-xs text-text-secondary truncate">{info.summary}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setUnblockTarget({
                              time: row.time,
                              hour: row.hour,
                              summary: info.summary,
                            })
                          }
                          className="min-h-[38px] px-3 rounded-lg bg-surface-card hover:bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                        >
                          <Unlock size={13} />
                          <span>Reopen</span>
                        </button>
                      </div>
                    );
                  }

                  if (row.kind === "WAITING") {
                    const b = row.booking;
                    const pName = b.userName || (b as any).playerName || "Player";
                    const isProcessing = processingId === b.id;
                    const money = formatMoneySummary(b, "WAITING", row.variant);
                    return (
                      <div
                        key={row.hour}
                        id={`desk-slot-${row.hour}`}
                        onClick={() => setSelectedBookingId(b.id)}
                        className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isHighlighted || selectedBookingId === b.id
                            ? "bg-amber-500/12 ring-2 ring-inset ring-amber-500/60"
                            : "bg-amber-500/[0.05] hover:bg-amber-500/[0.09]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-1 h-9 rounded-full bg-amber-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs sm:text-sm font-extrabold text-text-primary tabular-nums">
                                {formatHourRange24(row.hour)}
                              </p>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                {row.variant}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-text-primary truncate">
                              {pName} ·{" "}
                              <span className="font-normal text-text-secondary tabular-nums">
                                {money}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1.5 shrink-0"
                        >
                          {b.paymentProofUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewReceipt({
                                  url: b.paymentProofUrl!,
                                  playerName: pName,
                                  amountText: money,
                                  refCode: (b as any).transactionRef,
                                })
                              }
                              title="View receipt"
                              className="min-h-[38px] min-w-[38px] rounded-lg bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary inline-flex items-center justify-center cursor-pointer"
                            >
                              <ImageIcon size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => handleApproveClick(b)}
                            className="min-h-[38px] px-3 rounded-lg bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {isProcessing ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Check size={13} strokeWidth={2.8} />
                            )}
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => {
                              setSelectedBookingId(b.id);
                              setRejectingId(b.id);
                              setRejectNote("");
                              setMobilePane("QUEUE");
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg bg-surface-card hover:bg-red-500/10 border border-border-subtle hover:border-red-500/35 text-xs font-bold text-text-secondary hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  }

                  if (row.kind === "BOOKED") {
                    const b = row.booking;
                    const pName = b.userName || (b as any).playerName || "Player";
                    const pPhone = (b as any).userPhone || (b as any).playerPhone || "";
                    const isCheckedIn =
                      String(b.status).toUpperCase() === BookingStatus.CHECKED_IN;
                    const money = formatMoneySummary(b, "BOOKED");

                    return (
                      <div
                        key={row.hour}
                        id={`desk-slot-${row.hour}`}
                        className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          isHighlighted
                            ? "bg-red-500/10 ring-2 ring-inset ring-red-500/60"
                            : "bg-emerald-500/[0.03]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-1 h-9 rounded-full bg-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs sm:text-sm font-extrabold text-text-primary tabular-nums">
                                {formatHourRange24(row.hour)}
                              </p>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                {isCheckedIn ? "Checked In" : "Confirmed"}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-text-primary truncate">
                              {pName} ·{" "}
                              <span className="font-normal text-text-secondary tabular-nums">
                                {money}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isCheckedIn && (
                            <button
                              type="button"
                              onClick={() => setIsGateCheckInOpen(true)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-surface-raised hover:bg-surface-card border border-border-subtle text-xs font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <QrCode size={13} className="text-primary-lime" />
                              <span>Check In</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleChatPlayer(b)}
                            title={`Message ${pName}`}
                            className="min-h-[36px] min-w-[36px] rounded-lg bg-surface-raised hover:bg-surface-card border border-border-subtle text-text-secondary hover:text-text-primary inline-flex items-center justify-center cursor-pointer"
                          >
                            <MessageSquare size={14} />
                          </button>
                          {pPhone && (
                            <a
                              href={`tel:${pPhone}`}
                              title={`Call ${pName}`}
                              className="min-h-[36px] min-w-[36px] rounded-lg bg-surface-raised hover:bg-surface-card border border-border-subtle text-text-secondary hover:text-emerald-500 inline-flex items-center justify-center"
                            >
                              <Phone size={14} />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  }

                  if (row.kind === "PROBLEM") {
                    const b = row.booking;
                    return (
                      <div
                        key={row.hour}
                        id={`desk-slot-${row.hour}`}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-red-500/[0.06]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-1 h-8 rounded-full bg-red-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-text-primary tabular-nums">
                              {formatHourRange24(row.hour)}
                            </p>
                            <p className="text-xs font-semibold text-red-600 dark:text-red-400 truncate">
                              Disputed booking · {b.userName || "Player"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleChatPlayer(b)}
                          className="min-h-[36px] px-3 rounded-lg bg-surface-card border border-red-500/30 text-xs font-bold text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          Message
                        </button>
                      </div>
                    );
                  }

                  // HELD or BOOKED_UNAVAILABLE mirror fallback
                  return (
                    <div
                      key={row.hour}
                      id={`desk-slot-${row.hour}`}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-surface-raised/30"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-1 h-7 rounded-full bg-amber-500/60 shrink-0" />
                        <div>
                          <p className="text-xs sm:text-sm font-extrabold text-text-primary tabular-nums">
                            {formatHourRange24(row.hour)}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {row.kind === "HELD"
                              ? "Checkout in progress (temporary hold)"
                              : "Slot reserved"}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* MODALS & SHEETS (Receipt Zoom, Walk-In/Block, Reopen, Gate QR)      */}
      {/* ═══════════════════════════════════════════════════════════════════ */}

      {/* Payment Receipt Lightbox */}
      {previewReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment receipt preview"
          onClick={() => setPreviewReceipt(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full rounded-2xl bg-surface-card border border-border-subtle overflow-hidden shadow-2xl"
          >
            <div className="p-4 border-b border-border-subtle flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-text-primary truncate">
                  {previewReceipt.playerName}
                </p>
                <p className="text-xs text-text-secondary tabular-nums">
                  {previewReceipt.amountText}
                  {previewReceipt.refCode ? ` · Ref: ${previewReceipt.refCode}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                aria-label="Close receipt preview"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-surface-raised text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[72vh] overflow-auto">
              <img
                src={previewReceipt.url}
                alt="Mobile Money receipt proof"
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[72vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Walk-In / Maintenance Block Sheet */}
      {blockTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={closeBlockSheet}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-surface-card border border-border-subtle p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-extrabold text-text-primary">
                  Manage {formatHourRange24(blockTarget.hour)}
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  {activePitch?.name} · {formatShortDate(selectedDate, todayStr, tomorrowStr)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeBlockSheet}
                aria-label="Close"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-surface-raised text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            {blockStep === "choose" && (
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => setBlockStep("walkin")}
                  className="w-full p-4 rounded-xl bg-surface-raised hover:bg-surface-card border border-border-subtle hover:border-primary-lime text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary-lime/15 text-primary-lime flex items-center justify-center shrink-0">
                    <UserPlus size={19} />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-text-primary">
                      Record Walk-In / Phone Booking
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Reserve this hour for an offline team so players cannot double-book it.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBlockStep("maintenance")}
                  className="w-full p-4 rounded-xl bg-surface-raised hover:bg-surface-card border border-border-subtle hover:border-border-prominent text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                    <Wrench size={19} />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-text-primary">
                      Close for Maintenance / Event
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Hide this hour from players until you reopen it.
                    </p>
                  </div>
                </button>
              </div>
            )}

            {blockStep === "walkin" && (
              <form onSubmit={handleSaveWalkIn} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Customer / Team Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="e.g. Ntinda Warriors FC"
                    autoFocus
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface-raised border border-border-subtle focus:border-primary-lime text-sm text-text-primary outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    placeholder="0772 123 456"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface-raised border border-border-subtle focus:border-primary-lime text-sm text-text-primary outline-none"
                  />
                </div>
                {blockFormError && (
                  <p className="text-xs font-semibold text-red-500">{blockFormError}</p>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingSlotAction}
                    className="flex-1 min-h-[46px] rounded-xl bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {savingSlotAction && <Loader2 size={15} className="animate-spin" />}
                    <span>Save Walk-In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlockStep("choose")}
                    className="min-h-[46px] px-4 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-secondary cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </form>
            )}

            {blockStep === "maintenance" && (
              <form onSubmit={handleSaveMaintenance} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={maintenanceNote}
                    onChange={(e) => setMaintenanceNote(e.target.value)}
                    placeholder="e.g. Floodlight service or turf brushing"
                    autoFocus
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface-raised border border-border-subtle focus:border-primary-lime text-sm text-text-primary outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingSlotAction}
                    className="flex-1 min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-600 text-black text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {savingSlotAction ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Ban size={15} />
                    )}
                    <span>Close Slot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlockStep("choose")}
                    className="min-h-[46px] px-4 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-secondary cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Reopen Blocked Slot Confirmation */}
      {unblockTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !savingSlotAction && setUnblockTarget(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full rounded-2xl bg-surface-card border border-border-subtle p-5 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-extrabold text-text-primary">
                Reopen {formatHourRange24(unblockTarget.hour)}?
              </h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                Currently marked: <span className="font-semibold text-text-primary">{unblockTarget.summary}</span>. Reopening allows players to book this slot online again.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingSlotAction}
                onClick={handleConfirmReopenSlot}
                className="flex-1 min-h-[44px] rounded-xl bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingSlotAction ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Unlock size={14} />
                )}
                <span>Reopen Slot</span>
              </button>
              <button
                type="button"
                disabled={savingSlotAction}
                onClick={() => setUnblockTarget(null)}
                className="min-h-[44px] px-4 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-secondary cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gate QR Check-In Modal */}
      <GateCheckInModal
        isOpen={isGateCheckInOpen}
        onClose={() => setIsGateCheckInOpen(false)}
        bookings={bookings}
        ownerId={ownerId}
        onCheckedIn={(b) => {
          setToast({
            type: "success",
            message: `${b.userName || "Player"} checked in at the gate.`,
          });
        }}
      />
    </div>
  );
};

export const OwnerOperationsDesk = OwnerToday;
