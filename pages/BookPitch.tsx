import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { collection, doc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { 
  ArrowLeft, ArrowRight, CheckCircle2, Clock, UploadCloud, FileImage, CreditCard, ShieldCheck, Check, Wallet, Home,
  Zap, AlertCircle, Info, Shield, FileCheck, AlertTriangle, RefreshCw, X
} from "lucide-react";
import { useUser } from "../context/UserContext";
import { useBooking } from "../context/BookingContext";
import { pitchService } from "../services/pitchService";
import { SlotAvailability, Booking } from "../types/firebase";
import { Turf, BookingStatus, PaymentMethod, BookingTier } from "../types";
import { bookingService, countOpenUnpaidHolds } from "../services/bookingService";
import { storageService } from "../services/storageService";
import { matchInvitationService } from "../services/matchInvitationService";
import { FEATURES } from "../config/features";
import { computeDeposit } from "../utils/pricing";
import { isValidTransactionRef, normalizeUgPhone } from "../utils/validation";
import { PLATFORM_FEE_UGX } from "../utils/fees";
import { Layout } from "../components/Layout";
import { Loader2 } from "lucide-react";
import { MatchWeatherWidget } from "../components/weather/MatchWeatherWidget";
import { formatBookingDate } from "../lib/dateUtils";
import { motion, AnimatePresence } from "motion/react";
import { TAB_SPRING } from "../utils/motion";
import { BookingProgressIndicator, BookingStep } from "../components/booking/BookingProgressIndicator";

const stepVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 18 : -18,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      duration: 0.28,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -18 : 18,
    opacity: 0,
    transition: {
      duration: 0.18,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  }),
};

export const BookPitch: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, userProfile } = useUser();
  const { bookings } = useBooking();
  const [realPitch, setRealPitch] = useState<any>(null);
  const [loadingPitch, setLoadingPitch] = useState(true);

  const paramDate = searchParams.get('date');
  const paramTime = searchParams.get('time');
  const proposalId = searchParams.get('proposalId');
  const paramTier = searchParams.get('tier');
  const paramDeposit = searchParams.get('deposit');

  const initialTier: BookingTier = paramTier === 'tentative'
    ? 'TENTATIVE'
    : (paramTier === 'deposit' || paramDeposit === 'true' ? 'DEPOSIT' : 'FULL');

  // States
  const todayStr = (() => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  })();

  const [selectedDate, setSelectedDate] = useState<string>(paramDate || todayStr);
  const [selectedTimes, setSelectedTimes] = useState<string[]>(paramTime ? [paramTime] : []);
  const [slotAvailabilityList, setSlotAvailabilityList] = useState<SlotAvailability[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [bookingStep, setBookingStep] = useState<1 | 2 | 3 | 4>(1); // 1: Date/Time, 2: Details, 3: Payment, 4: Success
  const [stepDirection, setStepDirection] = useState<number>(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.MTN);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofUploadProgress, setProofUploadProgress] = useState(0);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(null);
  const [holdSecondsRemaining, setHoldSecondsRemaining] = useState<number>(15 * 60);
  const [selectedTier, setSelectedTier] = useState<BookingTier>(initialTier);
  const [transactionRef, setTransactionRef] = useState<string>("");
  const profilePhone = (userProfile as any)?.phone || (user as any)?.phoneNumber || "";
  const [playerPhone, setPlayerPhone] = useState<string>("");
  const [phoneError, setPhoneError] = useState<string>("");
  const [selectedPeriod, setSelectedPeriod] = useState<"all" | "morning" | "afternoon" | "evening">("all");
  const [slotRetryNonce, setSlotRetryNonce] = useState<number>(0);
  const [selectionHint, setSelectionHint] = useState<{ message: string; suggestedTime?: string } | null>(null);

  useEffect(() => {
    if (profilePhone) {
      const normalized = normalizeUgPhone(profilePhone);
      setPlayerPhone(normalized || profilePhone);
    }
  }, [profilePhone]);

  const normalizedId = id?.replace(/^pitch-/, "") || "";

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  useEffect(() => {
    const fetchPitch = async () => {
      if (!id) return;
      setLoadingPitch(true);
      try {
        let p = await pitchService.getById(id);
        if (!p && normalizedId && normalizedId !== id) {
          p = await pitchService.getById(normalizedId);
        }
        setRealPitch(p);
      } catch (err) {
        console.error("Error fetching pitch", err);
      } finally {
        setLoadingPitch(false);
      }
    };
    fetchPitch();
  }, [id, normalizedId]);

  const turf: Turf | null = realPitch ? {
    id: realPitch.id,
    ownerId: realPitch.ownerId,
    name: realPitch.name,
    location: realPitch.location,
    pricePerHour: realPitch.pricePerHour,
    type: realPitch.pitchFormats?.[0] || "11-a-side",
    image: realPitch.images?.[0] || "",
    rating: typeof (realPitch as any).rating === 'number' ? (realPitch as any).rating : 0,
    distance: (realPitch as any).distance || "",
    status: realPitch.status as any,
    amenities: realPitch.amenities || [],
    openingHour: realPitch.openingHour || "06:00",
    closingHour: realPitch.closingHour || "23:00",
    blockedDates: Array.isArray((realPitch as any).blockedDates) ? (realPitch as any).blockedDates : [],
  } : null;

  // Next 14 days calendar starting from today's date
  const calendarDays = React.useMemo(() => {
    const list = [];
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      const fullDayName = d.toLocaleDateString('en-US', { weekday: 'long' });
      const dayNum = d.getDate();
      const monthStr = d.toLocaleDateString('en-US', { month: 'short' });
      const fullMonthStr = d.toLocaleDateString('en-US', { month: 'long' });
      const year = d.getFullYear();
      const monthNum = String(d.getMonth() + 1).padStart(2, '0');
      const fullDateStr = `${year}-${monthNum}-${String(dayNum).padStart(2, '0')}`;
      
      list.push({
        dayName,
        fullDayName,
        dayNum,
        monthStr,
        fullMonthStr,
        year,
        fullDateStr,
        isToday: i === 0,
      });
    }
    return list;
  }, []);

  // Ensure URL-provided date stays within the selectable 14-day window
  useEffect(() => {
    if (calendarDays.length === 0) return;
    const isInWindow = calendarDays.some((d) => d.fullDateStr === selectedDate);
    if (!isInWindow) {
      setSelectedDate(calendarDays[0].fullDateStr);
      setSelectedTimes([]);
    }
  }, [calendarDays, selectedDate]);

  const timesList = React.useMemo(() => {
    const open = turf?.openingHour || "07:00";
    const close = turf?.closingHour || "22:00";
    const parsedOpen = parseInt(open.split(':')[0], 10);
    const parsedClose = parseInt(close.split(':')[0], 10);
    const openHour = Number.isNaN(parsedOpen) ? 7 : Math.max(0, Math.min(23, parsedOpen));
    let closeHour = Number.isNaN(parsedClose) ? 22 : parsedClose;
    if (closeHour === 0) closeHour = 24;
    if (closeHour <= openHour) closeHour = Math.min(24, openHour + 1);
    closeHour = Math.min(24, closeHour);
    const list: string[] = [];
    for (let h = openHour; h < closeHour; h++) {
      list.push(`${String(h).padStart(2, '0')}:00`);
    }
    return list;
  }, [turf?.openingHour, turf?.closingHour]);

  const formatEndHour = (startTime: string, hours = 1) => {
    const startH = parseInt(startTime.split(':')[0], 10);
    const endH = (Number.isNaN(startH) ? 0 : startH) + hours;
    return `${String(endH % 24).padStart(2, '0')}:00`;
  };

  const getSlotPeriod = (time: string): "morning" | "afternoon" | "evening" => {
    const h = parseInt(time.split(':')[0], 10);
    if (h < 12) return "morning";
    if (h < 17) return "afternoon";
    return "evening";
  };

  const depositPercentage = (realPitch as any)?.depositPercentage ?? (turf as any)?.depositPercentage;
  const hasValidPrice = !!turf && typeof turf.pricePerHour === 'number' && turf.pricePerHour > 0;
  const basePitchTotal = turf ? turf.pricePerHour * selectedTimes.length : 0;
  const depositCalc = useMemo(() => {
    return computeDeposit(basePitchTotal, depositPercentage);
  }, [basePitchTotal, depositPercentage]);
  const depositAmount = depositCalc.depositAmount;
  const balanceDue = depositCalc.balanceDue;
  const isFull = depositCalc.isFull;
  const pitchAllowsUnpaid = (realPitch as any)?.allowUnpaidReservations ?? (turf as any)?.allowUnpaidReservations;
  const allowUnpaidReservations = pitchAllowsUnpaid !== false;
  const pitchPaymentPhone = (realPitch as any)?.paymentPhone || (turf as any)?.paymentPhone || "";

  const anySelectedSlotIsTentative = useMemo(() => {
    return selectedTimes.some(t => {
      const s = slotAvailabilityList.find(s => s.time === t);
      return s?.status === 'tentative';
    });
  }, [selectedTimes, slotAvailabilityList]);

  // Own-hold guard: Detect if a selected slot matches one of the signed-in player's own open reservations
  const ownOpenReservationForSelectedSlot = useMemo(() => {
    if (!user || !bookings || selectedTimes.length === 0) return null;
    for (const time of selectedTimes) {
      const slotAvail = slotAvailabilityList.find((s) => s.time === time);
      if (slotAvail?.bookingId) {
        const matchingOwnBooking = bookings.find((b) => {
          if (b.id !== slotAvail.bookingId) return false;
          const isOwn = b.playerId === user.uid || b.userId === user.uid;
          if (!isOwn) return false;
          const status = b.status as any;
          if (status === BookingStatus.CANCELLED || status === 'CANCELLED') return false;
          if (status === BookingStatus.PREEMPTED || status === 'PREEMPTED') return false;
          if (status === BookingStatus.REJECTED || status === 'REJECTED') return false;
          if (bookingService.isHoldExpired(b)) return false;
          return true;
        });
        if (matchingOwnBooking) {
          return matchingOwnBooking;
        }
      }
    }
    return null;
  }, [user, bookings, selectedTimes, slotAvailabilityList]);

  // When any selected slot is tentative, force deposit or full payment
  useEffect(() => {
    if (anySelectedSlotIsTentative && selectedTier === 'TENTATIVE') {
      setSelectedTier('DEPOSIT');
    }
  }, [anySelectedSlotIsTentative, selectedTier]);

  const hasOpenUnpaidHold = useMemo(() => {
    return countOpenUnpaidHolds(bookings) > 0;
  }, [bookings]);

  // When player already holds an open unpaid reservation, switch away from TENTATIVE
  useEffect(() => {
    if (hasOpenUnpaidHold && selectedTier === 'TENTATIVE') {
      setSelectedTier('DEPOSIT');
    }
  }, [hasOpenUnpaidHold, selectedTier]);

  useEffect(() => {
    if (!turf?.id) {
      setLoadingBookings(true);
      return;
    }
    if (!selectedDate) return;
    setLoadingBookings(true);
    setHasError(false);

    // Auto-release any expired pending slots/bookings before loading availability
    bookingService.autoReleasePendingBookings({ pitchId: turf.id, date: selectedDate, skipBookingRelease: true }).catch(console.warn);

    const unsubscribe = bookingService.subscribeSlotAvailabilityByPitchAndDate(turf.id, selectedDate, (slots) => {
      setSlotAvailabilityList(slots);
      setLoadingBookings(false);
      setHasError(false);
    }, (err) => {
      console.error("Error subscribing to pitch slot availability:", err);
      setLoadingBookings(false);
      setHasError(true);
    });

    return () => unsubscribe();
  }, [turf?.id, selectedDate, slotRetryNonce]);

  // 15-minute auto-release payment window timer
  useEffect(() => {
    if (bookingStep < 2 || !holdExpiresAt) return;

    const interval = setInterval(() => {
      const remainingMs = holdExpiresAt - Date.now();
      if (remainingMs <= 0) {
        clearInterval(interval);
        setHoldExpiresAt(null);
        setSelectedTimes([]);
        setBookingStep(1);
        setErrorMsg("Your 15-minute payment window has expired. The held time slots have been automatically released back to the pitch schedule.");
        if (turf?.id) {
          bookingService.releaseExpiredSlotLocks(turf.id, selectedDate, true).catch(console.warn);
        }
      } else {
        setHoldSecondsRemaining(Math.ceil(remainingMs / 1000));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [bookingStep, holdExpiresAt, turf?.id, selectedDate]);

  const getSlotStatus = (time: string) => {
    if (hasError) return 'unavailable';
    const now = Date.now();
    const slot = slotAvailabilityList.find(s => s.time === time);
    if (!slot) return 'available';
    if (slot.status === 'blocked') return 'blocked';
    if (slot.status === 'booked') return 'booked';
    if (slot.status === 'tentative') return 'tentative';
    if (slot.status === 'held') {
      const expiresAt = slot.expiresAt ? new Date(slot.expiresAt).getTime() : 0;
      if (expiresAt > now) {
        return 'held';
      }
      return 'available';
    }
    return 'available';
  };

  const isSlotPassed = (timeStr: string, dateStr: string) => {
    if (dateStr !== todayStr) return false;
    const currentHour = new Date().getHours();
    const slotHour = parseInt(timeStr.split(':')[0]);
    return slotHour <= currentHour;
  };

  const paramTimeCheckedRef = useRef(false);

  useEffect(() => {
    if (paramTime && !loadingPitch && !loadingBookings && !hasError && bookingStep === 1 && !paramTimeCheckedRef.current) {
      paramTimeCheckedRef.current = true;
      const status = getSlotStatus(paramTime);
      const isPassed = isSlotPassed(paramTime, selectedDate);
      const isBooked = status === 'booked' || status === 'blocked';
      const isHeld = status === 'held';
      const isDisabled = hasError || isBooked || isHeld || isPassed;

      if (!timesList.includes(paramTime) || isPassed || isDisabled) {
        setSelectedTimes((prev) => prev.filter((t) => t !== paramTime));
        setErrorMsg("The time you picked is no longer available. Please choose another slot.");
      }
    }
  }, [paramTime, loadingPitch, loadingBookings, hasError, bookingStep, timesList, selectedDate, slotAvailabilityList]);

  // Reconcile selectedTimes in real time if a slot is booked/held/blocked while browsing Step 1
  useEffect(() => {
    if (loadingBookings || hasError || bookingStep !== 1 || selectedTimes.length === 0) return;
    const stillValid = selectedTimes.filter((time) => {
      if (!timesList.includes(time)) return false;
      if (isSlotPassed(time, selectedDate)) return false;
      const status = getSlotStatus(time);
      return status === 'available' || status === 'tentative';
    });
    if (stillValid.length !== selectedTimes.length) {
      // Keep the longest contiguous block starting from the first remaining valid slot
      const contiguous: string[] = [];
      for (const t of stillValid) {
        if (contiguous.length === 0) {
          contiguous.push(t);
        } else {
          const prevIdx = timesList.indexOf(contiguous[contiguous.length - 1]);
          const curIdx = timesList.indexOf(t);
          if (curIdx === prevIdx + 1) {
            contiguous.push(t);
          } else {
            break;
          }
        }
      }
      setSelectedTimes(contiguous);
      setSelectionHint({
        message: "A previously selected slot is no longer available and was removed.",
      });
    }
  }, [slotAvailabilityList, loadingBookings, hasError, bookingStep, selectedDate, timesList]);

  const isSelectedDateBlocked = useMemo(() => {
    return Boolean(turf?.blockedDates?.includes(selectedDate));
  }, [turf?.blockedDates, selectedDate]);

  const slotAvailabilitySummary = useMemo(() => {
    const counts = {
      all: 0,
      morning: 0,
      afternoon: 0,
      evening: 0,
    };
    const totals = {
      all: timesList.length,
      morning: 0,
      afternoon: 0,
      evening: 0,
    };
    for (const time of timesList) {
      const period = getSlotPeriod(time);
      totals[period] += 1;
      if (isSelectedDateBlocked || hasError) continue;
      const status = getSlotStatus(time);
      const passed = isSlotPassed(time, selectedDate);
      if (!passed && (status === 'available' || status === 'tentative')) {
        counts.all += 1;
        counts[period] += 1;
      }
    }
    return { counts, totals };
  }, [timesList, slotAvailabilityList, selectedDate, isSelectedDateBlocked, hasError]);

  const filteredTimesList = useMemo(() => {
    if (selectedPeriod === "all") return timesList;
    return timesList.filter((t) => getSlotPeriod(t) === selectedPeriod);
  }, [timesList, selectedPeriod]);

  const selectedDateMeta = useMemo(() => {
    return calendarDays.find((d) => d.fullDateStr === selectedDate) || calendarDays[0];
  }, [calendarDays, selectedDate]);

  const nextAvailableDay = useMemo(() => {
    const currentIdx = calendarDays.findIndex((d) => d.fullDateStr === selectedDate);
    for (let i = Math.max(0, currentIdx) + 1; i < calendarDays.length; i++) {
      if (!turf?.blockedDates?.includes(calendarDays[i].fullDateStr)) {
        return calendarDays[i];
      }
    }
    return null;
  }, [calendarDays, selectedDate, turf?.blockedDates]);

  const selectedRangeLabel = useMemo(() => {
    if (selectedTimes.length === 0) return "";
    const sorted = [...selectedTimes].sort((a, b) => timesList.indexOf(a) - timesList.indexOf(b));
    const start = sorted[0];
    const end = formatEndHour(sorted[sorted.length - 1], 1);
    return `${start} – ${end}`;
  }, [selectedTimes, timesList]);

  const handleSlotClick = (time: string) => {
    setErrorMsg("");
    setSelectionHint(null);
    if (isSelectedDateBlocked) {
      setSelectionHint({ message: "This pitch is closed on the selected date. Please pick another day." });
      return;
    }
    if (hasError) {
      setSelectionHint({ message: "Couldn't load live availability — tap Retry above before booking." });
      return;
    }
    if (isSlotPassed(time, selectedDate)) {
      setSelectionHint({ message: "This time slot has already passed. Please choose a future slot." });
      return;
    }
    const status = getSlotStatus(time);
    if (status === 'booked' || status === 'blocked' || status === 'held') {
      return;
    }
    setSelectedTimes(prev => {
      if (prev.includes(time)) {
        if (prev.length <= 1) return [];
        const indices = prev.map(t => timesList.indexOf(t)).sort((a, b) => a - b);
        const currentIndex = timesList.indexOf(time);
        if (currentIndex === indices[0] || currentIndex === indices[indices.length - 1]) {
          return prev.filter(t => t !== time);
        } else {
          setSelectionHint({
            message: "Selected hours must stay consecutive. Deselect from the start or end, or clear to pick a new range.",
          });
          return prev;
        }
      } else {
        if (prev.length === 0) return [time];
        const indices = prev.map(t => timesList.indexOf(t)).sort((a, b) => a - b);
        const newIndex = timesList.indexOf(time);
        const isAdjacent = newIndex === indices[0] - 1 || newIndex === indices[indices.length - 1] + 1;
        if (isAdjacent) {
          return [...prev, time].sort((a, b) => timesList.indexOf(a) - timesList.indexOf(b));
        } else {
          setSelectionHint({
            message: `Multi-hour bookings must be consecutive.`,
            suggestedTime: time,
          });
          return prev;
        }
      }
    });
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("File size must be less than 10MB.");
      e.target.value = "";
      return;
    }
    try {
      setUploadingProof(true);
      setProofUploadProgress(0);
      setErrorMsg("");
      const url = await storageService.uploadPaymentProof(
        'pre-booking-' + Date.now(),
        file,
        (percent) => setProofUploadProgress(percent)
      );
      setProofUrl(url);
      setProofFileName(file.name);
    } catch (err: any) {
      console.error("Upload error:", err);
      setErrorMsg(err.message || "Failed to upload payment proof. You can still enter your Transaction Reference below.");
    } finally {
      setUploadingProof(false);
      setProofUploadProgress(0);
      e.target.value = "";
    }
  };

  const handleBookingSubmit = async () => {
    if (!hasValidPrice) {
      setErrorMsg("This pitch does not have pricing configured yet. Please contact the Pitch Manager.");
      return;
    }
    if (!user) {
      setErrorMsg("Please log in to complete your booking.");
      return;
    }
    if (!turf) {
      setErrorMsg("Turf information is missing.");
      return;
    }
    if (selectedTimes.length === 0) {
      setErrorMsg("No time slots selected.");
      return;
    }
    if (ownOpenReservationForSelectedSlot) {
      setErrorMsg("This is your reservation. Secure it from My Bookings.");
      return;
    }
    if (selectedTier === 'TENTATIVE') {
      const normalizedPhone = normalizeUgPhone(playerPhone);
      if (!normalizedPhone) {
        setPhoneError("Valid Uganda mobile number required");
        setErrorMsg("Valid Uganda mobile number required");
        return;
      }
      setPhoneError("");
    }
    if (selectedTier !== 'TENTATIVE') {
      if (!pitchPaymentPhone) {
        setErrorMsg("This pitch hasn't set up its payment number yet. Contact the Pitch Manager, or reserve and pay at the pitch.");
        return;
      }
      if ((paymentMethod === PaymentMethod.MTN || paymentMethod === PaymentMethod.AIRTEL) && !proofUrl && !isValidTransactionRef(transactionRef)) {
        setErrorMsg("Please upload proof of payment or enter your transaction reference before continuing.");
        return;
      }
    }

    for (const time of selectedTimes) {
      if (!timesList.includes(time) || isSlotPassed(time, selectedDate)) {
        setErrorMsg("The time you picked is no longer available. Please choose another slot.");
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const sortedTimes = [...selectedTimes].sort((a, b) => timesList.indexOf(a) - timesList.indexOf(b));
      const startTime = sortedTimes[0];
      const totalPrice = basePitchTotal;
      const bookingId = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      
      const normalizedPhone = selectedTier === 'TENTATIVE'
        ? (normalizeUgPhone(playerPhone) || "")
        : (normalizeUgPhone(playerPhone) || playerPhone || (userProfile as any)?.phone || (user as any)?.phoneNumber || "");

      const bookingData: Booking = {
        id: bookingId,
        pitchId: turf.id,
        turfId: turf.id,
        turfName: turf.name || realPitch?.name || "Sports Ground",
        pitchName: turf.name || realPitch?.name || "Sports Ground",
        image: turf.image || (turf.images && turf.images[0]) || "",
        location: turf.location || (turf as any).fullAddress || "Kampala, Uganda",
        bookingRef: `FTL-${bookingId.substring(0, 6).toUpperCase()}`,
        pitchFormat: realPitch?.pitchFormats?.[0] || turf.pitchFormats?.[0] || "",
        managerName: (turf as any).managerName || "",
        contactPhone: turf.contactPhone || "",
        playerId: user.uid,
        userId: user.uid,
        userName: userProfile?.name || user.displayName || user.email?.split("@")[0] || "Player",
        playerEmail: user.email || "",
        playerPhone: normalizedPhone,
        ownerId: turf.ownerId || realPitch?.ownerId || "",
        date: selectedDate,
        time: startTime,
        slots: sortedTimes,
        duration: sortedTimes.length,
        price: totalPrice,
        totalPrice: totalPrice,
        bookingTier: selectedTier,
        depositAmount: selectedTier === 'DEPOSIT' ? depositAmount : 0,
        balanceDue: selectedTier === 'DEPOSIT' ? balanceDue : (selectedTier === 'TENTATIVE' ? totalPrice : 0),
        status: selectedTier === 'TENTATIVE'
          ? BookingStatus.TENTATIVE
          : BookingStatus.PAYMENT_SUBMITTED,
        paymentMethod: selectedTier === 'TENTATIVE' ? PaymentMethod.CASH : paymentMethod,
        paymentStatus: selectedTier === 'TENTATIVE'
          ? "UNPAID"
          : (selectedTier === 'DEPOSIT' ? "PARTIAL" : "SUBMITTED"),
        paymentProofUrl: selectedTier === 'TENTATIVE' ? "" : (proofUrl || ""),
        virtualReceiptUrl: selectedTier === 'TENTATIVE' ? "" : (proofUrl || ""),
        transactionRef: selectedTier === 'TENTATIVE' ? "" : (transactionRef.trim() || ""),
        paymentSubmittedAt: selectedTier !== 'TENTATIVE' ? new Date().toISOString() : undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      await bookingService.create(bookingData);

      if (bookingData.ownerId) {
        const notifRef = doc(collection(db, "notifications"));
        const title = "New booking request";
        const bodyMsg = `${bookingData.userName || "Player"} · ${bookingData.date} ${bookingData.time} · ${bookingData.pitchName}`;
        const nowIso = new Date().toISOString();
        setDoc(notifRef, {
          id: notifRef.id,
          userId: bookingData.ownerId,
          type: "SYSTEM",
          title,
          body: bodyMsg,
          message: bodyMsg,
          bookingId: bookingId,
          pitchId: bookingData.pitchId,
          link: "/owner",
          read: false,
          isRead: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        }).catch((notifErr) => {
          console.warn("Failed to notify owner about new booking:", notifErr);
        });
      }
      
      if (FEATURES.matchInvites && proposalId) {
        try {
          await matchInvitationService.markAsBooked(proposalId, bookingId);
        } catch (proposalErr) {
          console.warn("Failed to mark match invitation as booked:", proposalErr);
        }
      }

      navigate(`/booking-confirmation/${bookingId}`, { replace: true });
    } catch (err: any) {
      console.error("Booking failed:", err);
      let rawMsg = typeof err?.message === "string" ? err.message : "";
      let message = rawMsg || "Failed to create booking.";

      if (rawMsg.includes("permission-denied") || rawMsg.includes("PERMISSION_DENIED")) {
        message = "We couldn't confirm this booking. Please check your details and try again.";
      } else if (bookingService.ERROR_MESSAGES && bookingService.ERROR_MESSAGES[rawMsg]) {
        message = bookingService.ERROR_MESSAGES[rawMsg];
      } else if (bookingService.ERROR_MESSAGES && typeof err?.code === "string" && bookingService.ERROR_MESSAGES[err.code]) {
        message = bookingService.ERROR_MESSAGES[err.code];
      }

      setErrorMsg(message);

      if (rawMsg === 'SLOT_ALREADY_TENTATIVE' || rawMsg.includes('SLOT_ALREADY_TENTATIVE')) {
        setSelectedTier('DEPOSIT');
        setBookingStep(2);
      } else if (typeof message === "string" && message.includes("no longer available")) {
        setSelectedTimes([]);
        setBookingStep(1);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    if (bookingStep > 1 && bookingStep < 4) {
      const prevStep = (bookingStep - 1) as 1 | 2 | 3;
      if (prevStep === 1) {
        setHoldExpiresAt(null);
      }
      setStepDirection(-1);
      setBookingStep(prevStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Step 1: navigate back safely to turf detail
    navigate(id ? `/turf/${id}` : "/home");
  };

  const handleNextStep = (nextStep: 1 | 2 | 3 | 4) => {
    if (!hasValidPrice) {
      setErrorMsg("This pitch does not have pricing configured yet. Please contact the Pitch Manager.");
      return;
    }
    if (nextStep > 1 && ownOpenReservationForSelectedSlot) {
      setErrorMsg("This is your reservation. Secure it from My Bookings.");
      return;
    }
    if (nextStep >= 2 && !holdExpiresAt) {
      const expires = Date.now() + 15 * 60 * 1000;
      setHoldExpiresAt(expires);
      setHoldSecondsRemaining(15 * 60);
    } else if (nextStep === 1) {
      setHoldExpiresAt(null);
    }
    setStepDirection(1);
    setBookingStep(nextStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStepIndicatorClick = (step: BookingStep) => {
    if (step < bookingStep) {
      if (step === 1) {
        setHoldExpiresAt(null);
      }
      setStepDirection(-1);
      setBookingStep(step);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (loadingPitch) {
    return (
      <Layout>
        <div className="flex flex-col h-[calc(100vh-80px)] w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary-lime" />
        </div>
      </Layout>
    );
  }

  if (!turf) {
    return (
      <Layout>
        <div className="flex flex-col min-h-[60vh] items-center justify-center p-4 text-center">
          <h2 className="text-xl font-bold text-text-primary mb-2">Pitch not found or no longer available</h2>
          <p className="text-text-secondary text-sm mb-6 max-w-sm">
            This pitch could not be found or is not currently active.
          </p>
          <button
            onClick={() => navigate("/home", { replace: true })}
            className="px-6 py-2.5 rounded-xl bg-primary-lime text-accent-text font-bold text-sm cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <motion.div 
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] as const }}
        className={`w-full mx-auto p-4 pb-36 transition-[max-width] duration-200 ${
          bookingStep === 2 ? "max-w-4xl" : "max-w-2xl"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.94 }}
            onClick={handleBack}
            className="w-10 h-10 rounded-full bg-surface-card border border-border-subtle flex items-center justify-center hover:bg-surface-raised transition-colors cursor-pointer"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft size={18} className="text-text-primary" />
          </motion.button>
          <div className="text-center">
            <h1 id="heading-book-pitch" className="text-text-primary font-bold tracking-tight scroll-mt-24">Book Pitch</h1>
            <p className="text-text-secondary text-[11px] uppercase tracking-wider">{turf.name}</p>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => navigate("/home")}
            className="w-10 h-10 rounded-full bg-surface-card border border-border-subtle flex items-center justify-center hover:bg-surface-raised transition-colors cursor-pointer text-text-secondary hover:text-text-primary"
            title="Return to Home"
            aria-label="Return to Home"
          >
            <Home size={18} />
          </motion.button>
        </div>

        {/* Multi-step progress indicator */}
        {bookingStep < 4 && (
          <BookingProgressIndicator
            currentStep={bookingStep as BookingStep}
            onStepClick={handleStepIndicatorClick}
          />
        )}

        {/* 15-Minute Payment Window Banner */}
        {bookingStep >= 2 && bookingStep < 4 && (
          <div className="mb-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock size={16} className="text-amber-700 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-200 leading-tight">
                  15-minute checkout hold
                </p>
                <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 truncate mt-0.5">
                  Slots release automatically if not completed in time.
                </p>
              </div>
            </div>
            <div className="bg-amber-500/15 text-amber-950 dark:text-amber-200 px-2.5 py-1 rounded-lg border border-amber-500/30 font-mono font-bold text-xs tracking-wider tabular-nums shrink-0 whitespace-nowrap">
              {Math.floor(holdSecondsRemaining / 60)}:{String(holdSecondsRemaining % 60).padStart(2, '0')}
            </div>
          </div>
        )}

        {/* Error message display */}
        {errorMsg && (
          <div className="p-3 mb-6 bg-red-500/10 border border-red-500/20 text-red-400 text-[13px] rounded-xl text-center">
            {errorMsg}
          </div>
        )}

        {/* CONTENT WITH ANIMATED STEPS */}
        <AnimatePresence mode="wait" custom={stepDirection}>
          {bookingStep === 1 && (
            <motion.div
              key="step-1"
              custom={stepDirection}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              id="walkthrough-slot-picker"
              className="space-y-6 scroll-mt-24"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2 px-1 mb-3">
                  <h2 id="heading-select-date" className="text-[14px] font-bold text-text-primary font-sans scroll-mt-24">
                    Select Date
                  </h2>
                  {selectedDateMeta && (
                    <span className="text-xs font-medium text-text-secondary tabular-nums">
                      {selectedDateMeta.isToday
                        ? `Today · ${selectedDateMeta.monthStr} ${selectedDateMeta.dayNum}`
                        : `${selectedDateMeta.dayName}, ${selectedDateMeta.monthStr} ${selectedDateMeta.dayNum}`}
                    </span>
                  )}
                </div>
                <div
                  role="group"
                  aria-label="Booking dates"
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 px-1 snap-x"
                >
                  {calendarDays.map((d) => {
                    const isSelected = selectedDate === d.fullDateStr;
                    const isDateBlocked = Boolean(turf.blockedDates?.includes(d.fullDateStr));
                    return (
                      <motion.button
                        key={d.fullDateStr}
                        type="button"
                        disabled={isDateBlocked}
                        aria-pressed={isSelected}
                        whileHover={!isDateBlocked ? { y: -2 } : undefined}
                        whileTap={!isDateBlocked ? { scale: 0.96 } : undefined}
                        transition={{ type: "spring", stiffness: 400, damping: 25 }}
                        onClick={() => {
                          setSelectedDate(d.fullDateStr);
                          setSelectedTimes([]);
                          setSelectedPeriod("all");
                          setSelectionHint(null);
                          setErrorMsg("");
                        }}
                        className={`snap-start flex flex-col items-center justify-center p-2 rounded-xl transition-all min-w-[68px] h-[78px] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime ${
                          isSelected
                            ? "bg-primary-lime text-accent-text font-bold border border-primary-lime shadow-md shadow-primary-lime/20 cursor-pointer"
                            : isDateBlocked
                              ? "bg-surface-raised/40 border border-border-subtle/50 text-text-disabled cursor-not-allowed"
                              : "bg-surface-card border border-border-subtle text-text-primary hover:border-border-prominent hover:bg-surface-raised cursor-pointer"
                        }`}
                      >
                        <div className="w-full flex justify-center text-[11px] mb-0.5">
                          <span className={isSelected ? "font-bold text-accent-text" : "font-medium text-text-secondary"}>
                            {d.isToday ? "Today" : d.dayName}
                          </span>
                        </div>
                        <div className="w-full flex justify-center text-[22px] font-black leading-none mb-0.5 tabular-nums">
                          {d.dayNum}
                        </div>
                        <div className="w-full flex justify-center text-[10px] font-semibold">
                          <span className={isSelected ? "text-accent-text/80" : "text-text-secondary"}>
                            {isDateBlocked ? "Closed" : d.monthStr}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Matchday Weather Forecast Widget */}
              <MatchWeatherWidget
                selectedDate={selectedDate}
                selectedTime={selectedTimes.length > 0 ? selectedTimes[0] : null}
                endTime={
                  selectedTimes.length > 0
                    ? formatEndHour(selectedTimes[selectedTimes.length - 1], 1)
                    : null
                }
                pitchName={turf.name}
                latitude={turf.latitude}
                longitude={turf.longitude}
              />

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div>
                    <h2 id="heading-select-times" className="text-[14px] font-bold text-text-primary font-sans scroll-mt-24">
                      Select Time Frame
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5 tabular-nums">
                      {loadingBookings
                        ? "Checking live availability..."
                        : isSelectedDateBlocked
                          ? "Closed on this date"
                          : hasError
                            ? "Live availability unavailable"
                            : `${slotAvailabilitySummary.counts.all} ${slotAvailabilitySummary.counts.all === 1 ? "slot" : "slots"} available · Tap consecutive hours`}
                    </p>
                  </div>

                  {selectedTimes.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTimes([]);
                        setSelectionHint(null);
                      }}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
                    >
                      <X size={13} />
                      <span>Clear</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 text-[11px] font-medium text-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-surface-card border border-border-prominent" />
                        Open
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-amber-500/30 border border-amber-500/60" />
                        Held
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-surface-raised border border-border-subtle opacity-60" />
                        Taken
                      </span>
                    </div>
                  )}
                </div>

                {/* Time-of-day segmented filter */}
                {!loadingBookings && !hasError && !isSelectedDateBlocked && timesList.length > 6 && (
                  <div
                    role="tablist"
                    aria-label="Filter time slots by part of day"
                    className="flex items-center gap-1 p-1 rounded-xl tab-track-premium overflow-x-auto no-scrollbar"
                  >
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "morning", label: "Morning" },
                        { id: "afternoon", label: "Afternoon" },
                        { id: "evening", label: "Evening" },
                      ] as const
                    )
                      .filter((p) => p.id === "all" || slotAvailabilitySummary.totals[p.id] > 0)
                      .map((period) => {
                        const active = selectedPeriod === period.id;
                        const count = slotAvailabilitySummary.counts[period.id];
                        return (
                          <button
                            key={period.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelectedPeriod(period.id)}
                            className={`relative flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime ${
                              active
                                ? "text-text-primary font-bold"
                                : "text-text-secondary hover:text-text-primary"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="bookpitch-period-pill"
                                transition={TAB_SPRING}
                                aria-hidden="true"
                                className="absolute inset-0 rounded-lg bg-surface-card tab-active-shadow pointer-events-none"
                              />
                            )}
                            <span className="relative z-10">
                              {period.label}
                              <span className="ml-1 text-[11px] opacity-70">{count}</span>
                            </span>
                          </button>
                        );
                      })}
                  </div>
                )}

                {/* Contextual inline feedback for selection rules */}
                {selectionHint && (
                  <div
                    role="status"
                    className="bg-surface-card border border-border-prominent rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-text-primary"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Info size={15} className="text-primary-lime shrink-0" />
                      <span className="leading-snug">{selectionHint.message}</span>
                    </div>
                    {selectionHint.suggestedTime && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTimes([selectionHint.suggestedTime!]);
                          setSelectionHint(null);
                        }}
                        className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg bg-primary-lime text-accent-text font-bold text-xs whitespace-nowrap cursor-pointer hover:opacity-95 transition-opacity"
                      >
                        Start at {selectionHint.suggestedTime}
                      </button>
                    )}
                  </div>
                )}

                {loadingBookings ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" aria-label="Loading available time slots">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-[72px] rounded-2xl bg-surface-raised/70 border border-border-subtle animate-pulse"
                      />
                    ))}
                  </div>
                ) : hasError ? (
                  <div className="bg-surface-card border border-border-subtle rounded-2xl p-6 text-center space-y-3">
                    <AlertCircle size={22} className="text-red-500 mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-text-primary">Couldn't load available time slots</p>
                      <p className="text-xs text-text-secondary">
                        Check your connection and retry to view live pitch availability.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSlotRetryNonce((n) => n + 1)}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-primary-lime text-accent-text font-bold text-xs inline-flex items-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
                    >
                      <RefreshCw size={14} />
                      <span>Retry</span>
                    </button>
                  </div>
                ) : isSelectedDateBlocked ? (
                  <div className="bg-surface-card border border-border-subtle rounded-2xl p-6 text-center space-y-3">
                    <Clock size={22} className="text-text-secondary mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-text-primary">Pitch closed on this date</p>
                      <p className="text-xs text-text-secondary">
                        The venue is not taking bookings on {selectedDateMeta?.monthStr} {selectedDateMeta?.dayNum}.
                      </p>
                    </div>
                    {nextAvailableDay && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(nextAvailableDay.fullDateStr);
                          setSelectedTimes([]);
                          setSelectedPeriod("all");
                          setSelectionHint(null);
                        }}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-primary-lime text-accent-text font-bold text-xs cursor-pointer active:scale-[0.98] transition-transform"
                      >
                        View {nextAvailableDay.dayName}, {nextAvailableDay.monthStr} {nextAvailableDay.dayNum}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {slotAvailabilitySummary.counts.all === 0 && (
                      <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-text-primary">
                            No open slots remaining for {selectedDateMeta?.isToday ? "today" : `${selectedDateMeta?.monthStr} ${selectedDateMeta?.dayNum}`}
                          </p>
                          <p className="text-[11px] text-text-secondary">
                            Pick another date from the calendar above to book your match.
                          </p>
                        </div>
                        {nextAvailableDay && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDate(nextAvailableDay.fullDateStr);
                              setSelectedTimes([]);
                              setSelectedPeriod("all");
                              setSelectionHint(null);
                            }}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-primary-lime text-accent-text font-bold text-xs whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform"
                          >
                            Check {nextAvailableDay.dayName} {nextAvailableDay.dayNum}
                          </button>
                        )}
                      </div>
                    )}

                    {filteredTimesList.length === 0 ? (
                      <div className="bg-surface-card border border-border-subtle rounded-2xl p-6 text-center space-y-2.5">
                        <p className="text-xs font-semibold text-text-secondary">
                          No time slots in this part of the day.
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelectedPeriod("all")}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-surface-raised border border-border-subtle text-text-primary font-bold text-xs cursor-pointer"
                        >
                          Show all times
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {filteredTimesList.map((time) => {
                          const status = getSlotStatus(time);
                          const isSelected = selectedTimes.includes(time);
                          const isPassed = isSlotPassed(time, selectedDate);
                          const isBlocked = status === 'blocked';
                          const isBooked = status === 'booked';
                          const isHeld = status === 'held';
                          const isTentative = status === 'tentative';
                          const isDisabled = hasError || isBooked || isBlocked || isHeld || isPassed;
                          const endHour = formatEndHour(time, 1);

                          const statusCaption = isSelected
                            ? hasValidPrice
                              ? `Selected · UGX ${(turf.pricePerHour / 1000).toFixed(0)}k`
                              : "Selected"
                            : isBooked
                              ? "Booked"
                              : isBlocked
                                ? "Unavailable"
                                : isPassed
                                  ? "Passed"
                                  : isHeld
                                    ? "In checkout"
                                    : isTentative
                                      ? "Held · Deposit secures"
                                      : hasValidPrice
                                        ? `UGX ${(turf.pricePerHour / 1000).toFixed(0)}k`
                                        : "Price unavailable";

                          return (
                            <motion.button
                              key={time}
                              type="button"
                              disabled={isDisabled}
                              aria-pressed={isSelected}
                              whileHover={!isDisabled ? { scale: 1.015 } : undefined}
                              whileTap={!isDisabled ? { scale: 0.98 } : undefined}
                              transition={{ type: "spring", stiffness: 400, damping: 25 }}
                              onClick={() => handleSlotClick(time)}
                              className={`w-full min-h-[72px] flex flex-col items-center justify-center px-3 py-3.5 rounded-2xl transition-all text-center gap-1 border relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime ${
                                isSelected
                                  ? "bg-primary-lime border-primary-lime text-accent-text shadow-[0_6px_18px_rgba(63,98,18,0.22)] cursor-pointer"
                                  : isDisabled
                                    ? "bg-surface-raised/60 border-border-subtle/50 text-text-disabled cursor-not-allowed"
                                    : isTentative
                                      ? "bg-amber-500/10 border-amber-500/40 text-amber-900 dark:text-amber-200 hover:bg-amber-500/15 cursor-pointer"
                                      : "bg-surface-card border-border-subtle text-text-primary hover:border-border-prominent hover:bg-surface-raised cursor-pointer"
                              }`}
                            >
                              <span
                                className={`text-[15px] font-extrabold tracking-tight tabular-nums inline-flex items-center gap-1.5 ${
                                  isPassed || isBooked ? "line-through opacity-75" : ""
                                }`}
                              >
                                {isSelected && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                                <span>{time} – {endHour}</span>
                              </span>
                              <span
                                className={`text-[11px] font-semibold tracking-tight tabular-nums leading-tight ${
                                  isSelected
                                    ? "text-accent-text/90"
                                    : isDisabled
                                      ? "text-text-disabled"
                                      : isTentative
                                        ? "text-amber-700 dark:text-amber-400"
                                        : "text-text-secondary"
                                }`}
                              >
                                {statusCaption}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {ownOpenReservationForSelectedSlot ? (
                  <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 flex items-center gap-3 text-amber-900 dark:text-amber-300 text-xs mt-3.5 animate-fadeIn">
                    <AlertCircle size={18} className="shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="leading-relaxed">
                      <span>This is your reservation. </span>
                      <Link to="/bookings" className="underline font-bold text-amber-950 dark:text-amber-200 hover:opacity-80">
                        Secure it from My Bookings.
                      </Link>
                    </div>
                  </div>
                ) : anySelectedSlotIsTentative && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 flex items-center gap-3 text-amber-900 dark:text-amber-300 text-xs mt-3.5 animate-fadeIn">
                    <Zap size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />
                    <p className="leading-relaxed font-bold">
                      This slot is held. Pay a deposit to take it.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {bookingStep === 2 && (
            <motion.div
              key="step-2"
              custom={stepDirection}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-5"
            >
              {/* Compact Booking Summary Card */}
              <section
                id="booking-summary-card"
                aria-labelledby="heading-booking-summary"
                className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle scroll-mt-24"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center shrink-0">
                      <Clock size={18} className="text-primary-lime" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-secondary">
                        <h3 id="heading-booking-summary" className="font-semibold text-text-primary truncate scroll-mt-24">
                          {turf.name}
                        </h3>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatBookingDate(selectedDate, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>
                      <p className="text-text-primary font-extrabold text-[15px] tracking-tight tabular-nums mt-0.5">
                        {selectedTimes[0]} – {formatEndHour(selectedTimes[selectedTimes.length - 1], 1)}
                        <span className="text-text-secondary font-medium text-xs ml-1.5">
                          ({selectedTimes.length} {selectedTimes.length === 1 ? "hr" : "hrs"})
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStepIndicatorClick(1)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
                  >
                    Change
                  </button>
                </div>

                {/* Expected Match Weather in Summary */}
                <MatchWeatherWidget
                  selectedDate={selectedDate}
                  selectedTime={selectedTimes[0]}
                  endTime={formatEndHour(selectedTimes[selectedTimes.length - 1], 1)}
                  pitchName={turf.name}
                  latitude={turf.latitude}
                  longitude={turf.longitude}
                  compact={true}
                  className="mt-3.5"
                />
              </section>

              {/* Balanced 2-Column Checkout Grid on Desktop, Clean Vertical Flow on Mobile */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
                {/* Left Column: Booking Position Selection */}
                <section
                  aria-labelledby="heading-booking-position"
                  className="lg:col-span-7 space-y-3"
                >
                  <div className="px-0.5">
                    <h3
                      id="heading-booking-position"
                      className="text-[15px] font-bold text-text-primary tracking-tight"
                    >
                      Choose Booking Position
                    </h3>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Select how you want to secure this slot.
                    </p>
                  </div>

                  {ownOpenReservationForSelectedSlot ? (
                    <div className="p-3.5 bg-amber-500/10 border border-amber-500/35 rounded-2xl text-xs text-amber-900 dark:text-amber-200 font-medium flex items-start gap-2.5">
                      <AlertCircle size={16} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="leading-relaxed">
                        <span>This is your reservation. </span>
                        <Link to="/bookings" className="underline font-bold text-amber-950 dark:text-amber-100 hover:opacity-80">
                          Secure it from My Bookings.
                        </Link>
                      </div>
                    </div>
                  ) : anySelectedSlotIsTentative && (
                    <div className="p-3.5 bg-amber-500/10 border border-amber-500/35 rounded-2xl text-xs text-amber-900 dark:text-amber-200 font-medium flex items-start gap-2.5">
                      <AlertCircle size={16} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">
                        This slot is provisionally held. Pay a deposit to lock it for your squad.
                      </span>
                    </div>
                  )}

                  <div role="radiogroup" aria-labelledby="heading-booking-position" className="space-y-3">
                    {/* Option 1: Deposit (or Pay in full when venue requires 100%) */}
                    {(() => {
                      const isSelected = isFull ? selectedTier === 'FULL' : selectedTier === 'DEPOSIT';
                      const dueNow = depositAmount + PLATFORM_FEE_UGX;
                      return (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setSelectedTier(isFull ? 'FULL' : 'DEPOSIT')}
                          className={`w-full text-left p-4 rounded-2xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime ${
                            isSelected
                              ? "bg-primary-lime/[0.08] border-primary-lime ring-1 ring-primary-lime/25"
                              : "bg-surface-card border-border-subtle hover:border-border-prominent hover:bg-surface-raised/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected
                                    ? "border-primary-lime bg-primary-lime text-accent-text"
                                    : "border-border-prominent bg-surface-card"
                                }`}
                              >
                                {isSelected && <Check size={12} strokeWidth={3} />}
                              </span>
                              <div className="min-w-0 space-y-1">
                                <p className="text-sm font-bold text-text-primary leading-snug">
                                  {isFull ? "Pay in full to secure slot" : "Secure slot with a deposit"}
                                </p>
                                <p className="text-xs text-text-secondary leading-relaxed tabular-nums">
                                  <span className="font-semibold text-primary-lime">Guaranteed</span>
                                  <span className="mx-1.5 text-text-tertiary" aria-hidden="true">·</span>
                                  {isFull
                                    ? "Zero balance on arrival"
                                    : `UGX ${balanceDue.toLocaleString()} balance at pitch`}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-[15px] font-extrabold text-primary-lime tabular-nums whitespace-nowrap block leading-snug">
                                UGX {dueNow.toLocaleString()}
                              </span>
                              <span className="text-[11px] font-medium text-text-secondary whitespace-nowrap block mt-0.5">
                                Due now
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })()}

                    {/* Option 2: Pay in full now (when venue allows partial deposit) */}
                    {!isFull && (() => {
                      const isSelected = selectedTier === 'FULL';
                      const dueNow = basePitchTotal + PLATFORM_FEE_UGX;
                      return (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setSelectedTier('FULL')}
                          className={`w-full text-left p-4 rounded-2xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime ${
                            isSelected
                              ? "bg-primary-lime/[0.08] border-primary-lime ring-1 ring-primary-lime/25"
                              : "bg-surface-card border-border-subtle hover:border-border-prominent hover:bg-surface-raised/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected
                                    ? "border-primary-lime bg-primary-lime text-accent-text"
                                    : "border-border-prominent bg-surface-card"
                                }`}
                              >
                                {isSelected && <Check size={12} strokeWidth={3} />}
                              </span>
                              <div className="min-w-0 space-y-1">
                                <p className="text-sm font-bold text-text-primary leading-snug">
                                  Pay in full now
                                </p>
                                <p className="text-xs text-text-secondary leading-relaxed">
                                  <span className="font-semibold text-primary-lime">Guaranteed</span>
                                  <span className="mx-1.5 text-text-tertiary" aria-hidden="true">·</span>
                                  No cash needed on matchday
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className={`text-[15px] font-extrabold tabular-nums whitespace-nowrap block leading-snug ${
                                isSelected ? "text-primary-lime" : "text-text-primary"
                              }`}>
                                UGX {dueNow.toLocaleString()}
                              </span>
                              <span className="text-[11px] font-medium text-text-secondary whitespace-nowrap block mt-0.5">
                                Due now
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })()}

                    {/* Option 3: Reserve now, pay at the pitch */}
                    {allowUnpaidReservations && !anySelectedSlotIsTentative && (
                      hasOpenUnpaidHold ? (
                        <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 text-left">
                          <div className="flex items-start gap-2.5">
                            <Clock size={16} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                            <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                              You already have an open unpaid reservation. Secure it with a deposit or cancel it to reserve another.{" "}
                              <Link to="/bookings" className="underline font-bold text-amber-950 dark:text-amber-100 hover:opacity-80">
                                View bookings
                              </Link>
                            </p>
                          </div>
                        </div>
                      ) : (() => {
                        const isSelected = selectedTier === 'TENTATIVE';
                        return (
                          <button
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => setSelectedTier('TENTATIVE')}
                            className={`w-full text-left p-4 rounded-2xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                              isSelected
                                ? "bg-amber-500/[0.09] border-amber-500/80 ring-1 ring-amber-500/25"
                                : "bg-surface-card border-border-subtle hover:border-amber-500/40 hover:bg-surface-raised/60"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3 min-w-0">
                                <span
                                  aria-hidden="true"
                                  className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected
                                      ? "border-amber-600 dark:border-amber-400 bg-amber-500 text-slate-950"
                                      : "border-border-prominent bg-surface-card"
                                  }`}
                                >
                                  {isSelected && <Check size={12} strokeWidth={3} />}
                                </span>
                                <div className="min-w-0 space-y-1">
                                  <p className="text-sm font-bold text-text-primary leading-snug">
                                    Reserve now, pay at the pitch
                                  </p>
                                  <p className="text-xs text-text-secondary leading-relaxed tabular-nums">
                                    <span className="font-semibold text-amber-800 dark:text-amber-300">Not guaranteed</span>
                                    <span className="mx-1.5 text-text-tertiary" aria-hidden="true">·</span>
                                    Pay UGX {basePitchTotal.toLocaleString()} on arrival
                                  </p>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="text-[15px] font-extrabold text-amber-800 dark:text-amber-300 tabular-nums whitespace-nowrap block leading-snug">
                                  UGX 0
                                </span>
                                <span className="text-[11px] font-medium text-text-secondary whitespace-nowrap block mt-0.5">
                                  Due now
                                </span>
                              </div>
                            </div>

                            <div className={`mt-3 pt-3 border-t flex items-start gap-2 ${
                              isSelected
                                ? "border-amber-600/20 dark:border-amber-400/20"
                                : "border-border-subtle"
                            }`}>
                              <AlertTriangle
                                size={14}
                                className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <p className="text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed">
                                If another player pays a deposit for this slot, they take it and your reservation is cancelled. You can hold one unpaid reservation at a time.
                              </p>
                            </div>
                          </button>
                        );
                      })()
                    )}
                  </div>
                </section>

                {/* Right Column: Payment Summary Receipt Card */}
                <aside
                  id="payment-summary-card"
                  aria-labelledby="heading-payment-summary"
                  className="lg:col-span-5 lg:sticky lg:top-6 bg-surface-card rounded-2xl p-5 border border-border-subtle scroll-mt-24"
                >
                  <div className="flex items-baseline justify-between gap-2 mb-4">
                    <h3
                      id="heading-payment-summary"
                      className="text-[15px] font-bold text-text-primary tracking-tight scroll-mt-24"
                    >
                      Payment Summary
                    </h3>
                    <span className="text-xs font-medium text-text-secondary whitespace-nowrap">
                      {selectedTier === 'TENTATIVE'
                        ? "Pay at pitch"
                        : selectedTier === 'DEPOSIT'
                          ? "Deposit"
                          : "Full payment"}
                    </span>
                  </div>

                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-text-secondary">
                        Pitch hire ({selectedTimes.length} {selectedTimes.length === 1 ? "hr" : "hrs"})
                      </dt>
                      <dd className="text-text-primary font-semibold tabular-nums whitespace-nowrap">
                        UGX {basePitchTotal.toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-text-secondary">Booking &amp; lights fee</dt>
                      <dd className="text-text-primary font-semibold tabular-nums whitespace-nowrap">
                        {selectedTier === 'TENTATIVE'
                          ? "UGX 0"
                          : PLATFORM_FEE_UGX > 0
                            ? `UGX ${PLATFORM_FEE_UGX.toLocaleString()}`
                            : "Included"}
                      </dd>
                    </div>
                    {selectedTier === 'DEPOSIT' && (
                      <div className="flex items-center justify-between gap-4 pt-3 border-t border-border-subtle/70">
                        <dt className="text-text-secondary">Remaining balance at pitch</dt>
                        <dd className="text-text-primary font-semibold tabular-nums whitespace-nowrap">
                          UGX {balanceDue.toLocaleString()}
                        </dd>
                      </div>
                    )}
                    {selectedTier === 'TENTATIVE' && (
                      <div className="flex items-center justify-between gap-4 pt-3 border-t border-border-subtle/70">
                        <dt className="text-amber-900 dark:text-amber-300 font-medium">
                          Total due on matchday
                        </dt>
                        <dd className="text-amber-900 dark:text-amber-300 font-bold tabular-nums whitespace-nowrap">
                          UGX {basePitchTotal.toLocaleString()}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="mt-4 pt-4 border-t border-border-subtle flex items-baseline justify-between gap-3">
                    <div>
                      <span className="text-sm font-bold text-text-primary block">
                        {selectedTier === 'TENTATIVE'
                          ? "Due now"
                          : selectedTier === 'DEPOSIT'
                            ? "Deposit due now"
                            : "Total due now"}
                      </span>
                      <span className="text-[11px] text-text-secondary block mt-0.5">
                        {selectedTier === 'TENTATIVE'
                          ? "No upfront payment required"
                          : "Locks your slot once verified"}
                      </span>
                    </div>
                    <span
                      className={`font-black text-xl font-display tabular-nums whitespace-nowrap ${
                        selectedTier === 'TENTATIVE'
                          ? "text-amber-800 dark:text-amber-300"
                          : "text-primary-lime"
                      }`}
                    >
                      UGX{" "}
                      {selectedTier === 'TENTATIVE'
                        ? "0"
                        : selectedTier === 'DEPOSIT'
                          ? (depositAmount + PLATFORM_FEE_UGX).toLocaleString()
                          : (basePitchTotal + PLATFORM_FEE_UGX).toLocaleString()}
                    </span>
                  </div>
                </aside>
              </div>
            </motion.div>
          )}

          {bookingStep === 3 && (
            <motion.div
              key="step-3"
              custom={stepDirection}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-4"
            >
              {selectedTier === 'TENTATIVE' ? (
                /* TENTATIVE HOLD CONFIRMATION VIEW */
                <div className="space-y-4">
                  <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <Clock size={20} />
                      </div>
                      <div>
                        <h3 className="text-text-primary font-bold text-base">Reserve Now, Pay at the Pitch</h3>
                        <p className="text-xs text-amber-900 dark:text-amber-300 font-medium">Unpaid provisional reservation</p>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-amber-600/20 dark:border-amber-400/20 text-xs text-text-secondary leading-relaxed">
                      <div className="flex items-start gap-2 text-text-primary">
                        <Check size={15} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span><strong>Zero Payment Today:</strong> Your squad holds this slot provisionally for {selectedTimes.length} hr ({selectedTimes[0]} – {formatEndHour(selectedTimes[selectedTimes.length - 1], 1)}).</span>
                      </div>
                      <div className="flex items-start gap-2 text-amber-950 dark:text-amber-200">
                        <Zap size={15} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span><strong>Not Guaranteed:</strong> If another player pays a deposit for this slot, they take it and your reservation is cancelled.</span>
                      </div>
                      <div className="flex items-start gap-2 text-text-primary">
                        <ShieldCheck size={15} className="text-primary-lime shrink-0 mt-0.5" />
                        <span><strong>Secure Anytime:</strong> You can secure this slot with a deposit at any time from your <em>My Bookings</em> tab.</span>
                      </div>
                    </div>
                  </div>

                  {/* Contact Phone Number Input (Required for Unpaid Hold) */}
                  <div className="bg-surface-card rounded-[20px] p-5 border border-border-subtle space-y-2">
                    <label className="text-xs font-bold text-text-primary block">
                      Contact Phone Number <span className="text-amber-400">*</span>
                    </label>
                    <p className="text-[11px] text-text-secondary">
                      Required so the pitch manager can reach you before kick-off.
                    </p>
                    <input
                      type="tel"
                      value={playerPhone}
                      onChange={(e) => {
                        setPlayerPhone(e.target.value);
                        if (phoneError) setPhoneError("");
                      }}
                      placeholder="e.g. 0772 123 456 or +256772123456"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border text-text-primary placeholder:text-text-disabled text-base min-h-11 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-lime transition-all ${
                        phoneError ? 'border-red-500 focus:border-red-500' : 'border-border-subtle focus:border-amber-400'
                      }`}
                    />
                    {phoneError && (
                      <p className="text-xs text-red-400 font-medium">{phoneError}</p>
                    )}
                  </div>

                  <div className="bg-surface-card rounded-[20px] p-5 border border-border-subtle space-y-3">
                    <h4 className="text-text-primary font-bold text-sm">Reservation Details</h4>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-text-secondary">Pitch</span>
                      <span className="text-text-primary font-bold">{turf.name}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-text-secondary">Date & Time</span>
                      <span className="text-text-primary font-bold">{formatBookingDate(selectedDate)} at {selectedTimes[0]}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-text-secondary">Payment Method</span>
                      <span className="text-text-primary font-bold">Pay at pitch (Cash)</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-text-secondary">Matchday Balance Due</span>
                      <span className="text-amber-400 font-bold">UGX {basePitchTotal.toLocaleString()}</span>
                    </div>
                    <div className="pt-2 border-t border-border-subtle flex justify-between items-center text-xs">
                      <span className="text-text-primary font-bold">Due Right Now</span>
                      <span className="text-primary-lime font-black text-base">UGX 0</span>
                    </div>
                  </div>
                </div>
              ) : !pitchPaymentPhone ? (
                /* NO PAYMENT NUMBER SET UP NOTICE */
                <div className="space-y-4">
                  <div className="bg-surface-card rounded-[20px] p-6 border border-border-subtle text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-400 mx-auto flex items-center justify-center">
                      <AlertTriangle size={24} />
                    </div>
                    <p className="text-text-primary text-sm font-medium leading-relaxed max-w-md mx-auto">
                      This pitch hasn't set up its payment number yet. Contact the Pitch Manager, or reserve and pay at the pitch.
                    </p>
                    {allowUnpaidReservations && (
                      hasOpenUnpaidHold ? (
                        <p className="text-xs text-amber-300 leading-relaxed font-medium">
                          You already have an open unpaid reservation. Secure it with a deposit or cancel it to reserve another.{" "}
                          <Link to="/bookings" className="underline font-bold text-amber-200 hover:text-white">
                            View bookings
                          </Link>
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedTier('TENTATIVE')}
                          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer shadow-md inline-flex items-center gap-2"
                        >
                          Reserve and pay at the pitch
                        </button>
                      )
                    )}
                  </div>
                </div>
              ) : (
                /* GUARANTEED INSTANT (FULL OR DEPOSIT) PAYMENT VIEW */
                <div className="space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-text-primary font-bold">Select Payment Method</h3>
                    <span className="text-[11px] font-bold text-primary-lime">
                      {selectedTier === 'DEPOSIT' ? `Deposit (${depositPercentage}%)` : 'Full Payment'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ type: "spring", stiffness: 400, damping: 25 }}
                      onClick={() => setPaymentMethod(PaymentMethod.MTN)}
                      className={`flex flex-col items-center justify-center p-3 rounded-[16px] gap-2 transition-all border cursor-pointer ${paymentMethod === PaymentMethod.MTN ? 'bg-primary-lime/10 border-primary-lime text-primary-lime' : 'bg-surface-card border-border-subtle text-text-primary hover:bg-surface-raised'}`}
                    >
                      <div className="w-8 h-8 rounded-full bg-[#FFCC00] flex items-center justify-center text-black font-black text-[10px]">MTN</div>
                      <span className="text-xs font-bold uppercase tracking-wider">MoMo</span>
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ type: "spring", stiffness: 400, damping: 25 }}
                      onClick={() => setPaymentMethod(PaymentMethod.AIRTEL)}
                      className={`flex flex-col items-center justify-center p-3 rounded-[16px] gap-2 transition-all border cursor-pointer ${paymentMethod === PaymentMethod.AIRTEL ? 'bg-primary-lime/10 border-primary-lime text-primary-lime' : 'bg-surface-card border-border-subtle text-text-primary hover:bg-surface-raised'}`}
                    >
                      <div className="w-8 h-8 rounded-full bg-[#FF0000] flex items-center justify-center text-white font-black text-[10px]">AIR</div>
                      <span className="text-xs font-bold uppercase tracking-wider">Money</span>
                    </motion.button>
                  </div>

                  {(paymentMethod === PaymentMethod.MTN || paymentMethod === PaymentMethod.AIRTEL) && (
                    <div className="bg-surface-card rounded-[20px] p-5 border border-border-subtle space-y-4">
                      <div className="space-y-1">
                        <h4 className="text-text-primary font-bold text-sm">
                          {selectedTier === 'DEPOSIT' ? 'Deposit Payment Instructions' : 'Full Payment Instructions'}
                        </h4>
                        <p className="text-text-secondary text-xs leading-relaxed">
                          1. Dial <strong className="text-text-primary">{paymentMethod === PaymentMethod.MTN ? '*165#' : '*185#'}</strong><br/>
                          2. Send UGX <strong className="text-primary-lime font-black">
                            {(selectedTier === 'DEPOSIT' ? depositAmount + PLATFORM_FEE_UGX : basePitchTotal + PLATFORM_FEE_UGX).toLocaleString()}
                          </strong> to <strong className="text-text-primary">{pitchPaymentPhone}</strong> ({turf.name})<br/>
                          3. Enter transaction reference or screenshot the confirmation SMS
                        </p>
                      </div>

                      {/* Transaction Reference Input */}
                      <div className="pt-2 border-t border-border-subtle">
                        <label className="text-xs font-bold text-text-primary block mb-1">
                          Mobile Money Transaction Reference (Optional if screenshot uploaded)
                        </label>
                        <input
                          type="text"
                          value={transactionRef}
                          onChange={(e) => setTransactionRef(e.target.value)}
                          placeholder="e.g. 248910284 or MTN-TXN-..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-border-subtle text-text-primary placeholder:text-text-disabled text-base min-h-11 font-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-lime focus:border-primary-lime transition-all"
                        />
                        <p className="text-[11px] text-text-secondary mt-1">
                          6 to 25 characters, as on your MoMo message
                        </p>
                      </div>

                      {/* Virtual Receipt Upload */}
                      <div className="pt-2 border-t border-border-subtle">
                        <h4 className="text-text-primary font-bold text-sm mb-1.5">Upload Virtual Receipt / Payment Screenshot</h4>
                        <p className="text-[11px] text-text-secondary mb-3">
                          Upload screenshot of the confirmation SMS or payment receipt to guarantee instant slot verification.
                        </p>
                        <label className="block">
                          <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp" onChange={handleProofUpload} disabled={uploadingProof} />
                          <div className="w-full h-28 rounded-xl border-2 border-dashed border-border-prominent hover:border-primary-lime hover:bg-primary-lime/5 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer relative overflow-hidden group">
                            {uploadingProof ? (
                              <div className="flex flex-col items-center gap-1.5 text-primary-lime w-full px-6">
                                <Loader2 size={24} className="animate-spin" />
                                <span className="text-xs font-bold uppercase tracking-wider">Uploading receipt... {proofUploadProgress}%</span>
                                <div className="w-full max-w-xs bg-surface-raised h-1.5 rounded-full overflow-hidden border border-border-subtle mt-0.5">
                                  <div
                                    className="bg-primary-lime h-full transition-all duration-200"
                                    style={{ width: `${proofUploadProgress}%` }}
                                  />
                                </div>
                              </div>
                            ) : proofUrl ? (
                              <div className="flex flex-col items-center gap-1.5 text-primary-lime bg-primary-lime/10 w-full h-full justify-center p-2">
                                <CheckCircle2 size={26} />
                                <span className="text-xs font-bold truncate max-w-[85%] px-4">{proofFileName || "Receipt Uploaded"}</span>
                                <span className="text-[10px] text-text-secondary underline">Click to change screenshot</span>
                              </div>
                            ) : (
                              <>
                                <div className="w-10 h-10 rounded-full bg-surface-raised flex items-center justify-center text-text-secondary group-hover:text-primary-lime group-hover:bg-primary-lime/20 transition-all">
                                  <UploadCloud size={20} />
                                </div>
                                <span className="text-text-secondary text-[11px] font-bold group-hover:text-text-primary transition-colors">
                                  Select receipt screenshot (JPG, PNG)
                                </span>
                              </>
                            )}
                          </div>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

      </motion.div>

      {/* Viewport-pinned bottom action bar portaled outside transformed/animated ancestors */}
      {typeof document !== "undefined" &&
        (bookingStep === 1 ||
          bookingStep === 2 ||
          (bookingStep === 3 && (selectedTier === "TENTATIVE" || Boolean(pitchPaymentPhone)))) &&
        createPortal(
          <div
            className="fixed bottom-0 inset-x-0 bg-app-base/95 backdrop-blur-md border-t border-border-subtle z-40"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            <div className={`mx-auto px-4 py-3 ${bookingStep === 2 ? "max-w-4xl" : "max-w-2xl"}`}>
              {bookingStep === 1 && (
                <div className="space-y-2">
                  {selectedTimes.length > 0 && (
                    <div className="flex items-center justify-between gap-2 text-xs px-0.5 tabular-nums">
                      <span className="font-semibold text-text-secondary truncate">
                        {selectedDateMeta?.isToday ? "Today" : `${selectedDateMeta?.dayName}, ${selectedDateMeta?.monthStr} ${selectedDateMeta?.dayNum}`} · {selectedRangeLabel} ({selectedTimes.length} {selectedTimes.length === 1 ? "hr" : "hrs"})
                      </span>
                      {hasValidPrice && (
                        <span className="font-extrabold text-text-primary shrink-0">
                          UGX {basePitchTotal.toLocaleString()}
                        </span>
                      )}
                    </div>
                  )}
                  <motion.button
                    type="button"
                    whileHover={selectedTimes.length > 0 && !ownOpenReservationForSelectedSlot ? { scale: 1.005 } : undefined}
                    whileTap={selectedTimes.length > 0 && !ownOpenReservationForSelectedSlot ? { scale: 0.99 } : undefined}
                    transition={{ type: "spring", stiffness: 400, damping: 25 }}
                    disabled={!hasValidPrice || selectedTimes.length === 0 || Boolean(ownOpenReservationForSelectedSlot)}
                    onClick={() => {
                      if (ownOpenReservationForSelectedSlot) {
                        setErrorMsg("This is your reservation. Secure it from My Bookings.");
                        return;
                      }
                      handleNextStep(2);
                    }}
                    className="w-full h-12 bg-cta-bg hover:bg-cta-bg-hover disabled:opacity-50 text-cta-text rounded-xl flex items-center justify-center transition-colors shadow-sm font-bold tracking-tight cursor-pointer"
                  >
                    {selectedTimes.length === 0
                      ? "Select a time slot"
                      : `Continue (${selectedTimes.length} ${selectedTimes.length === 1 ? "slot" : "slots"})`}
                  </motion.button>
                  {!hasValidPrice && (
                    <p className="text-xs text-red-500 dark:text-red-400 text-center font-bold">
                      This pitch does not have pricing configured yet. Please contact the Pitch Manager.
                    </p>
                  )}
                </div>
              )}

              {bookingStep === 2 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="flex items-baseline justify-between sm:flex-col sm:items-start gap-2 px-0.5">
                    <span className="text-xs font-medium text-text-secondary">
                      {selectedTier === 'TENTATIVE'
                        ? "Pay at pitch · Due now"
                        : selectedTier === 'DEPOSIT'
                          ? "Deposit due now"
                          : "Full payment due now"}
                    </span>
                    <span
                      className={`text-base sm:text-lg font-black font-display tabular-nums whitespace-nowrap ${
                        selectedTier === 'TENTATIVE'
                          ? "text-amber-800 dark:text-amber-300"
                          : "text-text-primary"
                      }`}
                    >
                      UGX{" "}
                      {selectedTier === 'TENTATIVE'
                        ? "0"
                        : selectedTier === 'DEPOSIT'
                          ? (depositAmount + PLATFORM_FEE_UGX).toLocaleString()
                          : (basePitchTotal + PLATFORM_FEE_UGX).toLocaleString()}
                    </span>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={!ownOpenReservationForSelectedSlot ? { scale: 1.005 } : undefined}
                    whileTap={!ownOpenReservationForSelectedSlot ? { scale: 0.99 } : undefined}
                    transition={{ type: "spring", stiffness: 400, damping: 25 }}
                    disabled={!hasValidPrice || Boolean(ownOpenReservationForSelectedSlot)}
                    onClick={() => {
                      if (ownOpenReservationForSelectedSlot) {
                        setErrorMsg("This is your reservation. Secure it from My Bookings.");
                        return;
                      }
                      handleNextStep(3);
                    }}
                    className={`w-full sm:w-auto sm:min-w-[240px] h-12 px-6 rounded-xl flex items-center justify-center gap-2 transition-colors font-bold text-sm tracking-tight cursor-pointer disabled:opacity-50 shadow-sm whitespace-nowrap ${
                      selectedTier === 'TENTATIVE'
                        ? "bg-amber-500 hover:bg-amber-600 text-slate-950"
                        : "bg-cta-bg hover:bg-cta-bg-hover text-cta-text"
                    }`}
                  >
                    <span>
                      {selectedTier === 'TENTATIVE'
                        ? "Review reservation"
                        : selectedTier === 'DEPOSIT'
                          ? "Continue to Deposit"
                          : "Continue to Payment"}
                    </span>
                    <ArrowRight size={16} />
                  </motion.button>
                  {!hasValidPrice && (
                    <p className="text-xs text-red-500 dark:text-red-400 text-center font-bold sm:hidden">
                      This pitch does not have pricing configured yet. Please contact the Pitch Manager.
                    </p>
                  )}
                </div>
              )}

              {bookingStep === 3 && selectedTier === 'TENTATIVE' && (
                <>
                  <motion.button
                    type="button"
                    whileHover={!isSubmitting ? { scale: 1.01, boxShadow: "0 0 25px rgba(245,158,11,0.3)" } : undefined}
                    whileTap={!isSubmitting ? { scale: 0.98 } : undefined}
                    transition={{ type: "spring", stiffness: 400, damping: 25 }}
                    disabled={!hasValidPrice || isSubmitting}
                    onClick={handleBookingSubmit}
                    className="w-full h-14 bg-amber-500 hover:bg-amber-400 text-black font-extrabold rounded-xl flex items-center justify-center transition-all shadow-[0_0_20px_rgba(245,158,11,0.25)] tracking-wide active:scale-[0.98] cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? <><Loader2 size={18} className="animate-spin mr-2" /> Reserving slot...</> : 'Reserve slot (pay at the pitch)'}
                  </motion.button>
                  {!hasValidPrice && (
                    <p className="text-xs text-red-400 text-center font-bold mt-2">
                      This pitch does not have pricing configured yet. Please contact the Pitch Manager.
                    </p>
                  )}
                </>
              )}

              {bookingStep === 3 && selectedTier !== 'TENTATIVE' && Boolean(pitchPaymentPhone) && (
                <>
                  <p className="text-[11px] text-text-secondary text-center mb-2 font-medium">
                    Your slot is confirmed once the Pitch Manager verifies your payment. If it is not confirmed 1 hour before kickoff, the booking is cancelled automatically.
                  </p>
                  <motion.button
                    type="button"
                    whileHover={!isSubmitting && (proofUrl || isValidTransactionRef(transactionRef)) && pitchPaymentPhone ? { scale: 1.01, boxShadow: "0 0 25px rgba(168,255,0,0.3)" } : undefined}
                    whileTap={!isSubmitting && (proofUrl || isValidTransactionRef(transactionRef)) && pitchPaymentPhone ? { scale: 0.98 } : undefined}
                    transition={{ type: "spring", stiffness: 400, damping: 25 }}
                    disabled={!hasValidPrice || isSubmitting || (!proofUrl && !isValidTransactionRef(transactionRef)) || !pitchPaymentPhone}
                    onClick={handleBookingSubmit}
                    className="w-full h-14 bg-primary-lime hover:bg-[#96E600] disabled:opacity-50 disabled:hover:bg-primary-lime text-accent-text rounded-xl flex items-center justify-center transition-all shadow-[0_0_20px_rgba(168,255,0,0.2)] disabled:shadow-none font-bold tracking-wide active:scale-[0.98] cursor-pointer"
                  >
                    {isSubmitting ? (
                      <><Loader2 size={18} className="animate-spin mr-2" /> Securing Pitch...</>
                    ) : selectedTier === 'DEPOSIT' ? (
                      'Confirm Deposit & Secure Slot'
                    ) : (
                      'Confirm Full Payment & Secure Slot'
                    )}
                  </motion.button>
                  {!hasValidPrice && (
                    <p className="text-xs text-red-400 text-center font-bold mt-2">
                      This pitch does not have pricing configured yet. Please contact the Pitch Manager.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </Layout>
  );
};
