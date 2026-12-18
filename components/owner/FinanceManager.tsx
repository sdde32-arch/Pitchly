import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { TAB_SPRING } from "../../utils/motion";
import { OwnerService } from "../../services/owner";
import { refundService } from "../../services/refundService";
import { RefundRequest, RefundRequestStatus } from "../../types/firebase";
import { useUser } from "../../context/UserContext";
import {
  DollarSign,
  TrendingUp,
  Wallet,
  CreditCard,
  Clock,
  CheckCircle2,
  Calendar,
  ArrowDownLeft,
  ChevronRight,
  Info,
  AlertCircle,
  AlertTriangle,
  Building,
  ShieldCheck,
  Smartphone,
  Search,
  Filter,
  Check,
  ExternalLink,
  RotateCcw,
  Loader2,
  X,
  Image as ImageIcon,
} from "lucide-react";

export const FinanceManager: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile, loading: authLoading } = useUser();
  const ownerId = userProfile?.id || user?.uid || "";
  const [financials, setFinancials] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterMethod, setFilterMethod] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Refund Requests state
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [activeRefundAction, setActiveRefundAction] = useState<{
    request: RefundRequest;
    targetStatus: RefundRequestStatus;
  } | null>(null);
  const [refundTxRefInput, setRefundTxRefInput] = useState("");
  const [refundNotesInput, setRefundNotesInput] = useState("");
  const [updatingRefund, setUpdatingRefund] = useState(false);
  const [refundFeedback, setRefundFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading) loadFinancials();
  }, [authLoading]);

  useEffect(() => {
    if (!ownerId) return;
    const unsub = refundService.subscribeByOwner(ownerId, (list) => {
      setRefundRequests(list);
    });
    return () => unsub();
  }, [ownerId]);

  const loadFinancials = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setFinancials(await OwnerService.getFinancials());
    } catch (e) {
      console.error("Error loading financials:", e);
      setLoadError("Could not load financial records. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const rawTransactions: any[] = financials?.transactions || [];

  // Count duplicate MoMo transaction references across distinct bookings
  const txRefCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const txn of rawTransactions) {
      const ref = String(txn.transactionRef || "").trim().toUpperCase();
      if (ref.length >= 6) {
        counts.set(ref, (counts.get(ref) || 0) + 1);
      }
    }
    return counts;
  }, [rawTransactions]);

  if (loading) {
    return (
      <div className="space-y-4 md:space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle h-28 animate-pulse" />
          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle h-28 animate-pulse" />
          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle h-28 animate-pulse" />
          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle h-28 animate-pulse" />
        </div>
        <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle h-64 animate-pulse" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-surface-card border border-status-error/40 rounded-2xl p-6 text-center space-y-3">
        <AlertCircle size={28} className="mx-auto text-status-error" />
        <p className="text-sm font-bold text-text-primary">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadFinancials()}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const confirmedRevenue = financials?.confirmedRevenue || 0;
  const pendingRevenue = financials?.pendingRevenue || 0;
  const confirmedCount = financials?.confirmedCount || 0;
  const pendingCount = financials?.pendingCount || 0;

  const momoRevenue = financials?.momoRevenue || 0;
  const airtelRevenue = financials?.airtelRevenue || 0;
  const cashRevenue = financials?.cashRevenue || 0;

  const handleConfirmRefundUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRefundAction || updatingRefund) return;
    setUpdatingRefund(true);
    setRefundFeedback(null);
    try {
      await refundService.updateStatus(activeRefundAction.request.id, {
        status: activeRefundAction.targetStatus,
        ownerNotes: refundNotesInput.trim() || undefined,
        refundTxRef: refundTxRefInput.trim() || undefined,
        reviewedBy: ownerId,
      });
      setRefundFeedback({
        type: "success",
        text: `Refund request for ${activeRefundAction.request.playerName} marked as ${activeRefundAction.targetStatus.toLowerCase()}.`,
      });
      setActiveRefundAction(null);
      setRefundTxRefInput("");
      setRefundNotesInput("");
    } catch (err: any) {
      console.error("Failed to update refund status:", err);
      setRefundFeedback({
        type: "error",
        text: err?.message || "Could not update refund request. Please try again.",
      });
    } finally {
      setUpdatingRefund(false);
    }
  };

  const filteredTransactions = rawTransactions.filter((txn) => {
    const matchesMethod =
      filterMethod === "ALL" ||
      (filterMethod === "MTN" && (txn.paymentMethod?.includes("MTN") || txn.paymentMethod?.includes("MOBILE_MONEY"))) ||
      (filterMethod === "AIRTEL" && txn.paymentMethod?.includes("AIRTEL")) ||
      (filterMethod === "CASH" && (txn.paymentMethod?.includes("CASH") || !txn.paymentMethod)) ||
      (filterMethod === "PENDING" && txn.status === "PAYMENT_SUBMITTED");

    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      txn.turfName?.toLowerCase().includes(q) ||
      txn.userName?.toLowerCase().includes(q) ||
      txn.transactionRef?.toLowerCase().includes(q) ||
      txn.playerPhone?.includes(q);

    return matchesMethod && matchesSearch;
  });

  const getMethodBadge = (method: string) => {
    const m = (method || "").toUpperCase();
    if (m.includes("MTN") || m.includes("MOBILE_MONEY")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-[#FACC15]/15 text-[#FACC15] border border-[#FACC15]/30">
          <Smartphone size={10} /> MTN MoMo
        </span>
      );
    }
    if (m.includes("AIRTEL")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30">
          <Smartphone size={10} /> Airtel Money
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-surface-raised text-text-secondary border border-border-subtle">
        <DollarSign size={10} /> Cash at Venue
      </span>
    );
  };

  const getStatusBadge = (status: string, paymentStatus: string) => {
    if (status === "CONFIRMED" || status === "CHECKED_IN" || status === "COMPLETED" || paymentStatus === "PAID") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30">
          <CheckCircle2 size={11} /> Settled Direct
        </span>
      );
    }
    if (status === "DEPOSIT_PAID" || paymentStatus === "PARTIAL") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30">
          <Check size={11} /> Deposit Received
        </span>
      );
    }
    if (status === "PAYMENT_SUBMITTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#FACC15]/15 text-[#CA8A04] dark:text-[#FACC15] border border-[#FACC15]/30">
          <Clock size={11} /> Needs Verification
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-surface-raised text-text-tertiary border border-border-subtle">
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn font-sans w-full">
      {/* DIRECT SETTLEMENT SUMMARY BANNER */}
      <div className="bg-surface-card border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-xs relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight flex items-center gap-2">
              <ShieldCheck size={18} className="text-primary-lime shrink-0" />
              <span>Direct Payment Ledger</span>
            </h2>
            <p className="text-xs text-text-secondary leading-relaxed">
              Players pay your MTN Mobile Money number, Airtel Money number, or in cash at your venue directly. Pitchly
              tracks every booking amount, payment reference, and refund request below.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate("/owner?tab=Settings")}
            className="min-h-[44px] px-4 py-2.5 bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-center gap-2 shrink-0 transition-all cursor-pointer active:scale-95"
          >
            <Building size={14} className="text-primary-lime" />
            <span>Edit MoMo Numbers</span>
            <ChevronRight size={14} className="text-text-tertiary" />
          </button>
        </div>
      </div>

      {refundFeedback && (
        <div
          role={refundFeedback.type === "error" ? "alert" : "status"}
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            refundFeedback.type === "success"
              ? "bg-status-success-tint border-status-success/40 text-status-success"
              : "bg-status-error-tint border-status-error/40 text-status-error"
          }`}
        >
          <span className="flex items-center gap-2">
            {refundFeedback.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            {refundFeedback.text}
          </span>
          <button
            type="button"
            onClick={() => setRefundFeedback(null)}
            aria-label="Dismiss notice"
            className="p-1 rounded-md hover:bg-black/10 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* METRIC KPI BENTO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Confirmed Revenue */}
        <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 card-premium-hover flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">
              Confirmed Direct Revenue
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#22C55E]/10 text-[#22C55E] flex items-center justify-center border border-[#22C55E]/20">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight tabular-nums">
              UGX {confirmedRevenue.toLocaleString()}
            </span>
            <p className="text-[11px] text-[#15803D] dark:text-[#22C55E] font-semibold mt-0.5 tabular-nums">
              Across {confirmedCount} confirmed matches
            </p>
          </div>
        </div>

        {/* Card 2: Pending Manager Verification */}
        <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 card-premium-hover flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">
              Pending Verification
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FACC15]/10 text-[#CA8A04] dark:text-[#FACC15] flex items-center justify-center border border-[#FACC15]/20">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-[#CA8A04] dark:text-[#FACC15] tracking-tight tabular-nums">
              UGX {pendingRevenue.toLocaleString()}
            </span>
            <div className="flex items-center justify-between mt-1">
              <p className="text-[11px] text-text-tertiary tabular-nums">
                {pendingCount} awaiting approval
              </p>
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigate("/owner?tab=Today")}
                  className="text-[11px] font-bold text-primary-lime hover:underline cursor-pointer"
                >
                  Open Desk &rarr;
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Card 3: Mobile Money Volume (MTN + Airtel) */}
        <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 card-premium-hover flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">
              Direct Mobile Money
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#38BDF8]/10 text-[#38BDF8] flex items-center justify-center border border-[#38BDF8]/20">
              <Smartphone size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight tabular-nums">
              UGX {(momoRevenue + airtelRevenue).toLocaleString()}
            </span>
            <div className="flex items-center gap-2 mt-1 text-[10px] text-text-tertiary tabular-nums">
              <span>MTN: UGX {momoRevenue.toLocaleString()}</span>
              <span>·</span>
              <span>Airtel: UGX {airtelRevenue.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Cash at Venue */}
        <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 card-premium-hover flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">
              Direct Cash at Pitch
            </span>
            <div className="w-8 h-8 rounded-lg bg-surface-raised text-text-secondary flex items-center justify-center border border-border-subtle">
              <Wallet size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight tabular-nums">
              UGX {cashRevenue.toLocaleString()}
            </span>
            <p className="text-[11px] text-text-tertiary mt-0.5">
              Settled directly at facility gates
            </p>
          </div>
        </div>
      </div>

      {/* PLAYER REFUND REQUESTS QUEUE */}
      {refundRequests.length > 0 && (
        <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-6 card-elevated space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
                <RotateCcw size={17} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                  Player Refund Requests ({refundRequests.length})
                </h3>
                <p className="text-[11px] text-text-tertiary">
                  Review player refund requests and log outbound Mobile Money refund references
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {refundRequests.map((req) => {
              const isTerminal = req.status === "COMPLETED";
              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-surface-raised/70 border border-border-subtle p-4 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-text-primary">
                          {req.playerName}
                        </span>
                        <span className="text-xs font-mono font-bold text-primary-lime">
                          UGX {req.amount.toLocaleString()}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            req.status === "COMPLETED"
                              ? "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30"
                              : req.status === "APPROVED"
                              ? "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30"
                              : req.status === "REJECTED"
                              ? "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30"
                              : "bg-[#FACC15]/15 text-[#FACC15] border-[#FACC15]/30"
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-text-secondary">
                        {req.pitchName} · Send to <strong className="text-text-primary">{req.network}</strong>{" "}
                        <span className="font-mono">{req.momoPhone}</span>
                      </p>
                      <p className="text-xs text-text-primary pt-1">{req.reason}</p>
                      {req.refundTxRef && (
                        <p className="text-[11px] font-mono text-[#22C55E]">
                          Outbound Refund Ref: {req.refundTxRef}
                        </p>
                      )}
                      {req.ownerNotes && (
                        <p className="text-[11px] text-text-secondary">
                          Manager note: {req.ownerNotes}
                        </p>
                      )}
                    </div>

                    {!isTerminal && (
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {req.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTxRefInput("");
                              setRefundNotesInput(req.ownerNotes || "");
                              setActiveRefundAction({ request: req, targetStatus: "APPROVED" });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30 text-xs font-bold cursor-pointer hover:bg-[#38BDF8]/25"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRefundTxRefInput(req.refundTxRef || "");
                            setRefundNotesInput(req.ownerNotes || "");
                            setActiveRefundAction({ request: req, targetStatus: "COMPLETED" });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-primary-lime text-accent-text text-xs font-extrabold cursor-pointer hover:bg-[#96E600]"
                        >
                          Mark Refunded
                        </button>
                        {req.status !== "REJECTED" && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTxRefInput("");
                              setRefundNotesInput(req.ownerNotes || "");
                              setActiveRefundAction({ request: req, targetStatus: "REJECTED" });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 text-xs font-bold cursor-pointer hover:bg-[#EF4444]/25"
                          >
                            Decline
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* REVENUE TRANSACTIONS LEDGER */}
      <div className="bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-6 card-elevated space-y-4">
        {/* Ledger Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
              Direct Payment Transactions ({filteredTransactions.length})
            </h3>
            <p className="text-[11px] text-text-tertiary">
              All direct reservations logged across your sports facilities
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player, pitch, TxID..."
                className="w-full bg-surface-raised border border-border-subtle text-text-primary rounded-xl pl-9 pr-3 py-2 text-xs font-medium outline-none focus:border-border-prominent placeholder:text-text-tertiary"
              />
            </div>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl tab-track-premium flex-wrap max-w-full">
          {[
            { id: "ALL", label: "All Direct Payments" },
            { id: "MTN", label: "MTN MoMo" },
            { id: "AIRTEL", label: "Airtel Money" },
            { id: "CASH", label: "Cash at Pitch" },
            { id: "PENDING", label: `Pending Verification (${pendingCount})` },
          ].map((f) => {
            const isSelected = filterMethod === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMethod(f.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? "text-black font-extrabold"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="owner-finance-filter"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-primary-lime tab-active-lime-shadow pointer-events-none"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>

        {/* Transaction Rows */}
        {filteredTransactions.length === 0 ? (
          <div className="p-12 text-center text-text-secondary bg-surface-raised/40 rounded-xl border border-border-subtle">
            <CreditCard size={36} className="mx-auto mb-2.5 opacity-40 text-text-tertiary" />
            <p className="text-xs font-bold uppercase tracking-wider text-text-primary">
              No matching direct transactions found
            </p>
            <p className="text-[11px] text-text-tertiary mt-1">
              Transactions will appear here when players book your facilities.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTransactions.map((txn) => (
              <div
                key={txn.id}
                className="bg-surface-raised/60 hover:bg-surface-raised rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border-subtle hover:border-border-prominent transition-all shadow-xs"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-surface-card border border-border-subtle flex items-center justify-center shrink-0 text-text-secondary mt-0.5 sm:mt-0">
                    <ArrowDownLeft size={18} className="text-primary-lime" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs sm:text-sm font-extrabold text-text-primary truncate">
                        {txn.turfName}
                      </p>
                      {getMethodBadge(txn.paymentMethod)}
                      {getStatusBadge(txn.status, txn.paymentStatus)}
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Booked by <strong className="text-text-primary">{txn.userName}</strong>
                      {txn.playerPhone ? ` (${txn.playerPhone})` : ""} · Kickoff: {txn.date} at {txn.time}
                    </p>
                    {txn.transactionRef && (
                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        <p className="text-[10px] text-text-tertiary font-mono">
                          MoMo Ref / TxID: <span className="text-[#FACC15]">{txn.transactionRef}</span>
                        </p>
                        {(txRefCounts.get(String(txn.transactionRef).trim().toUpperCase()) || 0) > 1 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30">
                            <AlertTriangle size={10} /> Duplicate TxID
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-border-subtle/50 shrink-0 gap-1.5">
                  <span className="text-sm sm:text-base font-black text-text-primary tabular-nums">
                    +UGX {(txn.amount || 0).toLocaleString()}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {txn.paymentProofUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewProofUrl(txn.paymentProofUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-card hover:bg-border-subtle border border-border-subtle text-[11px] font-bold text-text-primary cursor-pointer transition-colors"
                      >
                        <ImageIcon size={11} className="text-primary-lime" />
                        <span>Screenshot</span>
                      </button>
                    )}
                    {txn.status === "PAYMENT_SUBMITTED" ? (
                      <button
                        type="button"
                        onClick={() => navigate("/owner?tab=Today")}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-lime hover:underline cursor-pointer"
                      >
                        <span>Verify on Desk</span>
                        <ExternalLink size={11} />
                      </button>
                    ) : (
                      <span className="text-[10px] text-text-tertiary">Direct Settlement</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Refund Status Action Modal */}
      {activeRefundAction && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveRefundAction(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
              <h3 className="text-sm font-extrabold text-text-primary">
                {activeRefundAction.targetStatus === "COMPLETED"
                  ? "Mark Refund Completed"
                  : activeRefundAction.targetStatus === "APPROVED"
                  ? "Approve Refund Request"
                  : "Decline Refund Request"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveRefundAction(null)}
                className="p-1.5 rounded-lg bg-surface-raised text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="rounded-xl bg-surface-raised p-3 text-xs space-y-1">
              <p className="font-bold text-text-primary">
                {activeRefundAction.request.playerName} · UGX{" "}
                {activeRefundAction.request.amount.toLocaleString()}
              </p>
              <p className="text-text-secondary">
                {activeRefundAction.request.network} {activeRefundAction.request.momoPhone}
              </p>
            </div>

            <form onSubmit={handleConfirmRefundUpdate} className="space-y-3">
              {activeRefundAction.targetStatus === "COMPLETED" && (
                <div>
                  <label className="text-xs font-semibold text-text-secondary block mb-1">
                    Outbound Mobile Money Refund Reference
                  </label>
                  <input
                    type="text"
                    value={refundTxRefInput}
                    onChange={(e) => setRefundTxRefInput(e.target.value)}
                    placeholder="e.g. MP260412.1234.A12345"
                    required
                    maxLength={64}
                    className="w-full h-10 px-3 rounded-xl bg-surface-raised border border-border-subtle text-xs text-text-primary font-mono focus:outline-none focus:border-primary-lime"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1">
                  Note for Player (optional)
                </label>
                <textarea
                  rows={3}
                  value={refundNotesInput}
                  onChange={(e) => setRefundNotesInput(e.target.value)}
                  placeholder="Add transfer details or explanation..."
                  maxLength={1000}
                  className="w-full p-2.5 rounded-xl bg-surface-raised border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-primary-lime resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveRefundAction(null)}
                  className="px-3.5 py-2 rounded-xl bg-surface-raised text-text-secondary text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingRefund}
                  className="px-4 py-2 rounded-xl bg-primary-lime hover:bg-[#96E600] text-accent-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {updatingRefund && <Loader2 size={13} className="animate-spin" />}
                  <span>Save Update</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Payment Proof Screenshot Lightbox */}
      {previewProofUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-surface-card border border-border-subtle p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <ImageIcon size={16} className="text-primary-lime" />
                <h3 className="text-sm font-extrabold text-text-primary">
                  Deposit Payment Screenshot
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="p-1.5 rounded-lg bg-surface-raised text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-surface-raised border border-border-subtle flex items-center justify-center max-h-[70vh]">
              <img
                src={previewProofUrl}
                alt="Payment proof screenshot"
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
