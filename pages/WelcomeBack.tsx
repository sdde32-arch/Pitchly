import React, { useEffect, useState } from "react";
import { UserProfileData, useUser } from "../context/UserContext";
import { ArrowRight, Compass } from "lucide-react";
import { Logo } from "../components/Logo";
import { PlayerAvatar } from "../components/PlayerAvatars";
import { useNavigate } from "react-router-dom";

export const WelcomeBack: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAdmin, isOwner, loading } = useUser();
  const [lastUser, setLastUser] = useState<UserProfileData | null>(null);
  const [avatarError, setAvatarError] = useState(false);

  // If already logged in, skip welcome-back and go directly to role home
  useEffect(() => {
    if (!loading && user) {
      if (isAdmin) {
        navigate("/admin/overview", { replace: true });
      } else if (isOwner) {
        navigate("/owner", { replace: true });
      } else {
        navigate("/home", { replace: true });
      }
    }
  }, [user, loading, isAdmin, isOwner, navigate]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pitchly_last_user");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && (parsed.name || parsed.email)) {
          setLastUser(parsed);
          return;
        }
      }
    } catch (e) {
      console.warn("Invalid last user in storage", e);
    }
    navigate("/onboarding", { replace: true });
  }, [navigate]);

  useEffect(() => {
    setAvatarError(false);
  }, [lastUser?.avatar]);

  if (!lastUser) {
    return (
      <div className="flex flex-col h-screen w-full items-center justify-center bg-app-base gap-4">
        <div className="flex items-center justify-center">
          <img
            src="/icon-light-192.png"
            alt="Pitchly"
            className="block dark:hidden w-24 h-24 object-contain"
          />
          <img
            src="/icon-192.png"
            alt="Pitchly"
            className="hidden dark:block w-24 h-24 object-contain"
          />
        </div>
        <div className="w-6 h-6 border-2 border-primary-lime/20 border-t-primary-lime rounded-full animate-spin" />
      </div>
    );
  }

  const handleQuickResume = () => {
    if (user) {
      if (isAdmin) navigate("/admin/overview", { replace: true });
      else if (isOwner) navigate("/owner", { replace: true });
      else navigate("/home", { replace: true });
    } else {
      navigate("/auth", { state: { email: lastUser.email } });
    }
  };

  const initials =
    (lastUser.name || lastUser.email || "P")
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "P";

  const roleLabel =
    lastUser.role === "OWNER" || lastUser.role === "owner"
      ? "Pitch Manager"
      : "Player";

  return (
    <div
      className="fixed inset-0 h-full w-full bg-app-base text-text-primary overflow-y-auto overflow-x-hidden flex flex-col font-body"
      style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-y" }}
    >
      {/* Top Bar */}
      <header className="w-full border-b border-border-subtle bg-app-base/90 backdrop-blur-md shrink-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Logo size={28} showText={true} className="!items-center !flex-row gap-2" />
          <button
            type="button"
            onClick={() => navigate("/onboarding")}
            className="min-h-[44px] px-3.5 rounded-xl bg-surface-card hover:bg-surface-raised border border-border-subtle text-text-secondary hover:text-text-primary text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass size={14} className="text-primary-lime" aria-hidden="true" />
            <span>View tour</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-md w-full bg-surface-card border border-border-subtle rounded-3xl p-6 sm:p-10 text-center space-y-7">
          <div className="space-y-4">
            <div className="h-24 w-24 rounded-full overflow-hidden mx-auto border-2 border-border-prominent bg-surface-raised flex items-center justify-center">
              {lastUser.avatar && !avatarError ? (
                <img
                  src={lastUser.avatar}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  alt={lastUser.name}
                  onError={() => setAvatarError(true)}
                />
              ) : lastUser.avatarId ? (
                <PlayerAvatar id={lastUser.avatarId} className="w-full h-full" />
              ) : (
                <span className="text-2xl font-extrabold text-primary-lime select-none">
                  {initials}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2 text-xs text-text-tertiary font-medium">
                <span>Welcome back</span>
                <span aria-hidden="true">·</span>
                <span>{roleLabel}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary font-display tracking-tight">
                {lastUser.name}
              </h1>
              {lastUser.email && (
                <p className="text-xs text-text-secondary truncate">{lastUser.email}</p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleQuickResume}
              className="w-full min-h-[50px] px-6 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime"
            >
              <span>Continue to Pitchly</span>
              <ArrowRight size={18} strokeWidth={2.5} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate("/auth")}
              className="w-full min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-colors cursor-pointer"
            >
              Not you? Switch account
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default WelcomeBack;
