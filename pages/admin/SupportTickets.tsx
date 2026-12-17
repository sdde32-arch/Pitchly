import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  X,
} from "lucide-react";
import { supportService } from "../../services/supportService";
import { SupportTicket, SupportTicketStatus } from "../../types/firebase";
import { useUser } from "../../context/UserContext";

const STATUS_FILTERS: Array<{ value: "ALL" | SupportTicketStatus; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];

export const SupportTickets: React.FC = () => {
  const { user } = useUser();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | SupportTicketStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState("");
  const [nextStatus, setNextStatus] = useState<SupportTicketStatus>("IN_PROGRESS");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadTickets = async () => {
    setLoading(true);
    try {
      const list = await supportService.listAllTickets();
      setTickets(list);
    } catch (err) {
      console.error("Failed to fetch support tickets:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        t.userName.toLowerCase().includes(q) ||
        t.userEmail.toLowerCase().includes(q) ||
        (t.bookingId || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      open: tickets.filter((t) => t.status === "OPEN").length,
      inProgress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
      resolved: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
    }),
    [tickets]
  );

  const openTicket = (ticket: SupportTicket) => {
    setSelected(ticket);
    setReplyText(ticket.adminReply || "");
    setNextStatus(ticket.status === "OPEN" ? "RESOLVED" : ticket.status);
  };

  const handleUpdateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    try {
      await supportService.updateTicket(selected.id, {
        status: nextStatus,
        adminReply: replyText,
        resolvedBy: user?.uid,
      });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === selected.id
            ? {
                ...t,
                status: nextStatus,
                adminReply: replyText.trim(),
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
      setToast("Support ticket updated.");
      setTimeout(() => setToast(null), 3000);
      setSelected(null);
    } catch (err) {
      console.error("Failed to update support ticket:", err);
    } finally {
      setSaving(false);
    }
  };

  const statusPillClass = (status: SupportTicketStatus) => {
    switch (status) {
      case "OPEN":
        return "bg-amber-500/15 text-amber-500 border-amber-500/30";
      case "IN_PROGRESS":
        return "bg-blue-500/15 text-blue-400 border-blue-500/30";
      case "RESOLVED":
        return "bg-emerald-500/15 text-emerald-500 border-emerald-500/30";
      case "CLOSED":
        return "bg-surface-raised text-text-secondary border-border-subtle";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2.5">
            <LifeBuoy className="text-primary-lime" size={24} />
            <span>Support Tickets</span>
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Review and reply to player and Pitch Manager support requests
          </p>
        </div>
        <button
          type="button"
          onClick={loadTickets}
          className="px-4 py-2 rounded-xl bg-surface-card border border-border-subtle hover:border-border-prominent text-xs font-bold text-text-primary inline-flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs font-bold text-emerald-500 flex items-center gap-2">
          <CheckCircle2 size={15} />
          <span>{toast}</span>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
            Open
          </p>
          <p className="text-2xl font-black text-amber-500 mt-1">{counts.open}</p>
        </div>
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
            In Progress
          </p>
          <p className="text-2xl font-black text-blue-400 mt-1">{counts.inProgress}</p>
        </div>
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
            Resolved
          </p>
          <p className="text-2xl font-black text-emerald-500 mt-1">{counts.resolved}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                statusFilter === f.value
                  ? "bg-primary-lime text-accent-text border-primary-lime"
                  : "bg-surface-card text-text-secondary border-border-subtle hover:text-text-primary"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search subject, user, ref..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-card border border-border-subtle text-xs text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary-lime"
          />
        </div>
      </div>

      {/* Ticket List */}
      <div className="rounded-2xl bg-surface-card border border-border-subtle overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-text-secondary">
            <Loader2 size={18} className="animate-spin text-primary-lime" />
            <span>Loading support tickets...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-text-secondary">
            No support tickets match your current filter.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {filtered.map((tkt) => (
              <div
                key={tkt.id}
                onClick={() => openTicket(tkt)}
                className="p-4 hover:bg-surface-raised/60 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusPillClass(
                        tkt.status
                      )}`}
                    >
                      {tkt.status.replace("_", " ")}
                    </span>
                    <span className="text-[11px] font-semibold text-text-tertiary uppercase">
                      {tkt.category.replace("_", " ")}
                    </span>
                    {tkt.bookingId && (
                      <span className="text-[11px] font-mono text-text-secondary">
                        Ref: {tkt.bookingId}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-text-primary truncate">{tkt.subject}</p>
                  <p className="text-xs text-text-secondary line-clamp-1">{tkt.message}</p>
                  <p className="text-[11px] text-text-tertiary flex items-center gap-1.5 flex-wrap">
                    <span>
                      {tkt.userName} ({tkt.userRole})
                    </span>
                    {tkt.userEmail && <span>· {tkt.userEmail}</span>}
                    <span className="inline-flex items-center gap-1">
                      · <Clock size={10} />
                      {new Date(tkt.createdAt).toLocaleString()}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openTicket(tkt);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-primary-lime/50 inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center cursor-pointer"
                >
                  <MessageSquare size={13} />
                  <span>{tkt.adminReply ? "View / Edit Reply" : "Reply"}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ticket Detail & Reply Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border-subtle">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary-lime">
                  {selected.category.replace("_", " ")}
                </span>
                <h2 className="text-base font-bold text-text-primary mt-0.5 break-words">
                  {selected.subject}
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  From {selected.userName} ({selected.userEmail || selected.userId})
                  {selected.bookingId ? ` · Booking Ref ${selected.bookingId}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg bg-surface-raised text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-surface-raised border border-border-subtle p-3.5 text-xs sm:text-sm text-text-primary whitespace-pre-wrap leading-relaxed">
              {selected.message}
            </div>

            <form onSubmit={handleUpdateTicket} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">
                  Ticket Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as SupportTicketStatus)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-raised border border-border-subtle text-xs sm:text-sm text-text-primary focus:outline-none focus:border-primary-lime"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">
                  Reply to User
                </label>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a clear response visible to the user on their Support page..."
                  maxLength={2000}
                  className="w-full p-3 rounded-xl bg-surface-raised border border-border-subtle text-xs sm:text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary-lime resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 rounded-xl border border-border-subtle text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  <span>{saving ? "Saving..." : "Save Reply & Status"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
