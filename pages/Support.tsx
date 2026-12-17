import React, { useEffect, useState } from "react";
import { Layout } from "../components/Layout";
import {
  ChevronDown,
  MessageSquare,
  Send,
  ArrowLeft,
  Book,
  CheckCircle,
  Phone,
  Mail,
  Clock,
  Ticket,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../context/UserContext";
import {
  SUPPORT_EMAIL,
  getSupportMailto,
  hasWhatsApp,
  getWhatsAppUrl,
} from "../utils/contact";
import { FEATURES } from "../config/features";
import { supportService } from "../services/supportService";
import {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
} from "../types/firebase";

const CATEGORY_OPTIONS: Array<{ value: SupportTicketCategory; label: string }> = [
  { value: "BOOKING", label: "Booking issue" },
  { value: "PAYMENT_REFUND", label: "Payment or refund" },
  { value: "PITCH_LISTING", label: "Pitch listing / review" },
  { value: "ACCOUNT", label: "Account & sign-in" },
  { value: "OTHER", label: "Other inquiry" },
];

function getStatusBadge(status: SupportTicketStatus) {
  switch (status) {
    case "OPEN":
      return {
        label: "Open",
        cls: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
      };
    case "IN_PROGRESS":
      return {
        label: "In Progress",
        cls: "bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30",
      };
    case "RESOLVED":
      return {
        label: "Resolved",
        cls: "bg-[#22C55E]/15 text-[#15803D] dark:text-[#4ADE80] border-[#22C55E]/30",
      };
    case "CLOSED":
      return {
        label: "Closed",
        cls: "bg-surface-raised text-text-secondary border-border-subtle",
      };
  }
}

export const Support: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile, isOwner } = useUser();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [openOwnerFaq, setOpenOwnerFaq] = useState<number | null>(null);

  // Support ticket form state
  const [category, setCategory] = useState<SupportTicketCategory>("BOOKING");
  const [subject, setSubject] = useState("");
  const [bookingRef, setBookingRef] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSent, setIsSent] = useState(false);

  // User's submitted tickets
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setTickets([]);
      return;
    }
    setLoadingTickets(true);
    const unsub = supportService.subscribeUserTickets(
      user.uid,
      (list) => {
        setTickets(list);
        setLoadingTickets(false);
      },
      () => {
        setLoadingTickets(false);
      }
    );
    return () => unsub();
  }, [user?.uid]);

  const FAQs = [
    {
      q: "How do I cancel a booking?",
      a: "Go to the 'Bookings' tab, select the booking you wish to cancel, and tap 'Cancel Booking'. Unpaid holds and pending bookings can be cancelled right away. For paid bookings, you can submit a refund request directly from your Bookings screen.",
    },
    {
      q: "How do I pay for my booking?",
      a: "Send your deposit or full fee via MTN MoMo or Airtel Money to the pitch's registered payment number shown at checkout, then upload your payment screenshot or transaction reference for Pitch Manager confirmation.",
    },
    ...(FEATURES.squads
      ? [
          {
            q: "Can I invite players to my squad?",
            a: "Yes! Go to 'Squad Finder' or 'Teams', create a squad, and you can invite players using their phone number or Player ID.",
          },
        ]
      : []),
    {
      q: "What happens if it rains?",
      a: "Most turfs have their own rain policies. Unpaid bookings can be cancelled in My Bookings and booked again. For confirmed or deposit-paid matches, contact the Pitch Manager or submit a refund request from Bookings.",
    },
  ];

  const OWNER_FAQS = [
    {
      q: "How does my pitch go live?",
      a: "New pitches start in Pending Review for team verification. Reviewers can approve your pitch (making it active for bookings), request changes with comments, or reject it. You can track the status and any feedback in Manage Pitches, and you receive a notification when a decision is made.",
    },
    {
      q: "What happens if I edit a live pitch?",
      a: "Editing key fields on an active pitch sends it back to Pending Review for re-approval: facility name, location or formatted address, map coordinates (latitude and longitude), hourly price, and cover photo. Other updates like deposit percentage, unpaid reservation settings, gallery photos, amenities, rules, or hours keep your pitch active.",
    },
    {
      q: "How do deposits work?",
      a: "You set the advance deposit requirement (10% to 100%) per pitch and can choose whether to allow unpaid pay-at-the-pitch reservations. Players pay deposits via MTN MoMo or Airtel Money to your registered payment phone and submit a payment screenshot or transaction reference.",
    },
    {
      q: "What happens to payment proofs?",
      a: "You receive a notification when a player submits a booking or payment proof so you can review it in the Manager Hub. If a submitted payment proof is not confirmed 1 hour before kickoff (or by kickoff if submitted less than 1 hour before kickoff), the booking is automatically cancelled and the slot reopens.",
    },
    {
      q: "Can two people book the same slot?",
      a: "No. Booking uses atomic slot locks so two players cannot hold the same confirmed or active slot at the same time. If unpaid reservations are allowed on your pitch, a player paying a deposit or full amount can claim an unpaid tentative hold, which cancels that unpaid hold.",
    },
  ];

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!subject.trim() || !message.trim()) return;

    if (!user?.uid) {
      window.location.href = getSupportMailto(subject.trim(), message.trim());
      return;
    }

    setSubmitting(true);
    try {
      await supportService.createTicket({
        userId: user.uid,
        userName: userProfile?.name || user.displayName || "Pitchly User",
        userEmail: userProfile?.email || user.email || "",
        userRole: String(userProfile?.role || "PLAYER"),
        category,
        subject: subject.trim(),
        message: message.trim(),
        bookingId: bookingRef.trim() || undefined,
      });
      setIsSent(true);
      setSubject("");
      setBookingRef("");
      setMessage("");
      setTimeout(() => setIsSent(false), 4000);
    } catch (err: any) {
      setSubmitError(err?.message || "Could not submit your ticket. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="min-h-full bg-app-base pb-32 font-body text-text-primary">
        {/* Header */}
        <div className="bg-surface-card p-4 border-b border-border-subtle mb-6 sticky top-0 z-40">
          <div className="max-w-xl mx-auto flex items-center">
            <button
              type="button"
              onClick={() => {
                navigate(isOwner ? "/owner" : "/home");
              }}
              className="mr-4 w-10 h-10 flex items-center justify-center bg-surface-raised rounded-full text-text-primary hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Go back"
              aria-label={isOwner ? "Go back to manager hub" : "Go back to home"}
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-xl font-bold text-text-primary">Support</h1>
              <p className="text-xs text-text-secondary mt-0.5">
                Get help or track your support tickets
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 max-w-xl mx-auto space-y-6">
          {/* Contact Cards */}
          <div className={`grid ${hasWhatsApp() ? "grid-cols-2" : "grid-cols-1"} gap-4`}>
            {hasWhatsApp() && (
              <a
                href={getWhatsAppUrl("Hello Pitchly Support, I need help with...") || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-surface-card p-4 rounded-[16px] border border-border-subtle shadow-sm flex flex-col items-center justify-center text-center hover:border-primary-lime/50 transition-colors active:scale-95 cursor-pointer group"
              >
                <div className="w-12 h-12 bg-amber-50 dark:bg-primary-lime/10 text-amber-600 dark:text-primary-lime rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Phone size={24} />
                </div>
                <h3 className="font-medium text-text-primary mb-1">WhatsApp</h3>
                <p className="text-[11px] text-text-secondary">Chat with us</p>
              </a>
            )}
            <a
              href={getSupportMailto("Pitchly Support Request")}
              className="bg-surface-card p-4 rounded-[16px] border border-border-subtle shadow-sm flex flex-col items-center justify-center text-center hover:border-primary-lime/50 transition-colors active:scale-95 cursor-pointer group"
            >
              <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-500 rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                <Mail size={24} />
              </div>
              <h3 className="font-medium text-text-primary mb-1">Email Us</h3>
              <p className="text-[11px] text-text-secondary">{SUPPORT_EMAIL}</p>
            </a>
          </div>

          {/* Submit a Support Ticket Form */}
          <div className="bg-surface-card rounded-[16px] border border-border-subtle p-4 sm:p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <MessageSquare className="text-primary-lime shrink-0" size={20} />
              <div>
                <h2 className="text-sm font-bold text-text-primary">Submit a Support Ticket</h2>
                <p className="text-xs text-text-secondary">
                  Saved directly to Pitchly Support — track replies right below
                </p>
              </div>
            </div>

            {isSent && (
              <div className="mb-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-xl p-3.5 flex items-center gap-3">
                <CheckCircle size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="text-left">
                  <p className="text-xs font-bold text-text-primary">Support ticket submitted</p>
                  <p className="text-[11px] text-text-secondary">
                    Our team has received your ticket. Replies appear under My Support Tickets below.
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div className="mb-4 bg-red-500/10 border border-red-500/30 rounded-xl p-3 flex items-center gap-2 text-xs text-red-500 font-medium">
                <AlertCircle size={15} className="shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitTicket} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-text-secondary block mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                    className="w-full h-11 px-3 rounded-xl bg-surface-raised border border-border-subtle text-xs sm:text-sm text-text-primary focus:outline-none focus:border-primary-lime"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-text-secondary block mb-1.5">
                    Booking Ref (optional)
                  </label>
                  <input
                    type="text"
                    value={bookingRef}
                    onChange={(e) => setBookingRef(e.target.value)}
                    placeholder="e.g. #A1B2C3D4"
                    maxLength={64}
                    className="w-full h-11 px-3 rounded-xl bg-surface-raised border border-border-subtle text-xs sm:text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary-lime font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-text-secondary block mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary of your issue"
                  minLength={3}
                  maxLength={140}
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-raised border border-border-subtle text-xs sm:text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary-lime"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-text-secondary block mb-1.5">
                  Details
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue, pitch name, or payment details..."
                  minLength={5}
                  maxLength={2000}
                  className="w-full bg-surface-raised border border-border-subtle focus:border-primary-lime rounded-xl p-3.5 text-xs sm:text-sm text-text-primary outline-none transition-all resize-none placeholder:text-text-tertiary"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !subject.trim() || !message.trim()}
                className="w-full bg-primary-lime hover:bg-[#96E600] text-accent-text min-h-[48px] py-3 rounded-full font-bold shadow-sm shadow-primary-lime/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:shadow-none cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Submitting ticket...</span>
                  </>
                ) : (
                  <>
                    <Send size={16} />
                    <span>Submit Support Ticket</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* My Support Tickets */}
          {user && (
            <div className="bg-surface-card rounded-[16px] border border-border-subtle overflow-hidden shadow-sm">
              <div className="p-4 border-b border-border-subtle flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Ticket className="text-primary-lime shrink-0" size={19} />
                  <h2 className="text-sm font-bold text-text-primary">My Support Tickets</h2>
                </div>
                <span className="text-[11px] font-semibold text-text-tertiary">
                  {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
                </span>
              </div>

              {loadingTickets ? (
                <div className="p-6 text-center text-xs text-text-secondary flex items-center justify-center gap-2">
                  <Loader2 size={15} className="animate-spin text-primary-lime" />
                  <span>Loading your tickets...</span>
                </div>
              ) : tickets.length === 0 ? (
                <div className="p-6 text-center text-xs text-text-secondary">
                  You have not submitted any support tickets yet.
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {tickets.map((tkt) => {
                    const badge = getStatusBadge(tkt.status);
                    const catLabel =
                      CATEGORY_OPTIONS.find((c) => c.value === tkt.category)?.label ||
                      tkt.category;
                    return (
                      <div key={tkt.id} className="p-4 space-y-2 text-left">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-text-primary break-words">
                              {tkt.subject}
                            </p>
                            <p className="text-[11px] text-text-tertiary mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>{catLabel}</span>
                              {tkt.bookingId && (
                                <span className="font-mono text-text-secondary">
                                  · Ref {tkt.bookingId}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1">
                                · <Clock size={10} />
                                {new Date(tkt.createdAt).toLocaleDateString()}
                              </span>
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
                          {tkt.message}
                        </p>
                        {tkt.adminReply && (
                          <div className="mt-2 p-3 rounded-xl bg-primary-lime/10 border border-primary-lime/30 space-y-1">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary-lime">
                              Pitchly Support Reply
                            </p>
                            <p className="text-xs text-text-primary leading-relaxed whitespace-pre-wrap">
                              {tkt.adminReply}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* FAQ Section */}
          <div className="bg-surface-card rounded-[16px] border border-border-subtle overflow-hidden shadow-sm">
            <div className="p-4 border-b border-border-subtle flex items-center gap-3">
              <Book className="text-primary-lime" size={20} />
              <h2 className="text-sm font-bold text-text-primary">
                Frequently Asked Questions
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {FAQs.map((faq, index) => (
                <div key={index} className="px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === index ? null : index)}
                    className="w-full min-h-[48px] flex items-center justify-between gap-3 p-4 text-left hover:bg-surface-raised/50 rounded-[12px] transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-text-primary text-xs sm:text-sm leading-snug">
                      {faq.q}
                    </span>
                    <ChevronDown
                      size={18}
                      className={`text-slate-400 shrink-0 transition-transform duration-300 ${
                        openFaq === index ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <div
                    className={`overflow-hidden transition-all duration-300 ease-in-out ${
                      openFaq === index ? "max-h-[480px] opacity-100 pb-4" : "max-h-0 opacity-0"
                    }`}
                  >
                    <p className="px-4 text-xs sm:text-sm text-text-secondary leading-relaxed text-left">
                      {faq.a}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {isOwner && (
            <div className="bg-surface-card rounded-[16px] border border-border-subtle overflow-hidden shadow-sm">
              <div className="p-4 border-b border-border-subtle flex items-center gap-3">
                <Book className="text-primary-lime" size={20} />
                <h2 className="text-sm font-bold text-text-primary">For pitch managers</h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {OWNER_FAQS.map((faq, index) => (
                  <div key={index} className="px-2 py-1">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenOwnerFaq(openOwnerFaq === index ? null : index)
                      }
                      className="w-full min-h-[48px] flex items-center justify-between gap-3 p-4 text-left hover:bg-surface-raised/50 rounded-[12px] transition-colors cursor-pointer"
                    >
                      <span className="font-medium text-text-primary text-xs sm:text-sm leading-snug">
                        {faq.q}
                      </span>
                      <ChevronDown
                        size={18}
                        className={`text-slate-400 shrink-0 transition-transform duration-300 ${
                          openOwnerFaq === index ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <div
                      className={`overflow-hidden transition-all duration-300 ease-in-out ${
                        openOwnerFaq === index
                          ? "max-h-[480px] opacity-100 pb-4"
                          : "max-h-0 opacity-0"
                      }`}
                    >
                      <p className="px-4 text-xs sm:text-sm text-text-secondary leading-relaxed text-left">
                        {faq.a}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};
