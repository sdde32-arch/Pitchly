import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronRight, Compass, X } from "lucide-react";
import { useUser } from "../../context/UserContext";
import { useInteractiveWalkthrough } from "../../context/InteractiveWalkthroughContext";
import { Booking, Pitch } from "../../types/firebase";
import { BookingStatus } from "../../types";

interface OwnerSetupChecklistProps {
  pitches: Pitch[];
  bookings: Booking[];
  loading?: boolean;
}

const CONFIRMED_STATUSES = new Set<string>([
  BookingStatus.CONFIRMED,
  BookingStatus.DEPOSIT_PAID,
  BookingStatus.COMPLETED,
  BookingStatus.CHECKED_IN,
]);

export const OwnerSetupChecklist: React.FC<OwnerSetupChecklistProps> = ({
  pitches,
  bookings,
  loading = false,
}) => {
  const { user, userProfile, isOwner, isAdmin, updateProfile } = useUser();
  const { startInteractiveTour } = useInteractiveWalkthrough();
  const navigate = useNavigate();
  const [dismissedInSession, setDismissedInSession] = useState(false);

  const hasPitch = pitches.length > 0;
  const hasApprovedPitch = useMemo(
    () =>
      pitches.some((p) => {
        const s = String(p.status || "").toLowerCase();
        return s === "active" || s === "approved";
      }),
    [pitches]
  );

  const hasChangesRequested = useMemo(
    () =>
      !hasApprovedPitch &&
      pitches.some((p) => {
        const s = String(p.status || "").toLowerCase();
        return s === "changes_requested" || s === "rejected";
      }),
    [pitches, hasApprovedPitch]
  );

  const hasConfirmedOrToured = useMemo(() => {
    const hasConfirmedBooking = bookings.some((b) =>
      CONFIRMED_STATUSES.has(String(b.status || "").toUpperCase())
    );
    return (
      hasConfirmedBooking ||
      Boolean(userProfile?.onboarding?.ownerWalkthroughCompletedAt)
    );
  }, [bookings, userProfile?.onboarding?.ownerWalkthroughCompletedAt]);

  const isOwnerOnly = Boolean(user && userProfile && isOwner && !isAdmin);
  const isDismissed =
    dismissedInSession || Boolean(userProfile?.onboarding?.ownerChecklistDismissedAt);

  if (!isOwnerOnly || isDismissed || loading) {
    return null;
  }

  const completedCount =
    (hasPitch ? 1 : 0) + (hasApprovedPitch ? 1 : 0) + (hasConfirmedOrToured ? 1 : 0);

  if (completedCount >= 3) {
    return null;
  }

  const handleDismiss = async () => {
    setDismissedInSession(true);
    try {
      await updateProfile({
        onboarding: {
          ...userProfile?.onboarding,
          ownerChecklistDismissedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.warn("Failed to persist owner checklist dismissal:", err);
    }
  };

  const approvalDetail = hasApprovedPitch
    ? "Your pitch is verified and visible to Kampala players"
    : hasChangesRequested
    ? "Action required — open Facilities to review Pitchly's feedback"
    : hasPitch
    ? "Pending review — you will be notified as soon as it goes live"
    : "Pitchly verifies each pitch before opening it for bookings";

  const items = [
    {
      id: "owner-add-pitch",
      label: "Submit your first pitch",
      detail: "Add photos, Kampala map pin, UGX hourly rate, and direct MoMo number",
      done: hasPitch,
      onClick: () => navigate(hasPitch ? "/owner/pitches" : "/owner/add-pitch"),
    },
    {
      id: "owner-pitch-live",
      label: "Get verified & go live",
      detail: approvalDetail,
      done: hasApprovedPitch,
      onClick: () => navigate("/owner/pitches"),
    },
    {
      id: "owner-ready-today",
      label: "Learn the Operations Desk & MoMo confirmations",
      detail: "Take the 45-second tour or confirm your first player booking",
      done: hasConfirmedOrToured,
      onClick: () => startInteractiveTour("owner"),
    },
  ];

  const progressPct = Math.round((completedCount / 3) * 100);

  return (
    <section
      role="region"
      aria-label="Venue setup checklist"
      className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs text-text-tertiary font-medium tabular-nums">
            <span>Venue launchpad</span>
            <span aria-hidden="true">·</span>
            <span aria-live="polite" className="font-mono font-semibold text-text-primary">
              {completedCount} of 3 complete
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-text-primary font-display tracking-tight">
            Launch your pitch on Pitchly
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => startInteractiveTour("owner")}
            className="min-h-[44px] px-3.5 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-xs font-bold text-text-primary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            <Compass size={14} className="text-primary-lime" aria-hidden="true" />
            <span>Dashboard tour</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss setup checklist"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl hover:bg-surface-raised border border-transparent hover:border-border-subtle text-xs font-semibold text-text-secondary hover:text-text-primary inline-flex items-center justify-center shrink-0 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            <X size={16} aria-hidden="true" />
            <span className="sr-only">Dismiss</span>
          </button>
        </div>
      </div>

      {/* Progress Track */}
      <div
        className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden"
        role="progressbar"
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Venue setup progress"
      >
        <div
          className="h-full bg-primary-lime transition-transform duration-300 origin-left motion-reduce:transition-none"
          style={{ transform: `scaleX(${Math.max(0.06, completedCount / 3)})` }}
        />
      </div>

      {/* Steps */}
      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-raised overflow-hidden">
        {items.map((item, idx) => {
          const isNextStep = !item.done && items.slice(0, idx).every((prev) => prev.done);
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="w-full min-h-[56px] px-4 py-3 hover:bg-surface-card/70 flex items-center justify-between gap-3 text-left transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-lime"
            >
              <div className="flex items-start gap-3 min-w-0">
                {item.done ? (
                  <span
                    aria-hidden="true"
                    className="w-6 h-6 rounded-full bg-status-success-tint text-status-success border border-status-success/30 flex items-center justify-center shrink-0 mt-0.5"
                  >
                    <Check size={13} strokeWidth={3} />
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 mt-0.5 ${
                      isNextStep
                        ? "bg-cta-bg text-cta-text"
                        : "border border-border-prominent bg-surface-card text-text-secondary"
                    }`}
                  >
                    {idx + 1}
                  </span>
                )}
                <div className="min-w-0">
                  <p
                    className={`text-xs sm:text-sm font-bold leading-snug ${
                      item.done ? "text-text-tertiary line-through" : "text-text-primary"
                    }`}
                  >
                    {item.label}
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5 leading-snug">
                    {item.detail}
                  </p>
                </div>
              </div>
              <ChevronRight size={16} className="text-text-tertiary shrink-0" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default OwnerSetupChecklist;
