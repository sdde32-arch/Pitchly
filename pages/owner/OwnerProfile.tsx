import React, { useState, useRef, useEffect } from "react";
import { Layout } from "../../components/Layout";
import { useUser } from "../../context/UserContext";
import { OwnerService } from "../../services/owner";
import {
  Camera,
  Edit2,
  MapPin,
  Phone,
  Mail,
  Save,
  X,
  Building,
  CheckCircle2,
  Shield,
  ArrowLeft,
  Building2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { compressImage } from "../../utils/compressImage";

export const OwnerProfile: React.FC = () => {
  const { user, userProfile, updateProfile, isOwner } = useUser();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [formData, setFormData] = useState({
    name: userProfile?.name || "",
    phone: userProfile?.phone || "",
  });

  const displayEmail = user?.email || userProfile?.email || "";

  const initials = (userProfile?.name || user?.displayName || "Pitch Manager")
    .split(" ")
    .map((n: string) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "PM";

  useEffect(() => {
    setAvatarError(false);
  }, [userProfile?.avatar]);

  useEffect(() => {
    if (userProfile) {
      setFormData({
        name: userProfile.name || "",
        phone: userProfile.phone || "",
      });
    }
  }, [userProfile]);

  const [businessProfile, setBusinessProfile] = useState<any>(null);

  useEffect(() => {
    if (isOwner) {
      OwnerService.getBusinessProfile()
        .then((profile) => {
          setBusinessProfile(profile);
        })
        .catch((err) => {
          console.warn("Failed to load business profile on OwnerProfile screen", err);
        });
    }
  }, [isOwner]);

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      await updateProfile({
        name: formData.name.trim(),
        phone: formData.phone.trim(),
      });
      setIsEditing(false);
      setFeedback({ type: "success", text: "Manager profile updated." });
    } catch (err: any) {
      console.error("Failed to update manager profile:", err);
      setFeedback({
        type: "error",
        text: err?.message || "Could not save profile changes. Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setFeedback(null);
    try {
      // Resize avatar with compressImage before saving.
      // This is the only place where a small data URL may be stored; users collection avatar field.
      const compressedBlob = await compressImage(file, {
        maxDimension: 256,
        maxBytes: 40000,
        quality: 0.75,
        minQuality: 0.5,
      });
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Could not read compressed image."));
        };
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.readAsDataURL(compressedBlob);
      });
      setAvatarError(false);
      await updateProfile({ avatar: dataUrl });
      setFeedback({ type: "success", text: "Profile photo updated." });
    } catch (err: any) {
      console.error("Avatar update error:", err);
      setFeedback({
        type: "error",
        text: err?.message || "Could not update profile photo. Please use a JPG, PNG, or WebP image.",
      });
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  };

  return (
    <Layout>
      <div className="min-h-full bg-app-base text-text-primary font-sans p-3 sm:p-4 md:p-6 max-w-4xl mx-auto pb-24 animate-fadeIn">
        {/* Navigation */}
        <button
          type="button"
          onClick={() => navigate('/owner?tab=Today')}
          className="inline-flex items-center text-xs font-bold text-text-secondary hover:text-text-primary transition-colors mb-4 cursor-pointer"
        >
          <ArrowLeft size={14} className="mr-1.5" /> Back to Operations Desk
        </button>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`mb-4 p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              feedback.type === "success"
                ? "bg-status-success-tint border-status-success/40 text-status-success"
                : "bg-status-error-tint border-status-error/40 text-status-error"
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
              {feedback.text}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notice"
              className="p-1 rounded-md hover:bg-black/10 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Profile Card */}
        <div className="bg-surface-card rounded-2xl border border-border-subtle overflow-hidden shadow-sm">
          {/* Cover Header Banner */}
          <div className="h-28 sm:h-36 bg-gradient-to-r from-surface-raised via-[#38BDF8]/15 to-primary-lime/10 border-b border-border-subtle relative" />

          {/* Profile Header Row */}
          <div className="px-4 sm:px-6 pb-6 relative">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 mb-4">
              <div className="flex items-end gap-3 sm:gap-4">
                <div className="relative group">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-4 border-surface-card bg-surface-raised shadow-md flex items-center justify-center">
                    {!userProfile?.avatar || avatarError ? (
                      <div className="w-full h-full bg-surface-raised flex items-center justify-center text-primary-lime font-black text-2xl uppercase tracking-wider select-none">
                        {initials}
                      </div>
                    ) : (
                      <img
                        src={userProfile.avatar}
                        alt="Profile"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={() => setAvatarError(true)}
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-1.5 -right-1.5 w-9 h-9 bg-cta-bg text-cta-text rounded-xl flex items-center justify-center shadow-md hover:scale-105 active:scale-95 transition-transform cursor-pointer disabled:opacity-60"
                    title="Change Photo"
                    aria-label="Change profile photo"
                  >
                    {uploadingAvatar ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                  />
                </div>

                <div className="space-y-1">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight">
                    {userProfile?.name || "Pitch Manager"}
                  </h1>
                  {userProfile?.isVerified === true && (
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#38BDF8]/10 text-[#38BDF8] border border-[#38BDF8]/30 uppercase tracking-wider">
                        Verified Pitch Manager
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-4 py-2 bg-surface-raised hover:bg-border-subtle border border-border-subtle rounded-xl text-xs font-bold text-text-primary flex items-center justify-center gap-1.5 transition-all cursor-pointer self-start sm:self-auto"
                >
                  <Edit2 size={13} />
                  <span>Edit Profile</span>
                </button>
              )}
            </div>

            {/* Editing Form vs Display Information */}
            {isEditing ? (
              <div className="space-y-4 pt-4 border-t border-border-subtle animate-fadeIn">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-1 block">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full bg-surface-raised border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-primary outline-none focus:border-[#38BDF8]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-1 block">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={displayEmail}
                      readOnly
                      aria-readonly="true"
                      className="w-full bg-surface-raised/60 border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-secondary outline-none cursor-not-allowed"
                    />
                    <p className="text-[11px] text-text-tertiary mt-1">
                      Your login email can&apos;t be changed here.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-1 block">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full bg-surface-raised border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-bold text-text-primary outline-none focus:border-[#38BDF8]"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setIsEditing(false)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold text-text-secondary bg-surface-raised hover:bg-border-subtle transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSave}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold text-cta-text bg-cta-bg hover:bg-cta-bg-hover shadow-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-border-subtle">
                <div className="p-3.5 bg-surface-raised rounded-xl border border-border-subtle/80 flex items-center gap-3">
                  <div className="w-9 h-9 bg-surface-card rounded-lg flex items-center justify-center text-[#38BDF8] shrink-0 border border-border-subtle">
                    <Mail size={16} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                      Email Address
                    </span>
                    <span className="text-xs font-bold text-text-primary truncate block">
                      {displayEmail || "Not provided"}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-surface-raised rounded-xl border border-border-subtle/80 flex items-center gap-3">
                  <div className="w-9 h-9 bg-surface-card rounded-lg flex items-center justify-center text-[#22C55E] shrink-0 border border-border-subtle">
                    <Phone size={16} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                      Phone Number
                    </span>
                    <span className="text-xs font-bold text-text-primary truncate block">
                      {formData.phone || "Not provided"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Business Summary Card */}
        {isOwner && (
          <div className="bg-surface-card rounded-2xl p-4 sm:p-6 border border-border-subtle mt-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-text-primary flex items-center gap-2">
                  <Building2 size={16} className="text-[#38BDF8]" />
                  <span>Linked Business Profile</span>
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Operating details and Mobile Money numbers shown to players during checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/owner?tab=Settings')}
                className="text-xs font-bold text-[#38BDF8] hover:underline cursor-pointer shrink-0"
              >
                Edit in Settings
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-surface-raised rounded-xl border border-border-subtle">
                <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                  Business Name
                </span>
                <span className="text-xs font-bold text-text-primary mt-1 block">
                  {businessProfile?.businessName || "Registered Arena"}
                </span>
              </div>

              <div className="p-3.5 bg-surface-raised rounded-xl border border-border-subtle">
                <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                  Direct MoMo Number
                </span>
                <span className="text-xs font-bold text-text-primary mt-1 block tabular-nums">
                  {businessProfile?.paymentDetails?.mtnNumber || businessProfile?.mobileMoneyNumber || "Configured in Settings"}
                </span>
              </div>

              <div className="p-3.5 bg-surface-raised rounded-xl border border-border-subtle">
                <span className="text-[10px] font-bold text-text-tertiary uppercase block">
                  Operating Window
                </span>
                <span className="text-xs font-bold text-text-primary mt-1 block tabular-nums">
                  {businessProfile?.operatingHours?.open || "07:00"} – {businessProfile?.operatingHours?.close || "23:00"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Quick Portal Navigation Shortcuts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
          <button
            type="button"
            onClick={() => navigate('/owner?tab=Today')}
            className="p-3.5 bg-surface-card rounded-xl border border-border-subtle hover:border-border-prominent text-center transition-all cursor-pointer shadow-xs"
          >
            <span className="text-xs font-bold text-text-primary block">Operations Desk</span>
            <span className="text-[10px] text-text-tertiary">Pending &amp; Slots</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/owner?tab=Bookings')}
            className="p-3.5 bg-surface-card rounded-xl border border-border-subtle hover:border-border-prominent text-center transition-all cursor-pointer shadow-xs"
          >
            <span className="text-xs font-bold text-text-primary block">Bookings Log</span>
            <span className="text-[10px] text-text-tertiary">Full History</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/owner/pitches')}
            className="p-3.5 bg-surface-card rounded-xl border border-border-subtle hover:border-border-prominent text-center transition-all cursor-pointer shadow-xs"
          >
            <span className="text-xs font-bold text-text-primary block">Facilities</span>
            <span className="text-[10px] text-text-tertiary">Manage Pitches</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/owner?tab=Finances')}
            className="p-3.5 bg-surface-card rounded-xl border border-border-subtle hover:border-border-prominent text-center transition-all cursor-pointer shadow-xs"
          >
            <span className="text-xs font-bold text-text-primary block">Finances</span>
            <span className="text-[10px] text-text-tertiary">Direct MoMo</span>
          </button>
        </div>
      </div>
    </Layout>
  );
};
