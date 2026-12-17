import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Compass, X } from "lucide-react";
import { useInteractiveWalkthrough } from "../../context/InteractiveWalkthroughContext";
import { HowItWorksSheet } from "./HowItWorksSheet";

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CardDimensions {
  width: number;
  height: number;
}

type PlacementSide = "top" | "bottom" | "left" | "right";

const SPOTLIGHT_PADDING = 8;
const POPOVER_GAP = 14;
const VIEWPORT_MARGIN = 12;
const MIN_USABLE_CARD_HEIGHT = 188;

function findVisibleTarget(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    try {
      const elements = document.querySelectorAll<HTMLElement>(selector);
      for (const el of Array.from(elements)) {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        const isVisible =
          rect.width > 0 &&
          rect.height > 0 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          parseFloat(style.opacity || "1") > 0;
        if (isVisible) return el;
      }
    } catch {
      // Ignore invalid selector syntax
    }
  }
  return null;
}

function isFixedOrInsideFixed(el: HTMLElement): boolean {
  let node: HTMLElement | null = el;
  while (node && node !== document.body && node !== document.documentElement) {
    const pos = window.getComputedStyle(node).position;
    if (pos === "fixed" || pos === "sticky") return true;
    node = node.parentElement;
  }
  return false;
}

function scrollTargetIntoUpperZone(el: HTMLElement): void {
  if (isFixedOrInsideFixed(el)) return;

  const rect = el.getBoundingClientRect();
  const desiredTop = 80;
  const maxComfortBottom = Math.round(window.innerHeight * 0.46);
  const alreadyWellPositioned =
    rect.top >= 64 &&
    rect.top <= Math.round(window.innerHeight * 0.34) &&
    rect.bottom <= maxComfortBottom + 60;

  if (alreadyWellPositioned) return;

  const prefersReduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = prefersReduced ? "auto" : "smooth";

  const scrollContainer = document.getElementById("main-content-scroll");
  if (scrollContainer && scrollContainer.contains(el)) {
    const containerRect = scrollContainer.getBoundingClientRect();
    const targetScrollTop =
      scrollContainer.scrollTop + (rect.top - containerRect.top) - desiredTop;
    scrollContainer.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior,
    });
    return;
  }

  const targetWindowTop = window.scrollY + rect.top - desiredTop;
  window.scrollTo({
    top: Math.max(0, targetWindowTop),
    behavior,
  });
}

const SpotlightTourOverlay: React.FC = () => {
  const {
    isTourActive,
    currentStep,
    currentStepIndex,
    steps,
    nextStep,
    prevStep,
    goToStep,
    endTour,
    openWalkthrough,
  } = useInteractiveWalkthrough();

  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== "undefined" ? window.innerWidth : 1280,
    height: typeof window !== "undefined" ? window.innerHeight : 800,
  }));
  const [cardSize, setCardSize] = useState<CardDimensions>({
    width: 360,
    height: 250,
  });

  const cardRef = useRef<HTMLDivElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const hasScrolledForStepRef = useRef<string | null>(null);

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      if (!isTourActive || !currentStep) {
        setTargetRect(null);
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ width: vw, height: vh });

      const el = findVisibleTarget(currentStep.selectors);
      if (!el) {
        setTargetRect(null);
        return;
      }

      if (shouldScroll && hasScrolledForStepRef.current !== currentStep.id) {
        hasScrolledForStepRef.current = currentStep.id;
        scrollTargetIntoUpperZone(el);
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        setTargetRect(null);
        return;
      }

      const isMobileVw = vw < 640;
      const rawLeft = Math.max(8, rect.left - SPOTLIGHT_PADDING);
      const rawWidth = Math.min(
        rect.width + SPOTLIGHT_PADDING * 2,
        vw - rawLeft - 8
      );
      const rawTop = Math.max(8, rect.top - SPOTLIGHT_PADDING);
      const rawHeight = rect.height + SPOTLIGHT_PADDING * 2;

      // Cap cutout height on tall containers so the tour card always has an unobstructed zone
      const isWideTarget = rawWidth > vw * 0.52;
      const maxSpotlightHeight = isMobileVw
        ? Math.floor(vh * 0.38)
        : isWideTarget
        ? Math.floor(vh * 0.44)
        : vh - rawTop - 16;

      const clampedHeight = Math.min(
        rawHeight,
        Math.max(44, maxSpotlightHeight),
        Math.max(44, vh - rawTop - 12)
      );

      setTargetRect({
        top: rawTop,
        left: rawLeft,
        width: Math.max(36, rawWidth),
        height: Math.max(36, clampedHeight),
      });
    },
    [isTourActive, currentStep]
  );

  // Measure actual rendered coachmark card dimensions so placement never overflows or clips Next
  useLayoutEffect(() => {
    if (!isTourActive || !cardRef.current) return;
    const node = cardRef.current;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.width - rect.width) > 1 ||
          Math.abs(prev.height - rect.height) > 1
            ? { width: Math.ceil(rect.width), height: Math.ceil(rect.height) }
            : prev
        );
      }
    };

    updateSize();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateSize);
      ro.observe(node);
      return () => ro.disconnect();
    }
  }, [isTourActive, currentStep?.id, viewport.width, viewport.height]);

  // Locate target element when step changes, with short retry window for route/scroll settling
  useEffect(() => {
    if (!isTourActive || !currentStep) {
      hasScrolledForStepRef.current = null;
      return;
    }

    hasScrolledForStepRef.current = null;
    measureTarget(true);

    const retryDelays = [100, 260, 480, 820];
    const timers = retryDelays.map((delay) =>
      window.setTimeout(() => measureTarget(delay <= 260), delay)
    );

    const handleReposition = () => measureTarget(false);
    window.addEventListener("resize", handleReposition, { passive: true });
    window.addEventListener("scroll", handleReposition, {
      passive: true,
      capture: true,
    });

    const scrollContainer = document.getElementById("main-content-scroll");
    scrollContainer?.addEventListener("scroll", handleReposition, {
      passive: true,
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      scrollContainer?.removeEventListener("scroll", handleReposition);
    };
  }, [isTourActive, currentStep, measureTarget]);

  // Keyboard shortcuts & focus management
  useEffect(() => {
    if (!isTourActive) return;

    const focusTimer = window.setTimeout(() => {
      nextBtnRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        endTour(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nextStep();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevStep();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isTourActive, currentStepIndex, nextStep, prevStep, endTour]);

  if (!isTourActive || !currentStep) return null;

  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === steps.length - 1;
  const isMobile = viewport.width < 640;
  const progressPercent =
    ((currentStepIndex + 1) / Math.max(steps.length, 1)) * 100;

  // Compute guaranteed non-overlapping placement for mobile and desktop
  const computeCardStyle = (): React.CSSProperties => {
    const safeMaxViewportHeight = Math.max(
      MIN_USABLE_CARD_HEIGHT,
      viewport.height - VIEWPORT_MARGIN * 2
    );

    if (isMobile) {
      const mobileMaxHeight = Math.min(
        Math.floor(viewport.height * 0.44),
        safeMaxViewportHeight
      );

      if (!targetRect) {
        return {
          left: VIEWPORT_MARGIN,
          right: VIEWPORT_MARGIN,
          bottom: `calc(${VIEWPORT_MARGIN}px + env(safe-area-inset-bottom))`,
          maxHeight: mobileMaxHeight,
        };
      }

      const targetCenterY = targetRect.top + targetRect.height / 2;
      const dockAtTop = targetCenterY >= viewport.height * 0.48;

      if (dockAtTop) {
        const availableAbove = Math.max(
          MIN_USABLE_CARD_HEIGHT,
          targetRect.top - POPOVER_GAP - VIEWPORT_MARGIN
        );
        return {
          left: VIEWPORT_MARGIN,
          right: VIEWPORT_MARGIN,
          top: `calc(${VIEWPORT_MARGIN}px + env(safe-area-inset-top))`,
          maxHeight: Math.min(mobileMaxHeight, availableAbove),
        };
      }

      const availableBelow = Math.max(
        MIN_USABLE_CARD_HEIGHT,
        viewport.height -
          (targetRect.top + targetRect.height) -
          POPOVER_GAP -
          VIEWPORT_MARGIN
      );
      return {
        left: VIEWPORT_MARGIN,
        right: VIEWPORT_MARGIN,
        bottom: `calc(${VIEWPORT_MARGIN}px + env(safe-area-inset-bottom))`,
        maxHeight: Math.min(mobileMaxHeight, availableBelow),
      };
    }

    // Desktop (>= 640px): measure exact clearance on all 4 sides around targetRect
    const cardWidth = Math.min(372, viewport.width - VIEWPORT_MARGIN * 2);
    const measuredHeight = Math.min(
      Math.max(cardSize.height, MIN_USABLE_CARD_HEIGHT),
      safeMaxViewportHeight
    );

    if (!targetRect) {
      return {
        top: Math.max(
          VIEWPORT_MARGIN,
          Math.round((viewport.height - measuredHeight) / 2)
        ),
        left: Math.max(
          VIEWPORT_MARGIN,
          Math.round((viewport.width - cardWidth) / 2)
        ),
        width: cardWidth,
        maxHeight: safeMaxViewportHeight,
      };
    }

    const spaceBelow =
      viewport.height -
      (targetRect.top + targetRect.height) -
      POPOVER_GAP -
      VIEWPORT_MARGIN;
    const spaceAbove = targetRect.top - POPOVER_GAP - VIEWPORT_MARGIN;
    const spaceRight =
      viewport.width -
      (targetRect.left + targetRect.width) -
      POPOVER_GAP -
      VIEWPORT_MARGIN;
    const spaceLeft = targetRect.left - POPOVER_GAP - VIEWPORT_MARGIN;

    const preferred: PlacementSide = currentStep.preferredPlacement || "bottom";
    const candidateOrder: PlacementSide[] = Array.from(
      new Set<PlacementSide>([preferred, "bottom", "top", "right", "left"])
    );

    const buildPlacement = (
      side: PlacementSide,
      constrainedMaxHeight?: number
    ): React.CSSProperties => {
      const effectiveMaxHeight = Math.max(
        MIN_USABLE_CARD_HEIGHT,
        Math.min(safeMaxViewportHeight, constrainedMaxHeight ?? safeMaxViewportHeight)
      );
      const effectiveHeight = Math.min(measuredHeight, effectiveMaxHeight);

      if (side === "bottom") {
        const top = Math.min(
          targetRect.top + targetRect.height + POPOVER_GAP,
          viewport.height - effectiveHeight - VIEWPORT_MARGIN
        );
        const left = Math.min(
          Math.max(
            VIEWPORT_MARGIN,
            targetRect.left + targetRect.width / 2 - cardWidth / 2
          ),
          viewport.width - cardWidth - VIEWPORT_MARGIN
        );
        return {
          top: Math.max(VIEWPORT_MARGIN, Math.round(top)),
          left: Math.round(left),
          width: cardWidth,
          maxHeight: Math.round(effectiveMaxHeight),
        };
      }

      if (side === "top") {
        const top = Math.max(
          VIEWPORT_MARGIN,
          targetRect.top - POPOVER_GAP - effectiveHeight
        );
        const left = Math.min(
          Math.max(
            VIEWPORT_MARGIN,
            targetRect.left + targetRect.width / 2 - cardWidth / 2
          ),
          viewport.width - cardWidth - VIEWPORT_MARGIN
        );
        return {
          top: Math.round(top),
          left: Math.round(left),
          width: cardWidth,
          maxHeight: Math.round(effectiveMaxHeight),
        };
      }

      if (side === "right") {
        const left = Math.min(
          targetRect.left + targetRect.width + POPOVER_GAP,
          viewport.width - cardWidth - VIEWPORT_MARGIN
        );
        const top = Math.min(
          Math.max(VIEWPORT_MARGIN, targetRect.top),
          viewport.height - effectiveHeight - VIEWPORT_MARGIN
        );
        return {
          top: Math.max(VIEWPORT_MARGIN, Math.round(top)),
          left: Math.max(VIEWPORT_MARGIN, Math.round(left)),
          width: cardWidth,
          maxHeight: Math.round(effectiveMaxHeight),
        };
      }

      // side === "left"
      const left = Math.max(
        VIEWPORT_MARGIN,
        targetRect.left - POPOVER_GAP - cardWidth
      );
      const top = Math.min(
        Math.max(VIEWPORT_MARGIN, targetRect.top),
        viewport.height - effectiveHeight - VIEWPORT_MARGIN
      );
      return {
        top: Math.max(VIEWPORT_MARGIN, Math.round(top)),
        left: Math.round(left),
        width: cardWidth,
        maxHeight: Math.round(effectiveMaxHeight),
      };
    };

    // 1. Try sides that fit completely with ZERO overlap
    for (const side of candidateOrder) {
      if (side === "bottom" && spaceBelow >= measuredHeight) {
        return buildPlacement("bottom", spaceBelow);
      }
      if (side === "top" && spaceAbove >= measuredHeight) {
        return buildPlacement("top", spaceAbove);
      }
      if (side === "right" && spaceRight >= cardWidth) {
        return buildPlacement("right", safeMaxViewportHeight);
      }
      if (side === "left" && spaceLeft >= cardWidth) {
        return buildPlacement("left", safeMaxViewportHeight);
      }
    }

    // 2. If viewport is tight vertically, pick the vertical side with the largest unobstructed band
    //    and let the card body scroll while keeping the Next/Back footer pinned and visible.
    if (spaceBelow >= spaceAbove && spaceBelow >= MIN_USABLE_CARD_HEIGHT) {
      return buildPlacement("bottom", spaceBelow);
    }
    if (spaceAbove >= MIN_USABLE_CARD_HEIGHT) {
      return buildPlacement("top", spaceAbove);
    }

    // 3. Final fallback: dock strictly inside bottom-right viewport bounds
    return {
      bottom: VIEWPORT_MARGIN,
      right: VIEWPORT_MARGIN,
      width: cardWidth,
      maxHeight: Math.min(safeMaxViewportHeight, Math.floor(viewport.height * 0.45)),
    };
  };

  const maskId = `pitchly-spotlight-mask-${currentStep.id}`;

  return (
    <div
      className="fixed inset-0 z-[170] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-tour-title"
      aria-describedby="spotlight-tour-desc"
    >
      {/* Dimmed Backdrop with SVG Cutout (lighter opacity so surrounding UI stays legible) */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={() => endTour(false)}
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="14"
                ry="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(9, 11, 14, 0.48)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Crisp Highlight Frame around Active Target */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-2xl border-2 border-primary-lime transition-all duration-200 motion-reduce:transition-none"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: "0 0 0 4px rgba(168, 255, 0, 0.16)",
          }}
        />
      )}

      {/* Coachmark Card — Guaranteed Unobstructed Placement & Pinned Controls Footer */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={computeCardStyle()}
        className="fixed z-[171] flex flex-col bg-surface-card text-text-primary border border-border-prominent rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 motion-reduce:transition-none tour-card-enter"
      >
        {/* Top Progress Hairline */}
        <div className="h-1 w-full bg-surface-raised shrink-0">
          <div
            className="h-full bg-primary-lime transition-transform duration-200 origin-left motion-reduce:transition-none"
            style={{ transform: `scaleX(${progressPercent / 100})` }}
          />
        </div>

        {/* Header Row: Eyebrow + Title + Close (Pinned) */}
        <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2.5 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-text-tertiary font-semibold tabular-nums">
              <Compass
                size={13}
                className="text-primary-lime shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{currentStep.eyebrow}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">
                {currentStepIndex + 1}/{steps.length}
              </span>
            </div>
            <h2
              id="spotlight-tour-title"
              className="text-[15px] sm:text-base font-bold text-text-primary font-display tracking-tight leading-snug"
              style={{ textWrap: "balance" }}
            >
              {currentStep.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => endTour(false)}
            aria-label="Close interactive tour"
            className="min-w-[40px] min-h-[40px] -mt-1 -mr-1.5 rounded-xl hover:bg-surface-raised text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Middle Body so long descriptions/tips never push Next off-screen */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 space-y-2.5">
          <p
            id="spotlight-tour-desc"
            className="text-xs sm:text-[13px] text-text-secondary leading-relaxed"
          >
            {currentStep.description}
          </p>

          {currentStep.tip && (
            <div className="px-3 py-2 rounded-xl bg-surface-raised border border-border-subtle text-[11.5px] sm:text-xs text-text-secondary leading-relaxed">
              <span className="font-bold text-text-primary">Good to know: </span>
              {currentStep.tip}
            </div>
          )}

          {/* Compact Step Dots + Full Guide Link */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div
              className="flex items-center gap-1.5"
              role="tablist"
              aria-label="Tour steps"
            >
              {steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === currentStepIndex}
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  onClick={() => goToStep(idx)}
                  className="min-h-[28px] px-0.5 flex items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime rounded"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none ${
                      idx === currentStepIndex
                        ? "w-6 bg-primary-lime"
                        : idx < currentStepIndex
                        ? "w-2 bg-primary-lime/50"
                        : "w-2 bg-border-prominent"
                    }`}
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => openWalkthrough("sheet")}
              className="text-xs font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 min-h-[32px] px-2 rounded-lg hover:bg-surface-raised transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>Full guide</span>
            </button>
          </div>
        </div>

        {/* Pinned Action Bar — Always Visible & Unobstructed */}
        <div className="shrink-0 px-4 py-2.5 border-t border-border-subtle bg-surface-card flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => endTour(false)}
            className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {!isFirst && (
              <button
                type="button"
                onClick={prevStep}
                className="min-h-[44px] px-3.5 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <button
              ref={nextBtnRef}
              type="button"
              onClick={nextStep}
              className="min-h-[44px] px-4 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
            >
              <span>{isLast ? "Done" : "Next"}</span>
              {isLast ? (
                <Check size={15} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <ArrowRight size={15} strokeWidth={2.5} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes tourCardEnter {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .tour-card-enter {
          animation: tourCardEnter 0.16s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .tour-card-enter {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
};

/**
 * InteractiveWalkthroughOverlay orchestrates both:
 * 1. The live DOM-anchored SpotlightTourOverlay
 * 2. The role-aware HowItWorksSheet (Guide & FAQ hub)
 */
export const InteractiveWalkthroughOverlay: React.FC = () => {
  return (
    <>
      <HowItWorksSheet />
      <SpotlightTourOverlay />
    </>
  );
};

export default InteractiveWalkthroughOverlay;
