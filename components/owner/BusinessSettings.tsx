import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Save,
  Smartphone,
  Building,
  Loader2,
  Clock,
  TrendingUp,
  RefreshCw,
  Mail,
  Phone,
  Banknote,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Building2,
} from "lucide-react";
import { OwnerService } from "../../services/owner";
import { BusinessProfile, Turf } from "../../types";
import { useUser } from "../../context/UserContext";

export const BusinessSettings: React.FC = () => {
  const navigate = useNavigate();
  const { loading: authLoading } = useUser();
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pitches, setPitches] = useState<Turf[]>([]);
  const [pricingSuggestion, setPricingSuggestion] = useState<string>("");
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);

  const [formData, setFormData] = useState<BusinessProfile>({
    businessName: "",
    contactEmail: "",
    contactPhone: "",
    mobileMoneyNumber: "",
    operatingHours: { open: "07:00", close: "23:00" },
    paymentDetails: {
      mtnNumber: "",
      mtnAccountName: "",
      airtelNumber: "",
      airtelAccountName: "",
      acceptsCash: true,
    },
  });

  const loadSettings = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [data, turfs] = await Promise.all([
        OwnerService.getBusinessProfile(),
        OwnerService.getPitches().catch(() => [] as Turf[]),
      ]);
      setFormData({
        ...data,
        operatingHours: data.operatingHours || { open: "07:00", close: "23:00" },
        paymentDetails: data.paymentDetails || {
          mtnNumber: "",
          mtnAccountName: "",
          airtelNumber: "",
          airtelAccountName: "",
          acceptsCash: true,
        },
      });
      setPitches(turfs || []);
    } catch (e) {
      console.error("Failed to load venue settings:", e);
      setLoadError("Could not load your venue settings. Check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      void loadSettings();
    }
  }, [authLoading]);

  const handleChange = (field: keyof BusinessProfile, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (saved) setSaved(false);
    if (saveError) setSaveError(null);
  };

  const handleHoursChange = (type: "open" | "close", value: string) => {
    setFormData((prev) => ({
      ...prev,
      operatingHours: { ...prev.operatingHours, [type]: value },
    }));
    if (saved) setSaved(false);
    if (saveError) setSaveError(null);
  };

  const handleGetPricingSuggestion = async () => {
    setLoadingSuggestion(true);
    setPricingSuggestion("");
    let stats = { occupancyRate: 45 };
    let firstTurfLocation = pitches[0]?.location || "Kampala, Uganda";
    try {
      const dashboard = await OwnerService.getDashboardStats();
      if (dashboard) {
        stats = dashboard;
      }
    } catch (e) {
      console.warn("Could not load stats for benchmark:", e);
    }
    const suggestion =
      stats.occupancyRate < 40
        ? `At ${stats.occupancyRate}% current occupancy in ${firstTurfLocation}, consider competitive weekday daytime rates around UGX 90,000/hr and evening prime slots around UGX 110,000/hr to build repeat bookings.`
        : `With ${stats.occupancyRate}% occupancy in ${firstTurfLocation}, prime evening slots (18:00–21:00) typically support UGX 130,000/hr while keeping weekday mornings accessible.`;
    setPricingSuggestion(suggestion);
    setLoadingSuggestion(false);
  };

  const handleSave = async () => {
    setSaveError(null);
    const openTime = formData.operatingHours?.open || "07:00";
    const closeTime = formData.operatingHours?.close || "23:00";
    if (openTime >= closeTime) {
      setSaveError("Closing time must be later than opening time.");
      return;
    }

    setIsSaving(true);
    try {
      await OwnerService.updateBusinessProfile(formData);
      setSaved(true);
      setTimeout(() => setSaved(false), 3500);
    } catch (e) {
      console.error(e);
      setSaveError("Failed to save settings. Please check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-4xl w-full">
        <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle h-44 animate-pulse" />
        <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle h-44 animate-pulse" />
        <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle h-52 animate-pulse" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-4xl w-full bg-surface-card border border-status-error/40 rounded-2xl p-6 text-center space-y-3">
        <AlertCircle size={28} className="mx-auto text-status-error" />
        <p className="text-sm font-bold text-text-primary">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadSettings()}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fadeIn font-sans max-w-4xl w-full">
      {/* Compact Save Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-card border border-border-subtle rounded-2xl p-4 shadow-xs">
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-text-primary">
            Venue Profile &amp; Direct Settlement Details
          </p>
          <p className="text-xs text-text-secondary mt-0.5">
            Changes update player booking receipts and your default Mobile Money payment details.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="min-h-[44px] px-5 py-2.5 bg-cta-bg hover:bg-cta-bg-hover text-cta-text font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-50 shrink-0"
        >
          {isSaving ? (
            <Loader2 size={16} className="animate-spin" />
          ) : saved ? (
            <CheckCircle2 size={16} />
          ) : (
            <Save size={16} />
          )}
          <span>{isSaving ? "Saving..." : saved ? "Changes Saved" : "Save Changes"}</span>
        </button>
      </div>

      {saveError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-status-error-tint border border-status-error/40 text-status-error text-xs font-bold flex items-center gap-2"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {saved && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-status-success-tint border border-status-success/40 text-status-success text-xs font-bold flex items-center gap-2"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>Venue settings saved successfully.</span>
        </div>
      )}

      {/* SECTION 1: BUSINESS & CONTACT INFO */}
      <div className="bg-surface-card rounded-2xl p-4 sm:p-6 border border-border-subtle space-y-5 shadow-xs">
        <div className="border-b border-border-subtle pb-3">
          <h2 className="text-sm sm:text-base font-extrabold text-text-primary flex items-center gap-2">
            <Building size={16} className="text-[#38BDF8]" />
            <span>Business Information</span>
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Details shown to players on booking confirmations and venue contact cards.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block">
              Business / Arena Name
            </label>
            <div className="flex items-center bg-surface-raised rounded-xl px-3.5 border border-border-subtle focus-within:border-border-prominent min-h-[46px]">
              <Building size={16} className="text-text-tertiary mr-2.5 shrink-0" />
              <input
                type="text"
                value={formData.businessName}
                onChange={(e) => handleChange("businessName", e.target.value)}
                placeholder="e.g. Kampala Central Sports Complex"
                className="bg-transparent w-full text-sm sm:text-base font-bold outline-none text-text-primary placeholder:text-text-tertiary"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block">
              Contact Email
            </label>
            <div className="flex items-center bg-surface-raised rounded-xl px-3.5 border border-border-subtle focus-within:border-border-prominent min-h-[46px]">
              <Mail size={16} className="text-text-tertiary mr-2.5 shrink-0" />
              <input
                type="email"
                value={formData.contactEmail}
                onChange={(e) => handleChange("contactEmail", e.target.value)}
                placeholder="manager@sportscomplex.ug"
                className="bg-transparent w-full text-sm sm:text-base font-bold outline-none text-text-primary placeholder:text-text-tertiary"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block">
              Contact Phone (Player Inquiries)
            </label>
            <div className="flex items-center bg-surface-raised rounded-xl px-3.5 border border-border-subtle focus-within:border-border-prominent min-h-[46px]">
              <Phone size={16} className="text-text-tertiary mr-2.5 shrink-0" />
              <input
                type="tel"
                value={formData.contactPhone}
                onChange={(e) => handleChange("contactPhone", e.target.value)}
                placeholder="e.g. 0772 123 456"
                className="bg-transparent w-full text-sm sm:text-base font-bold outline-none text-text-primary placeholder:text-text-tertiary"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: OPERATING HOURS & PITCH RATES */}
      <div className="bg-surface-card rounded-2xl p-4 sm:p-6 border border-border-subtle space-y-5 shadow-xs">
        <div className="border-b border-border-subtle pb-3">
          <h2 className="text-sm sm:text-base font-extrabold text-text-primary flex items-center gap-2">
            <Clock size={16} className="text-primary-lime" />
            <span>Operating Schedule &amp; Pitch Rates</span>
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Default daily operating window for your venue. Hourly rates and deposit percentages are configured per pitch.
          </p>
        </div>

        <div className="space-y-5">
          {/* Operating Hours */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block">
              Daily Facility Hours
            </label>
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex-1 flex items-center bg-surface-raised rounded-xl px-3 border border-border-subtle focus-within:border-border-prominent min-h-[46px]">
                <Clock size={15} className="text-text-tertiary mr-2 shrink-0" />
                <input
                  type="time"
                  value={formData.operatingHours.open}
                  onChange={(e) => handleHoursChange("open", e.target.value)}
                  className="bg-transparent w-full text-sm sm:text-base font-bold outline-none text-text-primary tabular-nums"
                />
              </div>
              <span className="text-xs font-bold text-text-tertiary uppercase">to</span>
              <div className="flex-1 flex items-center bg-surface-raised rounded-xl px-3 border border-border-subtle focus-within:border-border-prominent min-h-[46px]">
                <Clock size={15} className="text-text-tertiary mr-2 shrink-0" />
                <input
                  type="time"
                  value={formData.operatingHours.close}
                  onChange={(e) => handleHoursChange("close", e.target.value)}
                  className="bg-transparent w-full text-sm sm:text-base font-bold outline-none text-text-primary tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Per-Pitch Pricing Summary */}
          <div className="space-y-3 pt-4 border-t border-border-subtle">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                  Active Pitch Hourly Rates
                </p>
                <p className="text-[11px] text-text-tertiary">
                  Edit individual pitch prices, deposit rules, or hold windows directly in Facilities.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGetPricingSuggestion}
                disabled={loadingSuggestion}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-raised hover:bg-border-subtle text-text-primary border border-border-subtle rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto"
              >
                {loadingSuggestion ? (
                  <RefreshCw size={13} className="animate-spin" />
                ) : (
                  <TrendingUp size={13} className="text-primary-lime" />
                )}
                <span>Kampala Rate Benchmark</span>
              </button>
            </div>

            {pitches.length === 0 ? (
              <div className="rounded-xl bg-surface-raised border border-border-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-text-secondary">
                  No pitches listed yet. Add your first pitch to set its hourly UGX rate.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/owner/add-pitch")}
                  className="min-h-[40px] px-3.5 rounded-lg bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Building2 size={14} />
                  <span>Add Pitch</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-raised overflow-hidden">
                {pitches.map((turf) => (
                  <div
                    key={turf.id}
                    className="px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-text-primary truncate">
                        {turf.name}
                      </p>
                      <p className="text-[11px] text-text-secondary tabular-nums">
                        UGX {Number(turf.pricePerHour || 0).toLocaleString()} / hr
                        {turf.location ? ` · ${turf.location}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/owner/edit-pitch/${turf.id}`)}
                      className="min-h-[38px] px-3 rounded-lg bg-surface-card hover:bg-border-subtle border border-border-subtle text-xs font-bold text-text-primary inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>Edit Rate</span>
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {pricingSuggestion && (
              <div className="bg-surface-raised border border-border-prominent rounded-xl p-3.5 flex gap-3">
                <TrendingUp size={17} className="text-primary-lime shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-primary block">
                    Occupancy &amp; Pricing Benchmark
                  </span>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {pricingSuggestion}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 3: DIRECT MOBILE MONEY ACCOUNTS */}
      <div className="bg-surface-card rounded-2xl p-5 sm:p-6 border border-border-subtle space-y-6 shadow-xs">
        <div className="border-b border-border-subtle pb-3">
          <h2 className="text-sm sm:text-base font-extrabold text-text-primary flex items-center gap-2">
            <Smartphone size={16} className="text-[#FACC15]" />
            <span>Direct Mobile Money Accounts</span>
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Players send MTN MoMo and Airtel Money deposits directly to these numbers when booking your pitches.
          </p>
        </div>

        {/* Payment Channels Grid */}
        <div className="space-y-5">
          {/* MTN MoMo */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
                MTN Mobile Money
              </span>
              <span className="text-[10px] text-text-tertiary">· Uganda (+256)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-text-secondary block mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 0772 000 111"
                  value={formData.paymentDetails?.mtnNumber || ""}
                  onChange={(e) => {
                    setFormData((prev) => ({
                      ...prev,
                      paymentDetails: {
                        ...prev.paymentDetails!,
                        mtnNumber: e.target.value,
                      },
                    }));
                    if (saved) setSaved(false);
                  }}
                  className="w-full bg-surface-raised rounded-lg px-3.5 h-11 min-h-[44px] border border-border-subtle text-sm sm:text-base font-bold text-text-primary outline-none focus:border-[#EAB308] placeholder:text-text-tertiary transition-all"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-text-secondary block mb-1">
                  Registered Account Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. JOHN DOE"
                  value={formData.paymentDetails?.mtnAccountName || ""}
                  onChange={(e) => {
                    setFormData((prev) => ({
                      ...prev,
                      paymentDetails: {
                        ...prev.paymentDetails!,
                        mtnAccountName: e.target.value,
                      },
                    }));
                    if (saved) setSaved(false);
                  }}
                  className="w-full bg-surface-raised rounded-lg px-3.5 h-11 min-h-[44px] border border-border-subtle text-sm sm:text-base font-bold text-text-primary outline-none focus:border-[#EAB308] placeholder:text-text-tertiary transition-all"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-border-subtle pt-4 space-y-2.5">
            {/* Airtel Money */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
                Airtel Money
              </span>
              <span className="text-[10px] text-text-tertiary">· Uganda (+256)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-text-secondary block mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 0752 000 222"
                  value={formData.paymentDetails?.airtelNumber || ""}
                  onChange={(e) => {
                    setFormData((prev) => ({
                      ...prev,
                      paymentDetails: {
                        ...prev.paymentDetails!,
                        airtelNumber: e.target.value,
                      },
                    }));
                    if (saved) setSaved(false);
                  }}
                  className="w-full bg-surface-raised rounded-lg px-3.5 h-11 min-h-[44px] border border-border-subtle text-sm sm:text-base font-bold text-text-primary outline-none focus:border-[#EF4444] placeholder:text-text-tertiary transition-all"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-text-secondary block mb-1">
                  Registered Account Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. JANE DOE"
                  value={formData.paymentDetails?.airtelAccountName || ""}
                  onChange={(e) => {
                    setFormData((prev) => ({
                      ...prev,
                      paymentDetails: {
                        ...prev.paymentDetails!,
                        airtelAccountName: e.target.value,
                      },
                    }));
                    if (saved) setSaved(false);
                  }}
                  className="w-full bg-surface-raised rounded-lg px-3.5 h-11 min-h-[44px] border border-border-subtle text-sm sm:text-base font-bold text-text-primary outline-none focus:border-[#EF4444] placeholder:text-text-tertiary transition-all"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Cash on Arrival Toggle */}
        <div className="pt-4 border-t border-border-subtle">
          <label className="flex items-center justify-between p-4 bg-surface-raised rounded-xl border border-border-subtle hover:border-border-prominent transition-all cursor-pointer select-none">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-surface-card flex items-center justify-center text-[#16A34A] border border-border-subtle shrink-0">
                <Banknote size={18} />
              </div>
              <div>
                <span className="text-xs font-bold text-text-primary block">
                  Allow Pay On Arrival (Cash)
                </span>
                <span className="text-[11px] text-text-tertiary">
                  Players can reserve a slot and settle payment directly at the pitch gate.
                </span>
              </div>
            </div>

            <div className="relative inline-flex items-center shrink-0 ml-4">
              <input
                type="checkbox"
                checked={formData.paymentDetails?.acceptsCash || false}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    paymentDetails: {
                      ...prev.paymentDetails!,
                      acceptsCash: e.target.checked,
                    },
                  }));
                  if (saved) setSaved(false);
                }}
                className="sr-only"
              />
              <div
                className={`w-11 h-6 rounded-full transition-colors ${
                  formData.paymentDetails?.acceptsCash
                    ? "bg-primary-lime"
                    : "bg-surface-card border border-border-subtle"
                }`}
              />
              <div
                className={`absolute left-0.5 top-0.5 w-5 h-5 bg-black rounded-full transition-transform shadow-xs ${
                  formData.paymentDetails?.acceptsCash ? "translate-x-5" : ""
                }`}
              />
            </div>
          </label>
        </div>
      </div>
    </div>
  );
};
