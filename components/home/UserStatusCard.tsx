import React, { useMemo, useState } from "react";
import {
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  CreditCard,
  LogIn,
  MapPin,
  Navigation,
  RotateCcw,
  Ticket,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Notification } from "../../types/firebase";
import {
  UserBookingRecord,
  useUserBookingStatus,
} from "../../hooks/useUserBookingStatus";
import { Skeleton } from "../ui/Skeleton";

interface UserStatusCardProps {
  selectedDate: string;
  availablePitchesCount: number;
  loadingPitches: boolean;
  isPreciseLocation: boolean;
  onRequestLocation: () => void;
  onExplorePitches: () => void;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function formatShortDate(isoDate?: string): string {
  if (!isoDate) return "Date TBD";
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const [year, month, day] = parts;
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / ONE_DAY_MS);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";
  return target.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatTimeDisplay(booking: UserBookingRecord): string {
  if (Array.isArray(booking.slots) && booking.slots.length > 1) {
    return `${booking.slots[0]} (${booking.slots.length}h)`;
  }
  return booking.timeSlot || booking.time || booking.slots?.[0] || "Time TBD";
}

function formatRelativeKickoff(kickoffMs: number, nowMs: number): string {
  if (!Number.isFinite(kickoffMs)) return "";
  const diffMs = kickoffMs - nowMs;
  if (diffMs <= 60_000) return "Starting soon";
  const totalMins = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days >= 1) {
    return hours > 0 ? `In ${days}d ${hours}h` : `In ${days}d`;
  }
  if (hours >= 1) {
    return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
  }
  return `In ${mins}m`;
}

function formatUgx(amount: number): string {
  return `UGX ${Math.round(amount).toLocaleString()}`;
}

function getRefundShortLabel(refundTone?: string): string | null {
  if (refundTone === "completed") return "Refunded";
  if (refundTone === "pending") return "Refund pending";
  if (refundTone === "action") return "Refund review";
  return null;
}

export const UserStatusCard: React.FC<UserStatusCardProps> = ({
  selectedDate,
  availablePitchesCount,
  loadingPitches,
  isPreciseLocation,
  onRequestLocation,
  onExplorePitches,
}) => {
  const navigate = useNavigate();
  const {
    userId,
    upcomingBookings,
    cancellationsAndRefunds,
    unreadNotifications,
    loading,
    nowMs,
    dismissAlert,
    markNotificationRead,
  } = useUserBookingStatus();

  const [showMoreUpcoming, setShowMoreUpcoming] = useState(false);

  const primaryUpcoming = upcomingBookings[0] || null;
  const secondaryUpcoming = upcomingBookings.slice(1, 4);
  const visibleCancellations = cancellationsAndRefunds.slice(0, 2);

  // Deduplicate unread notifications against already-displayed cancellation booking IDs
  const displayedNotifications = useMemo(() => {
    const shownBookingIds = new Set(
      visibleCancellations.map((item) => item.booking.id)
    );
    return unreadNotifications
      .filter((n) => !n.bookingId || !shownBookingIds.has(n.bookingId))
      .slice(0, 2);
  }, [unreadNotifications, visibleCancellations]);

  const hasAnyActivity =
    Boolean(primaryUpcoming) ||
    visibleCancellations.length > 0 ||
    displayedNotifications.length > 0;

  const handleOpenNotification = async (notif: Notification) => {
    await markNotificationRead(notif.id);
    if (notif.link) {
      navigate(notif.link);
      return;
    }
    if (notif.bookingId) {
      navigate(`/booking-confirmation/${notif.bookingId}`);
      return;
    }
    if (notif.pitchId) {
      navigate(`/turf/${notif.pitchId}`);
      return;
    }
    navigate("/bookings");
  };

  if (userId && loading) {
    return (
      <section
        id="home-user-status-card"
        aria-label="Booking and refund status loading"
        className="bg-surface-card border border-border-subtle rounded-[12px] px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-between gap-3"
      >
        <div className="space-y-1.5 flex-1">
          <Skeleton className="h-3 w-28 rounded-[6px]" />
          <Skeleton className="h-2.5 w-44 rounded-[6px]" />
        </div>
        <Skeleton className="h-7 w-20 rounded-[7px]" />
      </section>
    );
  }

  // Ultra-compact single-row card when there are no active bookings, cancellations, or alerts
  if (!hasAnyActivity) {
    return (
      <section
        id="home-user-status-card"
        aria-label="Your matchday status"
        className="bg-surface-card border border-border-subtle rounded-[12px] px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-between gap-2.5"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-xs font-bold tracking-tight text-text-primary shrink-0">
              {userId ? "Matchday Status" : "Track Your Matches"}
            </h2>
            <span className="text-[11px] font-medium text-text-tertiary tabular-nums truncate">
              {formatShortDate(selectedDate)}
              {!loadingPitches &&
                ` · ${availablePitchesCount} ${
                  availablePitchesCount === 1 ? "pitch" : "pitches"
                }`}
            </span>
          </div>
          <p className="text-[11px] text-text-secondary truncate">
            {userId
              ? "No upcoming bookings or cancellation updates."
              : "Sign in to view match passes, cutoffs, and refunds."}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isPreciseLocation && (
            <button
              type="button"
              onClick={onRequestLocation}
              className="h-7 px-2 rounded-[7px] border border-border-subtle hover:bg-surface-raised text-[11px] font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Enable GPS for nearby sorting"
            >
              <Navigation size={11} className="text-primary-lime shrink-0" />
              <span className="hidden sm:inline">GPS</span>
            </button>
          )}

          {userId ? (
            <button
              type="button"
              onClick={() => navigate("/bookings")}
              className="h-7 px-2.5 rounded-[7px] bg-surface-raised hover:bg-border-subtle border border-border-subtle text-[11px] font-semibold text-text-primary inline-flex items-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Bookings</span>
              <ChevronRight size={12} className="text-text-tertiary shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/auth")}
              className="h-7 px-2.5 rounded-[7px] bg-primary-lime hover:bg-primary-lime-hover text-accent-text text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn size={11} className="shrink-0" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      id="home-user-status-card"
      aria-label="Your bookings, cancellations, and refund status"
      className="bg-surface-card border border-border-subtle rounded-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden"
    >
      {/* Compact Header */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-border-subtle">
        <h2 className="text-xs font-bold tracking-tight text-text-primary truncate">
          Matchday Status
        </h2>

        <div className="flex items-center gap-2 shrink-0">
          {!isPreciseLocation && (
            <button
              type="button"
              onClick={onRequestLocation}
              className="text-[11px] font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Use GPS location"
            >
              <Navigation size={11} className="text-primary-lime shrink-0" />
              <span className="hidden sm:inline">GPS</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate("/bookings")}
            className="text-[11px] font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>My Bookings</span>
            <ChevronRight size={12} className="text-text-tertiary shrink-0" />
          </button>
        </div>
      </div>

      {/* Section 1: Compact Cancellation & Refund Rows */}
      {visibleCancellations.length > 0 && (
        <div className="divide-y divide-border-subtle bg-red-500/[0.025] dark:bg-red-500/[0.05]">
          {visibleCancellations.map((item) => {
            const { booking } = item;
            const pitchLabel = booking.pitchName || booking.turfName || "Pitch";
            const pitchId = booking.pitchId || booking.turfId;
            const isDanger = item.severity === "danger";
            const isInfo = item.severity === "info";
            const refundShort = getRefundShortLabel(item.refundTone);

            const dotClass = isInfo
              ? "bg-emerald-500"
              : isDanger
              ? "bg-red-500"
              : "bg-amber-500";

            const statusColorClass = isInfo
              ? "text-emerald-600 dark:text-primary-lime"
              : isDanger
              ? "text-red-600 dark:text-red-400"
              : "text-amber-600 dark:text-amber-400";

            const refundColorClass =
              item.refundTone === "completed"
                ? "text-emerald-600 dark:text-primary-lime"
                : "text-amber-600 dark:text-amber-400";

            return (
              <div key={item.alertKey} className="px-3.5 py-2.5 space-y-1.5">
                {/* Line 1: Status + Date | Top-right Dismiss */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider truncate ${statusColorClass}`}
                    >
                      {item.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-medium text-text-tertiary tabular-nums">
                      {formatShortDate(booking.date)}, {formatTimeDisplay(booking)}
                    </span>
                    {item.canDismiss && (
                      <button
                        type="button"
                        onClick={() => dismissAlert(item.alertKey)}
                        aria-label={`Dismiss ${item.title} notice for ${pitchLabel}`}
                        className="w-5 h-5 -mr-0.5 rounded-[5px] text-text-tertiary hover:text-text-primary hover:bg-surface-raised inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Line 2: Venue & Reason Left | Refund Amount & Status Right */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-bold text-text-primary leading-snug truncate">
                      {pitchLabel}
                    </h3>
                    <p className="text-[11px] text-text-secondary leading-snug line-clamp-1">
                      {item.reason}
                    </p>
                  </div>

                  {(item.paidAmount > 0 || refundShort) && (
                    <div className="text-right shrink-0">
                      {item.paidAmount > 0 && (
                        <p className="text-xs font-bold text-text-primary tabular-nums leading-snug">
                          {formatUgx(item.paidAmount)}
                        </p>
                      )}
                      {refundShort && (
                        <p className={`text-[10.5px] font-semibold leading-snug ${refundColorClass}`}>
                          {refundShort}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Line 3: Compact Action Bar */}
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (pitchId) {
                        navigate(`/turf/${pitchId}`);
                      } else {
                        onExplorePitches();
                      }
                    }}
                    className="h-7 px-2.5 rounded-[7px] bg-surface-card hover:bg-surface-raised border border-border-subtle text-[11px] font-semibold text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw size={11} className="shrink-0" />
                    <span>Rebook</span>
                  </button>

                  {(item.refundTone === "pending" || item.refundTone === "action") && (
                    <button
                      type="button"
                      onClick={() => navigate("/support")}
                      className="h-7 px-2.5 rounded-[7px] hover:bg-surface-raised border border-border-subtle text-[11px] font-semibold text-text-secondary hover:text-text-primary inline-flex items-center transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Refund Help
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate(`/booking-confirmation/${booking.id}`)}
                    className="ml-auto h-7 px-1 text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Details
                  </button>
                </div>
              </div>
            );
          })}

          {cancellationsAndRefunds.length > 2 && (
            <div className="px-3.5 py-1.5">
              <button
                type="button"
                onClick={() => navigate("/bookings")}
                className="text-[11px] font-semibold text-primary-lime hover:underline cursor-pointer"
              >
                View all {cancellationsAndRefunds.length} updates
              </button>
            </div>
          )}
        </div>
      )}

      {/* Section 2: Compact Next Upcoming Booking */}
      {primaryUpcoming && (
        <div
          className={`px-3.5 py-2.5 space-y-2 ${
            visibleCancellations.length > 0 ? "border-t border-border-subtle" : ""
          }`}
        >
          {(() => {
            const { booking } = primaryUpcoming;
            const pitchLabel = booking.pitchName || booking.turfName || "Booked Pitch";
            const relativeCountdown = formatRelativeKickoff(
              primaryUpcoming.kickoffMs,
              nowMs
            );
            const amountToShow =
              primaryUpcoming.balanceDue > 0
                ? primaryUpcoming.balanceDue
                : primaryUpcoming.totalAmount;
            const amountLabel =
              primaryUpcoming.balanceDue > 0 ? "Balance due" : "Total";

            const dotClass =
              primaryUpcoming.tone === "confirmed"
                ? "bg-emerald-500"
                : primaryUpcoming.tone === "hold"
                ? "bg-sky-500"
                : "bg-amber-500";

            const statusColorClass =
              primaryUpcoming.tone === "confirmed"
                ? "text-emerald-600 dark:text-primary-lime"
                : primaryUpcoming.tone === "hold"
                ? "text-sky-600 dark:text-sky-400"
                : "text-amber-600 dark:text-amber-400";

            const helperColorClass =
              primaryUpcoming.tone === "hold"
                ? "text-sky-700 dark:text-sky-400"
                : primaryUpcoming.tone === "warning"
                ? "text-amber-700 dark:text-amber-400"
                : "text-text-secondary";

            return (
              <>
                {/* Line 1: Status Left | Countdown Right */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider truncate ${statusColorClass}`}
                    >
                      {primaryUpcoming.statusLabel}
                    </span>
                  </div>

                  {relativeCountdown && (
                    <span className="text-[11px] font-bold text-text-primary tabular-nums shrink-0">
                      {relativeCountdown}
                    </span>
                  )}
                </div>

                {/* Line 2: Venue & Schedule Left | Amount Right */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-sm font-bold text-text-primary tracking-tight leading-snug truncate">
                      {pitchLabel}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-text-secondary">
                      <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                        <Calendar size={11} className="text-text-tertiary shrink-0" />
                        <span>
                          {formatShortDate(booking.date)}, {formatTimeDisplay(booking)}
                        </span>
                      </span>

                      {booking.location && (
                        <span className="inline-flex items-center gap-1 text-text-tertiary min-w-0">
                          <MapPin size={11} className="shrink-0" />
                          <span className="truncate max-w-[180px] sm:max-w-[240px]">
                            {booking.location}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {amountToShow > 0 && (
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-bold text-text-primary tabular-nums leading-snug">
                        {formatUgx(amountToShow)}
                      </p>
                      <p className="text-[10px] font-medium text-text-tertiary leading-snug">
                        {amountLabel}
                      </p>
                    </div>
                  )}
                </div>

                {/* Line 3: Helper Note + Compact Action Buttons Shared Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  {primaryUpcoming.helperNote ? (
                    <p
                      className={`text-[11px] font-medium flex items-center gap-1 min-w-0 ${helperColorClass}`}
                    >
                      <Clock size={11} className="shrink-0" />
                      <span className="truncate">{primaryUpcoming.helperNote}</span>
                    </p>
                  ) : (
                    <span className="hidden sm:block" />
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    {primaryUpcoming.needsPaymentAction ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/booking-confirmation/${booking.id}?openUpgrade=true`)
                          }
                          className="h-7 px-3 rounded-[7px] bg-primary-lime hover:bg-primary-lime-hover text-accent-text text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <CreditCard size={12} className="shrink-0" />
                          <span>Pay Now</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/booking-confirmation/${booking.id}`)}
                          className="h-7 px-2.5 rounded-[7px] bg-surface-raised hover:bg-border-subtle border border-border-subtle text-[11px] font-semibold text-text-primary inline-flex items-center transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Details
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(`/booking-confirmation/${booking.id}`)}
                        className="h-7 px-3 rounded-[7px] bg-primary-lime hover:bg-primary-lime-hover text-accent-text text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Ticket size={12} className="shrink-0" />
                        <span>View Pass</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}

          {/* Expandable Additional Upcoming Bookings */}
          {upcomingBookings.length > 1 && (
            <div className="pt-1.5 border-t border-border-subtle/70">
              <button
                type="button"
                onClick={() => setShowMoreUpcoming((prev) => !prev)}
                className="w-full py-0.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
              >
                <span className="tabular-nums">
                  +{upcomingBookings.length - 1} more upcoming{" "}
                  {upcomingBookings.length - 1 === 1 ? "booking" : "bookings"}
                </span>
                <span className="inline-flex items-center gap-0.5 text-primary-lime font-bold">
                  <span>{showMoreUpcoming ? "Hide" : "Show"}</span>
                  {showMoreUpcoming ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </span>
              </button>

              {showMoreUpcoming && (
                <div className="mt-1 divide-y divide-border-subtle/70">
                  {secondaryUpcoming.map((item) => {
                    const pitchLabel =
                      item.booking.pitchName || item.booking.turfName || "Booked Pitch";
                    const toneTextClass =
                      item.tone === "confirmed"
                        ? "text-emerald-600 dark:text-primary-lime"
                        : item.tone === "hold"
                        ? "text-sky-600 dark:text-sky-400"
                        : "text-amber-600 dark:text-amber-400";

                    return (
                      <button
                        key={item.booking.id}
                        type="button"
                        onClick={() =>
                          navigate(`/booking-confirmation/${item.booking.id}`)
                        }
                        className="w-full py-1.5 flex items-center justify-between gap-3 text-left hover:bg-surface-raised/60 rounded-[7px] px-2 -mx-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex items-center gap-2 text-[11px]">
                          <span className="font-bold text-text-primary truncate">
                            {pitchLabel}
                          </span>
                          <span className="text-text-secondary tabular-nums shrink-0">
                            {formatShortDate(item.booking.date)},{" "}
                            {formatTimeDisplay(item.booking)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`text-[10.5px] font-semibold ${toneTextClass}`}>
                            {item.statusLabel}
                          </span>
                          <ChevronRight size={12} className="text-text-tertiary shrink-0" />
                        </div>
                      </button>
                    );
                  })}
                  {upcomingBookings.length > 4 && (
                    <button
                      type="button"
                      onClick={() => navigate("/bookings")}
                      className="w-full pt-1.5 text-[11px] font-semibold text-primary-lime hover:underline text-left cursor-pointer"
                    >
                      View all {upcomingBookings.length} upcoming bookings
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Section 3: Compact Unread Notifications */}
      {displayedNotifications.length > 0 && (
        <div className="border-t border-border-subtle divide-y divide-border-subtle">
          {displayedNotifications.map((notif) => (
            <div
              key={notif.id}
              className="px-3.5 py-2 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => handleOpenNotification(notif)}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer group"
              >
                <Bell size={12} className="text-primary-lime shrink-0" />
                <p className="text-[11px] text-text-secondary truncate">
                  <strong className="font-semibold text-text-primary group-hover:text-primary-lime transition-colors">
                    {notif.title || "Update"}:
                  </strong>{" "}
                  {notif.body || notif.message}
                </p>
              </button>

              <button
                type="button"
                onClick={() => markNotificationRead(notif.id)}
                aria-label="Mark update as read"
                className="w-5 h-5 rounded-[5px] text-text-tertiary hover:text-text-primary hover:bg-surface-raised inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
