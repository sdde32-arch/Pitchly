import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { X, ChevronDown, HelpCircle, Compass, ArrowRight, BookOpen } from "lucide-react";
import { useInteractiveWalkthrough } from "../../context/InteractiveWalkthroughContext";
import { ROLE_GUIDE_CONTENT } from "./walkthroughSteps";

export const HowItWorksSheet: React.FC = () => {
  const { isSheetOpen, activeRole, closeWalkthrough, startInteractiveTour } =
    useInteractiveWalkthrough();
  const navigate = useNavigate();

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const content = ROLE_GUIDE_CONTENT[activeRole] || ROLE_GUIDE_CONTENT.player;

  // Focus management: move focus into sheet on open, restore to opener on close.
  useEffect(() => {
    if (isSheetOpen) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const timer = window.setTimeout(() => {
        if (closeButtonRef.current) {
          closeButtonRef.current.focus();
        } else {
          dialogRef.current?.focus();
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }

    if (openerRef.current && openerRef.current.isConnected) {
      openerRef.current.focus();
      openerRef.current = null;
    }
  }, [isSheetOpen]);

  // Body scroll lock while open, restored on close/unmount.
  useEffect(() => {
    if (!isSheetOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isSheetOpen]);

  // Escape key closes sheet; Tab stays inside dialog.
  useEffect(() => {
    if (!isSheetOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeWalkthrough();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSheetOpen, closeWalkthrough]);

  if (!isSheetOpen) return null;

  const handleGoToSupport = () => {
    closeWalkthrough();
    navigate("/support");
  };

  const handleGoToOwnerGuide = () => {
    closeWalkthrough();
    navigate("/owner?tab=Guide");
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-end justify-center lg:items-center lg:p-6 bg-black/65 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeWalkthrough();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-it-works-title"
        tabIndex={-1}
        className="w-full lg:max-w-xl max-h-[88vh] flex flex-col bg-surface-card text-text-primary border-t border-border-subtle lg:border rounded-t-3xl lg:rounded-2xl shadow-2xl overflow-hidden hiw-sheet-enter focus:outline-none"
      >
        {/* Mobile grab handle */}
        <div className="lg:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-border-prominent" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border-subtle shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 text-xs text-text-tertiary font-medium">
              <span>{content.roleLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Pitchly Kampala</span>
            </div>
            <h2
              id="how-it-works-title"
              className="text-lg sm:text-xl font-extrabold text-text-primary font-display tracking-tight"
            >
              How Pitchly works
            </h2>
            <p className="text-xs sm:text-[13px] text-text-secondary leading-relaxed">
              {content.subtitle}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeWalkthrough}
            aria-label="Close How Pitchly works"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary flex items-center justify-center shrink-0 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Interactive Spotlight Tour Launcher */}
          <div className="rounded-2xl bg-nav-bg text-nav-text border border-nav-border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs text-nav-text-muted font-medium">
                <span>Interactive walkthrough</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{content.tourDuration}</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-nav-text tracking-tight">
                {content.tourTitle}
              </h3>
              <p className="text-xs text-nav-text-muted leading-relaxed">
                {content.tourSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => startInteractiveTour(activeRole)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-brand-lime hover:bg-primary-lime-hover text-brand-ink text-xs font-extrabold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-lime"
            >
              <Compass size={15} aria-hidden="true" />
              <span>Start tour</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          {/* Numbered Steps */}
          <section aria-labelledby="how-it-works-steps-heading" className="space-y-3">
            <h3
              id="how-it-works-steps-heading"
              className="text-xs font-bold text-text-secondary tracking-tight"
            >
              Step-by-step overview
            </h3>
            <ol className="divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-surface-raised overflow-hidden">
              {content.cards.map((card, index) => (
                <li key={card.title} className="flex items-start gap-3.5 p-4">
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-lg bg-surface-card border border-border-subtle text-text-primary text-xs font-bold font-mono tabular-nums flex items-center justify-center shrink-0 mt-0.5"
                  >
                    0{index + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1 text-left">
                    <h4 className="text-sm font-bold text-text-primary leading-snug">
                      {card.title}
                    </h4>
                    <p className="text-xs font-medium text-text-tertiary leading-snug">
                      {card.summary}
                    </p>
                    <p className="text-xs sm:text-[13px] text-text-secondary leading-relaxed pt-0.5">
                      {card.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {activeRole === "owner" && (
            <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-surface-raised border border-border-subtle">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-text-primary">
                  Want deeper operational lessons?
                </p>
                <p className="text-xs text-text-secondary mt-0.5">
                  Explore all 8 bite-sized lessons inside the Manager Guide tab.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGoToOwnerGuide}
                className="min-h-[44px] px-3.5 rounded-xl bg-surface-card hover:bg-border-subtle border border-border-subtle text-text-primary text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
              >
                <BookOpen size={14} className="text-primary-lime" aria-hidden="true" />
                <span>Open Guide</span>
              </button>
            </div>
          )}

          {/* FAQ Accordions */}
          {content.faq.length > 0 && (
            <section aria-labelledby="how-it-works-faq-heading" className="space-y-2.5">
              <h3
                id="how-it-works-faq-heading"
                className="text-xs font-bold text-text-secondary tracking-tight"
              >
                Frequently asked questions
              </h3>
              <div className="divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-surface-raised overflow-hidden">
                {content.faq.map((item) => (
                  <details key={item.question} className="group">
                    <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center justify-between gap-3 px-4 py-3.5 min-h-[44px] text-xs sm:text-sm font-bold text-text-primary hover:bg-surface-card/70 transition-colors motion-reduce:transition-none">
                      <span>{item.question}</span>
                      <ChevronDown
                        size={16}
                        className="text-text-secondary shrink-0 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="px-4 pb-4 pt-1 text-xs sm:text-[13px] text-text-secondary leading-relaxed">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 pt-3 border-t border-border-subtle bg-surface-card shrink-0"
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
        >
          <button
            type="button"
            onClick={handleGoToSupport}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            <HelpCircle size={16} aria-hidden="true" />
            <span>Need help? Contact support</span>
          </button>
        </div>
      </div>

      <style>{`
        @keyframes hiwSlideUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .hiw-sheet-enter {
          animation: hiwSlideUp 0.2s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .hiw-sheet-enter {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
};

export default HowItWorksSheet;
