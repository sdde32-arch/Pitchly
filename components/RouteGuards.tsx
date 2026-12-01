import React, { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useUser } from "../context/UserContext";
import { Loader2, KeyRound, ArrowLeft, RefreshCw, WifiOff, LogOut } from "lucide-react";
import { FEATURES } from "../config/features";

const GuardLoadingState: React.FC = () => {
  const { profileSlow, profileError, retryProfileLoad, signOut } = useUser();
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!profileSlow && !profileError) {
    return (
      <div className="flex h-screen items-center justify-center bg-app-base">
        <Loader2 className="animate-spin text-primary-lime" size={32} />
      </div>
    );
  }

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
      navigate("/auth", { replace: true });
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-app-base p-4">
      <div className="max-w-sm w-full bg-surface-card border border-border-subtle rounded-2xl p-6 text-center space-y-4 shadow-lg">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 mx-auto flex items-center justify-center">
          <WifiOff size={22} />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-black text-text-primary">
            Connection is slow
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {profileError ||
              "We're still loading your account profile. Check your internet connection and try again."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={retryProfileLoad}
            disabled={isSigningOut}
            className="h-11 rounded-xl bg-primary-lime hover:bg-[#96E600] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={isSigningOut}
            className="h-11 rounded-xl bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSigningOut ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <LogOut size={14} />
            )}
            <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const RequireAuth: React.FC<{ children: React.ReactNode; blockAdmin?: boolean }> = ({
  children,
  blockAdmin = false,
}) => {
  const { user, userProfile, isAdmin, loading, needsRoleChoice } = useUser();
  const location = useLocation();
  const isResolvingProfile = loading || (Boolean(user) && !userProfile && !needsRoleChoice);

  if (isResolvingProfile) {
    return <GuardLoadingState />;
  }
  if (!user || needsRoleChoice) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }
  if (isAdmin) {
    return <Navigate to="/admin/overview" replace />;
  }
  return <>{children}</>;
};

export const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, userProfile, isAdmin, loading, needsRoleChoice, signInWithGoogle } = useUser();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const isResolvingProfile = loading || (Boolean(user) && !userProfile && !needsRoleChoice);

  if (isResolvingProfile) {
    return <GuardLoadingState />;
  }

  // Strict Platform Admin check only
  if (isAdmin) {
    return <>{children}</>;
  }

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setErrorMsg("");
    try {
      const result = await signInWithGoogle();
      if (result.outcome === "cancelled" || !result.user) {
        return;
      }
    } catch (err: any) {
      setErrorMsg(err?.userMessage || err?.message || "Sign in failed");
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-app-base flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-surface-card border border-border-subtle rounded-2xl p-6 sm:p-7 space-y-5 shadow-lg text-center">
        <div className="w-12 h-12 rounded-2xl bg-primary-lime/15 border border-primary-lime/30 text-primary-lime mx-auto flex items-center justify-center">
          <KeyRound size={24} />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg font-black text-text-primary uppercase tracking-tight">
            Administrator Access Required
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            Access to this administrative section requires a platform administrator account.
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <button
          onClick={handleGoogleSignIn}
          disabled={isSigningIn}
          type="button"
          className="w-full h-11 rounded-xl bg-primary-lime hover:bg-[#96E600] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
        >
          {isSigningIn ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>Signing In...</span>
            </>
          ) : (
            <span>Sign In with Authorized Google Account</span>
          )}
        </button>

        <div className="pt-2">
          <button
            onClick={() => navigate("/home")}
            className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Return to Home</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const RequireOrganizer: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, isAdmin, isOwner, userProfile, loading, needsRoleChoice, signInWithGoogle } = useUser();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const isResolvingProfile = loading || (Boolean(user) && !userProfile && !needsRoleChoice);

  if (isResolvingProfile) {
    return <GuardLoadingState />;
  }

  const isOrganizer = Boolean(
    userProfile &&
      ((userProfile.roles as string[] | undefined)?.includes("ORGANIZER") ||
        (userProfile.role as string | undefined) === "ORGANIZER")
  );

  // Both Platform Admin and (when tournaments enabled) Tournament Organizers can access
  if (isAdmin || (FEATURES.tournaments && isOrganizer)) {
    return <>{children}</>;
  }

  // When tournaments are hidden, redirect non-admin organizers to their normal home
  if (!FEATURES.tournaments && isOrganizer) {
    return <Navigate to={isOwner ? "/owner" : "/home"} replace />;
  }

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setErrorMsg("");
    try {
      const result = await signInWithGoogle();
      if (result.outcome === "cancelled" || !result.user) {
        return;
      }
    } catch (err: any) {
      setErrorMsg(err?.userMessage || err?.message || "Sign in failed");
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-app-base flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-surface-card border border-border-subtle rounded-2xl p-6 sm:p-7 space-y-5 shadow-lg text-center">
        <div className="w-12 h-12 rounded-2xl bg-primary-lime/15 border border-primary-lime/30 text-primary-lime mx-auto flex items-center justify-center">
          <KeyRound size={24} />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg font-black text-text-primary uppercase tracking-tight">
            {FEATURES.tournaments ? "Organizer & Admin Access" : "Administrator Access"}
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {FEATURES.tournaments
              ? "Access to this management portal requires an authorized Administrator or Tournament Organizer account. Please sign in below."
              : "Access to this management portal requires an authorized Administrator account. Please sign in below."}
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <button
          onClick={handleGoogleSignIn}
          disabled={isSigningIn}
          type="button"
          className="w-full h-11 rounded-xl bg-primary-lime hover:bg-[#96E600] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
        >
          {isSigningIn ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>Signing In...</span>
            </>
          ) : (
            <span>Sign In with Authorized Google Account</span>
          )}
        </button>

        <div className="pt-2">
          <button
            onClick={() => navigate(FEATURES.tournaments ? "/tournament" : "/home")}
            className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>{FEATURES.tournaments ? "Return to Tournament Match Center" : "Return to Home"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const RequireOwner: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, userProfile, isOwner, loading, needsRoleChoice } = useUser();
  const location = useLocation();
  const isResolvingProfile = loading || (Boolean(user) && !userProfile && !needsRoleChoice);

  if (isResolvingProfile) {
    return <GuardLoadingState />;
  }
  if (needsRoleChoice) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }
  if (!isOwner) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }
  return <>{children}</>;
};
