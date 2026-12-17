import React, { useState } from "react";
import { Compass, Info } from "lucide-react";
import { useUser } from "../../context/UserContext";
import { useInteractiveWalkthrough } from "../../context/InteractiveWalkthroughContext";

interface TipCardProps {
  tipId: string;
  title: string;
  children: React.ReactNode;
  audience?: "player" | "owner";
  showGuideLink?: boolean;
}

export const TipCard: React.FC<TipCardProps> = ({
  tipId,
  title,
  children,
  audience = "player",
  showGuideLink = true,
}) => {
  const { user, userProfile, isOwner, isAdmin, updateProfile } = useUser();
  const { openWalkthrough } = useInteractiveWalkthrough();
  const [dismissedInSession, setDismissedInSession] = useState(false);

  if (!user || !userProfile) return null;
  if (audience === "owner" && (!isOwner || isAdmin)) return null;
  if (dismissedInSession || userProfile.onboarding?.tipsSeen?.[tipId] === true) {
    return null;
  }

  const handleDismiss = async () => {
    setDismissedInSession(true);
    try {
      await updateProfile({
        onboarding: {
          ...userProfile.onboarding,
          tipsSeen: {
            ...userProfile.onboarding?.tipsSeen,
            [tipId]: true,
          },
        },
      });
    } catch (err) {
      console.warn(`Failed to save dismissed tip "${tipId}":`, err);
    }
  };

  return (
    <aside
      role="note"
      aria-label={title}
      className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 tip-card-fade"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1 text-left">
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-xl bg-surface-raised border border-border-subtle text-primary-lime flex items-center justify-center shrink-0 mt-0.5"
          >
            <Info size={17} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 text-xs text-text-tertiary font-medium">
              <span>Quick tip</span>
              <span aria-hidden="true">·</span>
              <span>{audience === "owner" ? "Venue operations" : "Booking guide"}</span>
            </div>
            <h3 className="text-sm font-bold text-text-primary tracking-tight leading-snug">
              {title}
            </h3>
            <div className="text-xs sm:text-[13px] text-text-secondary leading-relaxed max-w-prose">
              {children}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 pl-[50px] sm:pl-0 self-start sm:self-center">
          {showGuideLink && (
            <button
              type="button"
              onClick={() => openWalkthrough("sheet")}
              className="min-h-[44px] px-3.5 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
            >
              <Compass size={14} className="text-primary-lime" aria-hidden="true" />
              <span>Full guide</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-bold whitespace-nowrap shrink-0 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            Got it
          </button>
        </div>
      </div>

      <style>{`
        @keyframes tipCardFadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .tip-card-fade {
          animation: tipCardFadeIn 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .tip-card-fade {
            animation: none;
          }
        }
      `}</style>
    </aside>
  );
};

export default TipCard;
