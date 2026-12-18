import {
  PENDING_BOOKING_EXPIRATION_MINUTES,
  MAX_OPEN_UNPAID_HOLDS,
} from "../../services/bookingService";

export type WalkthroughRole = "player" | "owner" | "admin";

export interface SpotlightTourStep {
  id: string;
  role: WalkthroughRole;
  /** Ordered list of CSS selectors to attempt anchoring to (supports desktop + mobile fallbacks) */
  selectors: string[];
  /** Route (including optional query string) that should be active for this step */
  route: string;
  eyebrow: string;
  title: string;
  description: string;
  tip?: string;
  preferredPlacement?: "top" | "bottom" | "left" | "right";
}

export interface GuideCardItem {
  title: string;
  summary: string;
  detail: string;
}

export interface GuideFaqItem {
  question: string;
  answer: string;
}

export interface RoleGuideContent {
  roleLabel: string;
  subtitle: string;
  tourTitle: string;
  tourSubtitle: string;
  tourDuration: string;
  cards: GuideCardItem[];
  faq: GuideFaqItem[];
}

export const SPOTLIGHT_TOUR_STEPS: Record<WalkthroughRole, SpotlightTourStep[]> = {
  player: [
    {
      id: "player-date-strip",
      role: "player",
      selectors: ['[data-tour="date-strip"]', "#matchday-hero-header"],
      route: "/home",
      eyebrow: "Step 1 · Pick your matchday",
      title: "Start with the date you want to play",
      description:
        "Select today or any upcoming matchday here. Every pitch below immediately reflects open hourly slots for the day you choose.",
      tip: "Evening floodlit slots (18:00–21:00) fill up fastest across Kampala.",
      preferredPlacement: "bottom",
    },
    {
      id: "player-status",
      role: "player",
      selectors: ['[data-tour="player-status"]', "#pitches-booking-section"],
      route: "/home",
      eyebrow: "Step 2 · Live matchday pulse",
      title: "See availability & GPS proximity at a glance",
      description:
        "Pitchly sorts verified Kampala pitches by distance from your location. Tap Detect GPS anytime to refresh proximity sorting.",
      preferredPlacement: "bottom",
    },
    {
      id: "player-pitches-grid",
      role: "player",
      selectors: ["#heading-available-pitches", "#pitches-booking-section"],
      route: "/home",
      eyebrow: "Step 3 · Choose your turf",
      title: "Compare verified pitches, amenities & UGX rates",
      description:
        "Tap any pitch card to view its live schedule. On the pitch page, lime marks open hours, amber marks unpaid holds, and grey marks booked slots.",
      tip: `When you start checkout, your slot is held for ${PENDING_BOOKING_EXPIRATION_MINUTES} minutes while you pay via MTN MoMo or Airtel Money.`,
      preferredPlacement: "bottom",
    },
    {
      id: "player-matchday-hub",
      role: "player",
      selectors: ['[data-tour="smart-dashboard"]', "#pitches-booking-section"],
      route: "/home",
      eyebrow: "Step 4 · Your Match Pass",
      title: "Track your next kickoff right here",
      description:
        "Once you submit your Mobile Money proof and the Pitch Manager confirms it, your active Match Pass QR code appears here and in Bookings.",
      tip: "Show your Match Pass QR at the gate for smooth check-in.",
      preferredPlacement: "left",
    },
    {
      id: "player-navigation",
      role: "player",
      selectors: [
        '[data-tour="desktop-nav-bookings"]',
        "#mobile-nav-bookings",
        "#app-bottom-nav",
      ],
      route: "/home",
      eyebrow: "Step 5 · Bookings & direct chat",
      title: "Manage bookings & message pitch hosts",
      description:
        "Open Bookings anytime to view your Match Pass or cancel pending holds, Explore to filter by neighborhood, and Messages to chat directly with pitch managers.",
      preferredPlacement: "right",
    },
  ],
  owner: [
    {
      id: "owner-new-pitch",
      role: "owner",
      selectors: ['[data-tour="owner-new-pitch"]'],
      route: "/owner?tab=Today",
      eyebrow: "Step 1 · List your venue",
      title: "Add & configure your pitches",
      description:
        "Submit your pitch photos, map pin, UGX hourly rate, deposit percentage (10%–100%), and the Mobile Money number players pay directly.",
      tip: "Pitchly reviews each new pitch before it goes live. Editing deposit % or unpaid-hold settings later never triggers re-review.",
      preferredPlacement: "bottom",
    },
    {
      id: "owner-tabs",
      role: "owner",
      selectors: ['[data-tour="owner-tabs"]'],
      route: "/owner?tab=Today",
      eyebrow: "Step 2 · Venue operations hub",
      title: "Switch cleanly between daily tools",
      description:
        "Run matchdays from the Operations Desk, view history in Bookings, reply to players in Messages, track direct MoMo totals in Finances, and open Reports & Analytics anytime.",
      preferredPlacement: "bottom",
    },
    {
      id: "owner-sound-alerts",
      role: "owner",
      selectors: ['[data-tour="owner-sound-toggle"]', '[data-tour="owner-today-board"]'],
      route: "/owner?tab=Today",
      eyebrow: "Step 3 · Instant matchday alerts",
      title: "Keep Sound On during matchdays",
      description:
        "Keep Pitchly open on matchdays with Sound enabled. You will hear an immediate chime whenever a new player submits a booking waiting for your OK.",
      preferredPlacement: "bottom",
    },
    {
      id: "owner-today-board",
      role: "owner",
      selectors: ['[data-tour="owner-today-board"]'],
      route: "/owner?tab=Today",
      eyebrow: "Step 4 · Your Operations Desk",
      title: "Approve payments & manage live availability",
      description:
        "Review pending approvals alongside your live hourly schedule. Verify the money arrived in your MoMo account before tapping Approve, or tap any FREE hour to record a walk-in or close for maintenance.",
      tip: "A screenshot alone is not proof of payment — always check your Mobile Money balance first.",
      preferredPlacement: "top",
    },
    {
      id: "owner-guide-tab",
      role: "owner",
      selectors: ["#owner-tab-guide", '[data-tour="desktop-nav-guide"]', "#mobile-nav-owner-more"],
      route: "/owner?tab=Today",
      eyebrow: "Step 5 · Short operational lessons",
      title: "Reference the Manager Guide anytime",
      description:
        "Open Guide for bite-sized lessons on confirmation cutoffs, unpaid holds, walk-ins, and staff rosters — or switch to Player View anytime from the menu.",
      preferredPlacement: "bottom",
    },
  ],
  admin: [
    {
      id: "admin-overview-nav",
      role: "admin",
      selectors: ['[data-tour="admin-nav"]'],
      route: "/admin/overview",
      eyebrow: "Step 1 · Marketplace command",
      title: "Navigate the Admin Console",
      description:
        "Monitor Kampala marketplace health, approve new pitches, manage players and Pitch Managers, and audit every operational action from one sidebar.",
      preferredPlacement: "right",
    },
    {
      id: "admin-pitches-review",
      role: "admin",
      selectors: ['[data-tour="admin-nav-pitches"]'],
      route: "/admin/overview",
      eyebrow: "Step 2 · Quality gate",
      title: "Review & verify submitted pitches",
      description:
        "Check submitted venue photos, Kampala map pins, hourly UGX rates, and MoMo details before approving pitches to go live or requesting specific changes.",
      preferredPlacement: "right",
    },
    {
      id: "admin-payments-reports",
      role: "admin",
      selectors: ['[data-tour="admin-nav-payments"]'],
      route: "/admin/overview",
      eyebrow: "Step 3 · Trust & safety",
      title: "Resolve disputes & player reports",
      description:
        "Investigate flagged payment proofs, booking disputes, and safety reports to protect both players and venue operators.",
      preferredPlacement: "right",
    },
    {
      id: "admin-audit-logs",
      role: "admin",
      selectors: ['[data-tour="admin-nav-audit"]'],
      route: "/admin/overview",
      eyebrow: "Step 4 · Accountability",
      title: "Inspect full audit trails",
      description:
        "Every pitch approval, rejection, and moderation update is logged chronologically for transparent platform governance.",
      preferredPlacement: "right",
    },
  ],
};

export const ROLE_GUIDE_CONTENT: Record<WalkthroughRole, RoleGuideContent> = {
  player: {
    roleLabel: "Player Guide",
    subtitle: "Everything you need to discover and book football pitches in Kampala",
    tourTitle: "Take the interactive tour",
    tourSubtitle: "5 highlighted stops showing how to find, hold, and unlock your Match Pass",
    tourDuration: "45 sec",
    cards: [
      {
        title: "Find a verified pitch",
        summary: "Browse Kampala pitches by GPS proximity or neighborhood",
        detail:
          "Compare approved turf grounds across Lugogo, Kololo, Bugolobi, Ntinda, Munyonyo, and more with transparent hourly UGX rates and amenities.",
      },
      {
        title: "Read live hourly slots",
        summary: "Lime = open · Amber = unpaid hold · Grey = booked",
        detail:
          "Open any pitch and choose your matchday date. Select one or more consecutive hourly slots to check real-time availability.",
      },
      {
        title: "Hold & pay via Mobile Money",
        summary: `${PENDING_BOOKING_EXPIRATION_MINUTES}-minute slot lock during checkout`,
        detail:
          "Pay the venue's deposit (10%–100%) or full fee directly via MTN MoMo (*165#) or Airtel Money (*185#), then upload your receipt screenshot or transaction reference.",
      },
      {
        title: "Pitch Manager confirms your payment",
        summary: "Real-time booking status in Bookings",
        detail:
          "The Pitch Manager verifies your Mobile Money payment and locks in your booking. Unconfirmed submissions auto-cancel 1 hour before kickoff (or at kickoff if submitted inside 1 hour).",
      },
      {
        title: "Show your Match Pass at the gate",
        summary: "Instant QR verification in Bookings",
        detail:
          "Once confirmed or deposit-paid, your official Match Pass activates in Bookings. Show the QR code at the venue gate and play.",
      },
    ],
    faq: [
      {
        question: "Why is there a deposit and who sets the percentage?",
        answer:
          "A deposit secures your slot so another player cannot take it. Each Pitch Manager sets their own deposit percentage (from 10% to 100%, defaulting to 50%), and any remaining balance is paid at the pitch.",
      },
      {
        question: "What happens if I do not pay before the hold ends?",
        answer: `If payment proof is not submitted within ${PENDING_BOOKING_EXPIRATION_MINUTES} minutes, the pending hold expires automatically and the slot returns to the public schedule.`,
      },
      {
        question: "How do pay-at-the-pitch (unpaid) holds work?",
        answer: `Where a pitch enables unpaid reservations, you can keep up to ${MAX_OPEN_UNPAID_HOLDS} open unpaid hold at a time. Unpaid holds are not guaranteed and can be taken over by another player who pays a deposit.`,
      },
      {
        question: "What happens if the Pitch Manager does not confirm my payment in time?",
        answer:
          "Unconfirmed submitted payments cancel automatically 1 hour before kickoff (or at kickoff if you submitted proof less than 1 hour before kickoff), releasing the slot cleanly.",
      },
      {
        question: "Can I cancel a booking?",
        answer:
          "Unpaid holds and submitted payments not yet confirmed can be cancelled directly in Bookings. For confirmed or deposit-paid bookings, message the Pitch Manager or contact Pitchly Support.",
      },
    ],
  },
  owner: {
    roleLabel: "Pitch Manager Guide",
    subtitle: "How to list your turf, run Today's schedule, and confirm Mobile Money bookings",
    tourTitle: "Take the manager dashboard tour",
    tourSubtitle: "5 highlighted stops covering Today's live board, alerts, and pitch setup",
    tourDuration: "45 sec",
    cards: [
      {
        title: "Submit your pitch details",
        summary: "Photos, map pin, UGX hourly rate & direct MoMo number",
        detail:
          "Add your turf formats, opening hours, deposit requirement (10%–100%), and the MTN or Airtel Money number players pay directly.",
      },
      {
        title: "Verification & going live",
        summary: "Tracked under Facilities with instant notifications",
        detail:
          "Pitchly reviews each new submission before players can book. Track Pending Review, Verified & Active, or Action Required under Facilities.",
      },
      {
        title: "Run matchdays from Today",
        summary: "Every hour clearly labeled in one timeline",
        detail:
          "See FREE, BEING BOOKED, BOOKED, BLOCKED, WAITING FOR YOUR OK, and PROBLEM slots at a glance. Keep Sound On to hear new booking chimes.",
      },
      {
        title: "Verify & confirm direct MoMo payments",
        summary: "Non-custodial: players pay your MoMo directly",
        detail:
          "Tap any waiting slot to inspect the transaction ref or receipt. Always confirm the funds landed in your Mobile Money account before tapping Confirm.",
      },
      {
        title: "Handle walk-ins & maintenance closures",
        summary: "Block or re-open any free slot in two taps",
        detail:
          "Tap any FREE hour on Today to record a phone/walk-in customer or close the slot for maintenance so online bookings stay 100% accurate.",
      },
    ],
    faq: [
      {
        question: "Does Pitchly hold my money or do players pay me directly?",
        answer:
          "Pitchly is non-custodial — players send their deposit or full fee directly to the MTN MoMo or Airtel Money number you configure on your pitch.",
      },
      {
        question: "Will changing my deposit % send my pitch back for admin review?",
        answer:
          "No. Updating your deposit percentage or toggling Allow unpaid reservations (pay at the pitch) takes effect immediately without re-review. Only core fields like pitch name, location, hourly rate, or cover photo trigger re-verification.",
      },
      {
        question: "How quickly must I confirm a submitted payment?",
        answer:
          "Confirm at least 1 hour before kickoff (or before kickoff if proof was submitted within the final hour). If the cutoff passes unconfirmed, the booking auto-cancels and releases the slot.",
      },
      {
        question: "How do walk-in bookings work on the Operations Desk?",
        answer:
          "Tap any FREE slot on Live Availability in your Operations Desk, choose Booked by phone or walk-in, enter the customer's name and optional phone, and save. You can re-open blocked slots anytime.",
      },
      {
        question: "Does adding staff create separate staff logins?",
        answer:
          "No. The Staff tab stores a quick-call roster of your caretakers' names, roles, and phone numbers on your manager account for matchday coordination.",
      },
    ],
  },
  admin: {
    roleLabel: "Admin Operations Guide",
    subtitle: "Moderation, pitch verification, and marketplace safety workflows",
    tourTitle: "Take the Admin Console tour",
    tourSubtitle: "4 highlighted stops across review queues, disputes, and audit trails",
    tourDuration: "30 sec",
    cards: [
      {
        title: "Verify submitted pitches",
        summary: "Review accuracy before public listing",
        detail:
          "Inspect venue photos, Kampala map coordinates, hourly UGX pricing, and Pitch Manager contact details in Pitch Reviews before approving or requesting edits.",
      },
      {
        title: "Monitor bookings & payment disputes",
        summary: "Protect both players and Pitch Managers",
        detail:
          "Review flagged Mobile Money receipts, disputed bookings, and cancellations across the platform.",
      },
      {
        title: "Manage users, managers & reports",
        summary: "Keep the community trustworthy",
        detail:
          "Respond to user reports, inspect account verification status, and oversee venue operator compliance.",
      },
      {
        title: "Review audit logs",
        summary: "Complete chronological record",
        detail:
          "Track every administrative status change and moderation action inside Audit Logs.",
      },
    ],
    faq: [
      {
        question: "When does an approved pitch return to Pitch Reviews?",
        answer:
          "When a Pitch Manager edits critical listing fields (name, location/coordinates, hourly price, or cover photo). Non-critical policy changes like deposit percentage stay live.",
      },
      {
        question: "Can Admin accounts switch to Player or Pitch Manager role?",
        answer:
          "Role switching is intentionally disabled on Admin accounts to prevent accidental privilege changes.",
      },
    ],
  },
};
