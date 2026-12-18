/**
 * Shared Framer Motion physics & easing curves for Pitchly.
 * Keeps every tab slide, card lift, and modal entrance consistent across Player, Manager, and Admin portals.
 */

export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export const TAB_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 36,
  mass: 0.75,
};

export const NAV_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const MODAL_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 30,
  mass: 0.85,
};

export const HEART_POP_TRANSITION = {
  duration: 0.34,
  ease: EASE_OUT_EXPO,
};

export const TAB_PANEL_TRANSITION = {
  duration: 0.2,
  ease: EASE_OUT_EXPO,
};

export const CARD_HOVER_TRANSITION = {
  type: "spring" as const,
  stiffness: 360,
  damping: 28,
};
