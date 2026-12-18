import React from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, HelpCircle } from "lucide-react";

interface GuideLesson {
  id: string;
  title: string;
  goal: string;
  steps: string[];
  goodToKnow?: string;
}

const OWNER_GUIDE_LESSONS: GuideLesson[] = [
  {
    id: "add-your-pitch",
    title: "Add your pitch",
    goal: "Prepare your details and submit your pitch for review.",
    steps: [
      "Have ready your pitch name, a contact phone number, the pitch location pinned on the map, your hourly rate in UGX and deposit percentage (10% to 100%), the match formats you offer and your opening and closing hours, a cover photo of your pitch, and your Mobile Money number and the name it is registered under.",
      "Tap New Pitch at the top of your dashboard, or open Facilities and tap Add New Pitch.",
      "Fill in your pitch details and submit them for administrator review.",
    ],
    goodToKnow: "Players pay the Mobile Money number you enter directly.",
  },
  {
    id: "after-you-submit",
    title: "After you submit",
    goal: "Track your pitch status until players can book it.",
    steps: [
      "Open Facilities to see your pitch listed as Pending Review while an administrator checks your details.",
      "When approved, the status changes to Verified & Active and players can find and book your pitch.",
      "If Pitchly asks for edits or declines the listing, the status shows Action Required with the reason Pitchly gave.",
    ],
    goodToKnow: "You also receive an in-app notification when your pitch status changes.",
  },
  {
    id: "your-operations-desk",
    title: "Your Operations Desk",
    goal: "Review pending bookings alongside live hourly availability in one view.",
    steps: [
      "The Pending Approvals queue surfaces every booking waiting for your decision — starting with the most urgent kickoffs and flagging any slot clashes automatically.",
      "The Live Availability board next to it shows every hour as FREE, BEING BOOKED, BOOKED, BLOCKED (walk-in or maintenance), WAITING FOR YOUR OK, or PROBLEM.",
      "Use Gate Check-In to scan a player's Match Pass QR code or look up their #REF code, and keep Sound On to hear an immediate chime when new requests arrive.",
    ],
  },
  {
    id: "confirm-or-decline",
    title: "Approve or decline a booking",
    goal: "Verify Mobile Money proof quickly and send instant feedback to the player.",
    steps: [
      "In Pending Approvals on your Operations Desk, review the player's payment reference or tap Proof to inspect their receipt screenshot, and verify the slot on Live Availability.",
      "Confirm the money has arrived in your own Mobile Money account — a screenshot alone is not proof of payment — then tap Approve to lock in the booking and notify the player immediately.",
      "Tap Decline to open the inline confirmation step, optionally add a brief one-line note for the player (for example, 'Payment not yet received'), and confirm to release the slot and notify them.",
    ],
    goodToKnow: "You can decline in one extra tap without typing anything, or add a quick note so the player knows why.",
  },
  {
    id: "walk-ins-and-closed-hours",
    title: "Walk-ins and closed hours",
    goal: "Block an open hour for a walk-in customer or maintenance.",
    steps: [
      "Tap any FREE hour on Live Availability in your Operations Desk to open the slot action sheet.",
      "Tap Booked by phone or walk-in, enter the customer's name and optional phone number, and tap Save booking to block that hour for players.",
      "Tap Close this slot (maintenance), add an optional short note, and tap Close slot to keep players from booking it.",
    ],
    goodToKnow: "To release a blocked hour later, tap Open this slot again and confirm with Yes, open slot.",
  },
  {
    id: "deposits-and-unpaid-holds",
    title: "Deposits and unpaid holds",
    goal: "Control how much players pay up front and whether unpaid holds are allowed.",
    steps: [
      "Set your Advance Deposit Requirement (%) between 10% and 100% when adding or editing a pitch so players pay that share to secure their slot.",
      "Turn Allow unpaid reservations (pay at the pitch) on or off depending on whether players can reserve a slot with zero deposit.",
      "A player can hold at most 1 open unpaid reservation at a time, another player paying a deposit can take that slot over, and an unpaid hold expires at kickoff.",
    ],
    goodToKnow: "Changing deposit percentage or Allow unpaid reservations (pay at the pitch) does not send an approved pitch back for review.",
  },
  {
    id: "unconfirmed-payments",
    title: "Unconfirmed payments",
    goal: "Understand the deadline to confirm submitted payments.",
    steps: [
      "For a booking with submitted payment proof, confirm at least 1 hour before kickoff or the booking is cancelled when the cutoff passes.",
      "If the player submitted payment proof 1 hour or less before kickoff, the confirmation cutoff extends to kickoff itself.",
      "Because this cutoff check runs when you or the player open Pitchly, review the Pending Approvals queue promptly so slots stay accurate.",
    ],
  },
  {
    id: "messages-reports-and-staff",
    title: "Messages, reports, and staff",
    goal: "Reply to players, monitor venue performance, and manage your staff contacts.",
    steps: [
      "Players can message you directly from your pitch listing, and their conversations appear in your Messages tab.",
      "Open Reports or Analytics from the sidebar or More menu to view weekly occupancy heatmaps, peak hours, and monthly direct revenue.",
      "Use Staff to keep caretakers' and shift managers' phone numbers ready for one-tap calling.",
    ],
    goodToKnow: "Adding someone in the Staff tab only saves their contact details on your account and does not create separate logins.",
  },
];

export const OwnerGuide: React.FC = () => {
  const navigate = useNavigate();

  return (
    <section
      role="region"
      aria-label="Manager guide"
      className="w-full max-w-3xl mx-auto space-y-4 font-sans"
    >
      {/* Intro Card */}
      <div className="rounded-2xl bg-surface-card border border-border-subtle p-4 sm:p-5 space-y-2">
        <p className="text-sm sm:text-base font-bold text-text-primary">
          Short lessons for running your pitch on Pitchly.
        </p>
        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
          Keep Pitchly open on match days. You only hear about new bookings while it is open.
        </p>
      </div>

      {/* Lessons List */}
      <div className="space-y-2.5">
        {OWNER_GUIDE_LESSONS.map((lesson, index) => (
          <details
            key={lesson.id}
            className="group rounded-2xl bg-surface-card border border-border-subtle overflow-hidden"
          >
            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center justify-between gap-3 px-4 py-3.5 min-h-[44px] hover:bg-surface-raised transition-colors motion-reduce:transition-none">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-lg bg-status-success-tint text-status-success border border-status-success/30 text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-text-primary leading-snug">
                    {lesson.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-text-secondary mt-0.5 leading-snug">
                    {lesson.goal}
                  </p>
                </div>
              </div>
              <ChevronDown
                size={18}
                aria-hidden="true"
                className="text-text-secondary shrink-0 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
              />
            </summary>

            <div className="px-4 pb-4 pt-3 border-t border-border-subtle bg-surface-raised space-y-3">
              <ol className="space-y-2 text-xs sm:text-sm text-text-primary leading-relaxed list-decimal list-inside">
                {lesson.steps.map((step, stepIndex) => (
                  <li key={stepIndex}>{step}</li>
                ))}
              </ol>

              {lesson.goodToKnow && (
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed pt-2 border-t border-border-subtle">
                  <span className="font-bold text-text-primary">Good to know: </span>
                  {lesson.goodToKnow}
                </p>
              )}
            </div>
          </details>
        ))}
      </div>

      {/* Final Need Help Card */}
      <div className="rounded-2xl bg-surface-card border border-border-subtle p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-sm sm:text-base font-extrabold text-text-primary">
            Need help?
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Contact Pitchly support if you need help with your pitch or bookings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/support")}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 transition-colors motion-reduce:transition-none cursor-pointer"
        >
          <HelpCircle size={16} aria-hidden="true" />
          <span>Contact support</span>
        </button>
      </div>
    </section>
  );
};

export default OwnerGuide;
