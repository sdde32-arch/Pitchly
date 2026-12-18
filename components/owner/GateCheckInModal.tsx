import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { Booking } from "../../types/firebase";
import { BookingStatus } from "../../types";
import { bookingService } from "../../services/bookingService";
import { getBookingRefCode, parseMatchPassInput } from "../../utils/matchPass";

interface GateCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookings: Booking[];
  ownerId: string;
  onCheckedIn?: (booking: Booking) => void;
}

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

export const GateCheckInModal: React.FC<GateCheckInModalProps> = ({
  isOpen,
  onClose,
  bookings,
  ownerId,
  onCheckedIn,
}) => {
  const [queryText, setQueryText] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerStatus, setScannerStatus] = useState<string>("");
  const [checkingIn, setCheckingIn] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScannerActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setQueryText("");
      setSelectedId(null);
      setScannerStatus("");
      setFeedback(null);
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const matchedBooking = useMemo(() => {
    if (selectedId) {
      const exact = bookings.find((b) => b.id === selectedId);
      if (exact) return exact;
    }
    const parsed = parseMatchPassInput(queryText);
    if (!parsed.raw) return null;

    const cleanBookingId = parsed.bookingId?.toLowerCase();
    const cleanRef = parsed.refCode?.toUpperCase();

    return (
      bookings.find((b) => {
        const bId = String(b.id || "").toLowerCase();
        const bRef = getBookingRefCode(b);
        if (cleanBookingId && bId === cleanBookingId) return true;
        if (cleanRef && bRef === cleanRef) return true;
        if (cleanRef && cleanRef.length >= 6 && (bRef.endsWith(cleanRef) || bId.toUpperCase().endsWith(cleanRef))) return true;
        return false;
      }) || null
    );
  }, [bookings, queryText, selectedId]);

  const todayISO = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, []);

  const todaysPasses = useMemo(() => {
    return bookings
      .filter((b) => {
        if (b.date !== todayISO) return false;
        const st = String(b.status || "").toUpperCase();
        return (
          st === BookingStatus.CONFIRMED ||
          st === BookingStatus.DEPOSIT_PAID ||
          st === BookingStatus.CHECKED_IN
        );
      })
      .sort((a, b) => String(a.timeSlot || a.time || "").localeCompare(String(b.timeSlot || b.time || "")));
  }, [bookings, todayISO]);

  const startCamera = async () => {
    setFeedback(null);
    setScannerStatus("");

    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setScannerStatus(
        "Live QR camera scanning is not supported on this browser. Type or paste the player's #REF code below."
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerStatus(
        "Camera access is unavailable on this device. Enter the player's #REF code below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setScannerActive(true);
      setScannerStatus("Point camera at the player's Match Pass QR code");

      // Wait a tick for video element to mount
      requestAnimationFrame(async () => {
        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        try {
          await videoEl.play();
        } catch {
          // Autoplay might be blocked until user gesture; stream is still active
        }

        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
        let scanning = true;

        const tick = async () => {
          if (!scanning || !videoRef.current || !streamRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const codes = await detector.detect(videoRef.current);
              const hit = codes.find((c) => c.rawValue)?.rawValue;
              if (hit) {
                scanning = false;
                setQueryText(hit);
                setSelectedId(null);
                setScannerStatus("Match Pass scanned.");
                stopCamera();
                return;
              }
            } catch {
              // Ignore single-frame detection errors
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      stopCamera();
      setScannerStatus(
        "Camera permission was blocked or unavailable. Enter the #REF code manually below."
      );
    }
  };

  const handleConfirmCheckIn = async () => {
    if (!matchedBooking || checkingIn) return;
    setCheckingIn(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      await bookingService.update(matchedBooking.id, {
        status: BookingStatus.CHECKED_IN,
        checkedInAt: now,
        checkedInBy: ownerId,
        updatedAt: now,
      });
      setFeedback({
        type: "success",
        text: `${matchedBooking.userName || matchedBooking.playerName || "Player"} checked in successfully.`,
      });
      onCheckedIn?.({
        ...matchedBooking,
        status: BookingStatus.CHECKED_IN,
        checkedInAt: now,
        checkedInBy: ownerId,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not complete check-in. Please try again.",
      });
    } finally {
      setCheckingIn(false);
    }
  };

  if (!isOpen) return null;

  const statusUpper = String(matchedBooking?.status || "").toUpperCase();
  const isAlreadyCheckedIn = statusUpper === BookingStatus.CHECKED_IN;
  const canCheckIn =
    statusUpper === BookingStatus.CONFIRMED || statusUpper === BookingStatus.DEPOSIT_PAID;
  const totalAmount = Number(matchedBooking?.totalPrice || matchedBooking?.price || 0);
  const depositPaid = Number(matchedBooking?.depositAmount || 0);
  const balanceDue =
    matchedBooking?.balanceDue !== undefined && matchedBooking?.balanceDue !== null
      ? Math.max(0, Number(matchedBooking.balanceDue))
      : statusUpper === BookingStatus.DEPOSIT_PAID
      ? Math.max(0, totalAmount - depositPaid)
      : matchedBooking?.bookingTier === "TENTATIVE"
      ? totalAmount
      : 0;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gate Check-In"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-surface-card border border-border-subtle rounded-2xl shadow-2xl p-5 space-y-4 text-text-primary"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-border-subtle">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-lime/15 border border-primary-lime/30 text-primary-lime flex items-center justify-center shrink-0">
              <QrCode size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-text-primary leading-tight">
                Gate Check-In
              </h2>
              <p className="text-xs text-text-secondary">
                Scan a player's Match Pass QR or enter their #REF code
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gate Check-In"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-surface-raised hover:bg-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Camera Scanner Area */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            {!scannerActive ? (
              <button
                type="button"
                onClick={startCamera}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Camera size={17} />
                <span>Scan Match Pass QR</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-surface-raised border border-border-subtle text-text-primary text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CameraOff size={17} />
                <span>Stop Camera</span>
              </button>
            )}
          </div>

          {scannerActive && (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] border border-primary-lime/40">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 rounded-2xl border-2 border-primary-lime shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
              </div>
            </div>
          )}

          {scannerStatus && (
            <p className="text-xs text-text-secondary bg-surface-raised border border-border-subtle rounded-xl px-3 py-2">
              {scannerStatus}
            </p>
          )}
        </div>

        {/* Manual Lookup Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-text-secondary block">
            Or enter booking reference code
          </label>
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none"
            />
            <input
              type="text"
              value={queryText}
              onChange={(e) => {
                setQueryText(e.target.value);
                setSelectedId(null);
                setFeedback(null);
              }}
              placeholder="e.g. #A1B2C3D4 or booking ID"
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-surface-raised border border-border-subtle text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary-lime font-mono"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => {
                  setQueryText("");
                  setSelectedId(null);
                  setFeedback(null);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-tertiary hover:text-text-primary cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Feedback banner */}
        {feedback && (
          <div
            role="status"
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 border ${
              feedback.type === "success"
                ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[#15803D] dark:text-[#4ADE80]"
                : "bg-[#EF4444]/15 border-[#EF4444]/35 text-[#EF4444]"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 size={16} className="shrink-0" />
            ) : (
              <AlertCircle size={16} className="shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Match Result Card */}
        {matchedBooking ? (
          <div className="rounded-2xl bg-surface-raised border border-border-subtle p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-text-primary truncate">
                  {matchedBooking.userName || matchedBooking.playerName || "Guest Player"}
                </p>
                <p className="text-xs text-text-secondary truncate">
                  {matchedBooking.pitchName || matchedBooking.turfName || "Pitch"} ·{" "}
                  {matchedBooking.date} ·{" "}
                  {matchedBooking.timeSlot || matchedBooking.time || matchedBooking.slots?.[0]}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${
                  isAlreadyCheckedIn
                    ? "bg-[#22C55E]/15 text-[#15803D] dark:text-[#4ADE80] border-[#22C55E]/35"
                    : canCheckIn
                    ? "bg-primary-lime/15 text-primary-lime border-primary-lime/35"
                    : "bg-amber-500/15 text-amber-500 border-amber-500/35"
                }`}
              >
                {isAlreadyCheckedIn
                  ? "Checked In"
                  : canCheckIn
                  ? "Valid Pass"
                  : statusUpper.replace(/_/g, " ")}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-border-subtle">
              <div>
                <span className="text-text-tertiary block text-[11px]">Reference</span>
                <span className="font-mono font-bold text-text-primary">
                  #{getBookingRefCode(matchedBooking)}
                </span>
              </div>
              <div>
                <span className="text-text-tertiary block text-[11px]">Total Fee</span>
                <span className="font-bold text-text-primary">
                  UGX {totalAmount.toLocaleString()}
                </span>
              </div>
            </div>

            {balanceDue > 0 && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-600 dark:text-amber-300">
                  Collect balance at gate
                </span>
                <span className="font-mono font-extrabold text-amber-700 dark:text-amber-200">
                  UGX {balanceDue.toLocaleString()}
                </span>
              </div>
            )}

            {isAlreadyCheckedIn ? (
              <div className="rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/30 px-3 py-2 text-xs text-text-secondary flex items-center gap-2">
                <CheckCircle2 size={15} className="text-[#22C55E] shrink-0" />
                <span>
                  Checked in
                  {matchedBooking.checkedInAt
                    ? ` at ${new Date(matchedBooking.checkedInAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                  .
                </span>
              </div>
            ) : canCheckIn ? (
              <button
                type="button"
                disabled={checkingIn}
                onClick={handleConfirmCheckIn}
                className="w-full min-h-[46px] rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                {checkingIn ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <UserCheck size={17} />
                )}
                <span>{checkingIn ? "Checking In..." : "Mark Checked In"}</span>
              </button>
            ) : (
              <div className="rounded-xl bg-surface-card border border-border-subtle px-3 py-2 text-xs text-text-secondary flex items-center gap-2">
                <Clock size={15} className="text-amber-500 shrink-0" />
                <span>
                  This booking is not confirmed yet. Confirm payment on the Operations Desk before
                  checking the player in.
                </span>
              </div>
            )}
          </div>
        ) : queryText.trim().length > 0 ? (
          <div className="rounded-xl bg-surface-raised border border-border-subtle p-4 text-center space-y-1">
            <p className="text-sm font-bold text-text-primary">No matching booking found</p>
            <p className="text-xs text-text-secondary">
              Double-check the #REF code or verify this pass belongs to one of your pitches.
            </p>
          </div>
        ) : null}

        {/* Today's Confirmed Passes Quick List */}
        <div className="pt-2 border-t border-border-subtle space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold text-text-secondary uppercase tracking-wider">
              Today's Confirmed Passes ({todaysPasses.length})
            </p>
          </div>

          {todaysPasses.length === 0 ? (
            <p className="text-xs text-text-tertiary py-2">
              No confirmed matches scheduled for today yet.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {todaysPasses.map((b) => {
                const ref = getBookingRefCode(b);
                const checked = String(b.status).toUpperCase() === BookingStatus.CHECKED_IN;
                const isSelected = matchedBooking?.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(b.id);
                      setQueryText(`#${ref}`);
                      setFeedback(null);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary-lime/10 border-primary-lime/40"
                        : "bg-surface-raised border-border-subtle hover:border-border-prominent"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-primary truncate">
                        {b.userName || b.playerName || "Player"} ·{" "}
                        {b.timeSlot || b.time || b.slots?.[0]}
                      </p>
                      <p className="text-[11px] text-text-secondary truncate">
                        {b.pitchName || b.turfName} · <span className="font-mono">#{ref}</span>
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                        checked
                          ? "bg-[#22C55E]/15 text-[#15803D] dark:text-[#4ADE80]"
                          : "bg-surface-card text-text-secondary border border-border-subtle"
                      }`}
                    >
                      {checked ? "Checked In" : "Select"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
