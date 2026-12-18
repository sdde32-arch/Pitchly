import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { TAB_SPRING } from "../utils/motion";
import { auth } from "../lib/firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile as firebaseUpdateProfile,
  User,
} from "firebase/auth";
import {
  Loader2,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  ShieldCheck,
  Eye,
  EyeOff,
  Building2,
  RefreshCw,
  Check,
} from "lucide-react";
import { Logo } from "../components/Logo";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useUser } from "../context/UserContext";
import {
  SUPPORT_EMAIL,
  getSupportMailto,
  hasWhatsApp,
  getWhatsAppUrl,
} from "../utils/contact";
import { getAuthErrorMessage } from "../utils/authErrors";
import { TERMS_VERSION } from "../constants/legal";

import playerAuthBackdrop from "../src/assets/images/onboarding_player_discover_1797459628326.jpg";
import managerAuthBackdrop from "../src/assets/images/onboarding_manager_venue_1797459628321.jpg";

type AuthMode = "SIGN_IN" | "SIGN_UP" | "FORGOT_PASSWORD";

interface PendingProfileRetry {
  user: User;
  role: "PLAYER" | "OWNER";
  fullName: string;
  phone: string;
  termsAccepted: boolean;
  termsVersion: string;
}

const UG_PHONE_REGEX = /^(?:\+?256|0)?7\d{8}$/;

function normalizeUgandaPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]+/g, "");
  if (!cleaned) return "";
  if (!UG_PHONE_REGEX.test(cleaned)) return null;
  return `+256${cleaned.slice(-9)}`;
}

function getFriendlyError(err: unknown): string | null {
  if (
    err &&
    typeof err === "object" &&
    "userMessage" in err &&
    typeof (err as { userMessage?: unknown }).userMessage === "string"
  ) {
    return (err as { userMessage: string }).userMessage;
  }
  return getAuthErrorMessage(err);
}

export const Auth: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    userProfile,
    isAdmin,
    isOwner: userIsOwner,
    loading: authLoading,
    profileError,
    needsRoleChoice,
    authNotice,
    authError,
    beginSignup,
    endSignup,
    createUserProfile,
    retryProfileLoad,
    showAuthNotice,
    clearAuthNotice,
    clearAuthError,
    signInWithGoogle,
    signOut,
  } = useUser();

  /* Safe access to navigation state */
  const stateParams = location.state || {};
  const from = stateParams.from?.pathname
    ? `${stateParams.from.pathname}${stateParams.from.search || ""}`
    : "/home";
  const prefilledEmail = stateParams.email || "";
  const searchParams = new URLSearchParams(location.search);

  const [mode, setMode] = useState<AuthMode>(() => {
    const modeParam = searchParams.get("mode")?.toLowerCase();
    if (modeParam === "signup" || modeParam === "register") return "SIGN_UP";
    if (modeParam === "login" || modeParam === "signin") return "SIGN_IN";
    const stateRole =
      typeof stateParams.role === "string" ? stateParams.role.toLowerCase() : "";
    const roleParam = searchParams.get("role")?.toLowerCase();
    const ownerParam = searchParams.get("isOwner")?.toLowerCase();
    const isOwnerIntent =
      Boolean(stateParams.isOwner) ||
      stateRole === "owner" ||
      stateRole === "manager" ||
      roleParam === "owner" ||
      roleParam === "manager" ||
      ownerParam === "true";
    return isOwnerIntent ? "SIGN_UP" : "SIGN_IN";
  });

  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [unauthorizedDomainMessage, setUnauthorizedDomainMessage] = useState<string | null>(null);
  const [pendingProfileRetry, setPendingProfileRetry] = useState<PendingProfileRetry | null>(null);
  const [isRetryingProfile, setIsRetryingProfile] = useState(false);
  const [isSavingRoleChoice, setIsSavingRoleChoice] = useState(false);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  /* Form State */
  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [roleChoiceTermsAccepted, setRoleChoiceTermsAccepted] = useState(false);
  const [isOwner, setIsOwner] = useState<boolean>(() => {
    if (
      stateParams.isOwner ||
      stateParams.role === "owner" ||
      stateParams.role === "OWNER" ||
      stateParams.role === "manager"
    ) {
      return true;
    }
    const roleParam = searchParams.get("role")?.toLowerCase();
    const ownerParam = searchParams.get("isOwner")?.toLowerCase();
    return roleParam === "owner" || roleParam === "manager" || ownerParam === "true";
  });
  const [selectedRoleChoice, setSelectedRoleChoice] = useState<"PLAYER" | "OWNER">(
    isOwner ? "OWNER" : "PLAYER"
  );

  // Surface redirect-flow errors from UserContext
  useEffect(() => {
    if (authError) {
      setError(authError);
    }
  }, [authError]);

  const navigateToDestination = useCallback(() => {
    let targetRoute = from && from !== "/auth" ? from : null;
    if (isAdmin) {
      if (!targetRoute || !targetRoute.startsWith("/admin")) targetRoute = "/admin/overview";
      navigate(targetRoute, { replace: true });
    } else if (userIsOwner) {
      if (!targetRoute || targetRoute === "/home" || targetRoute === "/") targetRoute = "/owner";
      navigate(targetRoute, { replace: true });
    } else {
      if (
        !targetRoute ||
        targetRoute === "/" ||
        targetRoute === "/owner" ||
        targetRoute.startsWith("/admin")
      ) {
        targetRoute = "/home";
      }
      navigate(targetRoute, { replace: true });
    }
  }, [from, isAdmin, userIsOwner, navigate]);

  // Redirect once user AND Firestore profile are loaded
  useEffect(() => {
    if (
      authLoading ||
      !user ||
      !userProfile ||
      needsRoleChoice ||
      pendingProfileRetry ||
      isSubmitting ||
      isGoogleLoading
    ) {
      return;
    }

    if (authNotice) {
      const timer = setTimeout(() => {
        clearAuthNotice();
        navigateToDestination();
      }, 1800);
      return () => clearTimeout(timer);
    }

    navigateToDestination();
  }, [
    user,
    userProfile,
    authLoading,
    needsRoleChoice,
    pendingProfileRetry,
    isSubmitting,
    isGoogleLoading,
    authNotice,
    clearAuthNotice,
    navigateToDestination,
  ]);

  /* Validation helpers */
  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  const normalizedPhone = normalizeUgandaPhone(phone);
  const trimmedPhoneInput = phone.trim();
  const isPhoneValidForSignup = isOwner
    ? trimmedPhoneInput.length > 0 && normalizedPhone !== null
    : trimmedPhoneInput.length === 0 || normalizedPhone !== null;
  const phoneInlineError =
    trimmedPhoneInput.length > 0 && normalizedPhone === null
      ? "Enter a valid Uganda mobile number (e.g. 0772 123 456 or +256772123456)."
      : isOwner && phoneTouched && trimmedPhoneInput.length === 0
      ? "Phone number is required for Pitch Manager accounts."
      : null;

  const isPasswordLongEnough = mode === "SIGN_UP" ? password.length >= 8 : password.length >= 6;
  const doPasswordsMatch = confirmPassword.length > 0 && confirmPassword === password;
  const confirmPasswordInlineError =
    mode === "SIGN_UP" && confirmPassword.length > 0 && confirmPassword !== password
      ? "Passwords do not match."
      : null;

  const missingRequirements: string[] = (() => {
    const missing: string[] = [];
    if (mode === "FORGOT_PASSWORD") {
      if (!validateEmail(email)) missing.push("a valid email address");
      return missing;
    }
    if (mode === "SIGN_IN") {
      if (!validateEmail(email)) missing.push("a valid email address");
      if (password.length < 6) missing.push("your password (at least 6 characters)");
      return missing;
    }
    if (fullName.trim().length === 0) missing.push("your full name");
    if (isOwner) {
      if (trimmedPhoneInput.length === 0) {
        missing.push("a Uganda phone number");
      } else if (normalizedPhone === null) {
        missing.push("a valid Uganda phone number");
      }
    } else if (trimmedPhoneInput.length > 0 && normalizedPhone === null) {
      missing.push("a valid Uganda phone number");
    }
    if (!validateEmail(email)) missing.push("a valid email address");
    if (password.length < 8) missing.push("a password of at least 8 characters");
    if (!doPasswordsMatch) missing.push("matching passwords");
    if (!termsAccepted) missing.push("agreement to the Terms & Privacy Policy");
    return missing;
  })();

  const isFormValid = () => missingRequirements.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid() || loading || isSubmitting) {
      return;
    }

    setLoading(true);
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    setUnauthorizedDomainMessage(null);
    clearAuthError();

    try {
      if (mode === "SIGN_UP") {
        const role: "PLAYER" | "OWNER" = isOwner ? "OWNER" : "PLAYER";
        const trimmedName = fullName.trim();
        const formattedPhone = normalizedPhone ?? "";

        beginSignup(role);
        let createdUser: User | null = null;
        try {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          createdUser = cred.user;

          try {
            await firebaseUpdateProfile(createdUser, { displayName: trimmedName });
          } catch (displayErr) {
            console.warn("Could not set Firebase Auth displayName:", displayErr);
          }

          await createUserProfile({
            user: createdUser,
            role,
            fullName: trimmedName,
            phone: formattedPhone,
            termsAccepted: true,
            termsVersion: TERMS_VERSION,
          });
          setPendingProfileRetry(null);

          try {
            await sendEmailVerification(createdUser);
          } catch (verifyErr) {
            console.warn("Could not send verification email after signup:", verifyErr);
            showAuthNotice(
              "Account created, but we couldn't send the verification email right now. You can resend it from the verification banner."
            );
          }
        } catch (innerError: unknown) {
          if (createdUser) {
            setPendingProfileRetry({
              user: createdUser,
              role,
              fullName: trimmedName,
              phone: formattedPhone,
              termsAccepted: true,
              termsVersion: TERMS_VERSION,
            });
            setError(
              "Your account was created, but we couldn't save your profile. Please check your connection and tap Retry."
            );
            return;
          }
          throw innerError;
        } finally {
          endSignup();
        }
      } else if (mode === "SIGN_IN") {
        await signInWithEmailAndPassword(auth, email, password);
      } else if (mode === "FORGOT_PASSWORD") {
        await sendPasswordResetEmail(auth, email);
        setSuccessMessage("Password reset link sent. Check your inbox.");
        setMode("SIGN_IN");
      }
    } catch (err: unknown) {
      console.error("Email authentication error:", err);
      const friendlyMessage = getFriendlyError(err);
      if (friendlyMessage) {
        setError(friendlyMessage);
      }
    } finally {
      setLoading(false);
      setIsSubmitting(false);
    }
  };

  const handleRetryProfileSave = async () => {
    if (!pendingProfileRetry || isRetryingProfile) return;
    setIsRetryingProfile(true);
    setError(null);
    beginSignup(pendingProfileRetry.role);
    try {
      const retryUser = pendingProfileRetry.user;
      await createUserProfile(pendingProfileRetry);
      setPendingProfileRetry(null);

      const isPasswordSignup = retryUser.providerData?.some(
        (provider) => provider.providerId === "password"
      );
      if (isPasswordSignup && !retryUser.emailVerified) {
        try {
          await sendEmailVerification(retryUser);
        } catch (verifyErr) {
          console.warn("Could not send verification email after profile retry:", verifyErr);
          showAuthNotice(
            "Account saved, but we couldn't send the verification email right now. You can resend it from the verification banner."
          );
        }
      }
    } catch (err: unknown) {
      const friendlyMessage = getFriendlyError(err);
      setError(
        friendlyMessage ||
          "Still couldn't save your profile. Please check your connection and try again."
      );
    } finally {
      endSignup();
      setIsRetryingProfile(false);
    }
  };

  const handleCompleteRoleChoice = async () => {
    if (!user || isSavingRoleChoice || !roleChoiceTermsAccepted) return;
    setIsSavingRoleChoice(true);
    setError(null);
    clearAuthError();
    beginSignup(selectedRoleChoice);
    try {
      await createUserProfile({
        user,
        role: selectedRoleChoice,
        termsAccepted: true,
        termsVersion: TERMS_VERSION,
      });
    } catch (err: unknown) {
      const friendlyMessage = getFriendlyError(err);
      setError(
        friendlyMessage ||
          "We couldn't save your account type right now. Please try again."
      );
    } finally {
      endSignup();
      setIsSavingRoleChoice(false);
    }
  };

  const handleCancelIncompleteAuth = async () => {
    setPendingProfileRetry(null);
    setRoleChoiceTermsAccepted(false);
    setError(null);
    clearAuthError();
    clearAuthNotice();
    await signOut();
  };

  const handleGoogleSignIn = async () => {
    if (isGoogleLoading || loading || isSubmitting) return;
    if (mode === "SIGN_UP" && !termsAccepted) return;
    setIsGoogleLoading(true);
    setError(null);
    setSuccessMessage(null);
    setUnauthorizedDomainMessage(null);
    clearAuthError();
    try {
      const preferredRole: "PLAYER" | "OWNER" | undefined =
        mode === "SIGN_UP" ? (isOwner ? "OWNER" : "PLAYER") : undefined;
      const googleOptions =
        mode === "SIGN_UP"
          ? { termsAccepted: true, termsVersion: TERMS_VERSION }
          : undefined;

      const result = await signInWithGoogle(preferredRole, googleOptions);
      if (result.outcome === "cancelled" || !result.user) {
        return;
      }
      if (result.outcome === "needs_role_choice") {
        setSelectedRoleChoice(isOwner ? "OWNER" : "PLAYER");
        setRoleChoiceTermsAccepted(false);
      }
    } catch (err: unknown) {
      const code =
        err &&
        typeof err === "object" &&
        "code" in err &&
        typeof (err as { code?: unknown }).code === "string"
          ? (err as { code: string }).code
          : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        return;
      }
      const friendlyMessage = getFriendlyError(err);
      if (!friendlyMessage) {
        return;
      }
      console.error("Google sign-in error:", err);
      if (auth.currentUser && !userProfile && mode === "SIGN_UP") {
        setPendingProfileRetry({
          user: auth.currentUser,
          role: isOwner ? "OWNER" : "PLAYER",
          fullName: auth.currentUser.displayName || "",
          phone: auth.currentUser.phoneNumber || "",
          termsAccepted: true,
          termsVersion: TERMS_VERSION,
        });
      }
      if (code === "auth/unauthorized-domain") {
        setUnauthorizedDomainMessage(friendlyMessage);
        setError(null);
      } else {
        setError(friendlyMessage);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const showRoleChoiceStep = Boolean(!pendingProfileRetry && needsRoleChoice && user);
  const showMissingProfileErrorStep = Boolean(
    !pendingProfileRetry &&
      !showRoleChoiceStep &&
      user &&
      !userProfile &&
      !isSubmitting &&
      !isGoogleLoading &&
      (error || authError || profileError)
  );

  // Switch atmospheric photography seamlessly when user chooses Pitch Manager mode
  const isManagerVisualActive =
    (mode === "SIGN_UP" && isOwner) ||
    (showRoleChoiceStep && selectedRoleChoice === "OWNER");
  const activeBackdrop = isManagerVisualActive ? managerAuthBackdrop : playerAuthBackdrop;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setUnauthorizedDomainMessage(null);
    clearAuthError();
  };

  const handleBackNavigation = () => {
    if (mode === "FORGOT_PASSWORD") {
      switchMode("SIGN_IN");
    } else {
      navigate("/onboarding");
    }
  };

  const formHeading = showRoleChoiceStep
    ? "Choose your account type"
    : pendingProfileRetry
    ? "Finish saving your profile"
    : showMissingProfileErrorStep
    ? "Couldn't load your profile"
    : mode === "FORGOT_PASSWORD"
    ? "Reset your password"
    : mode === "SIGN_UP"
    ? isOwner
      ? "Create a Manager account"
      : "Create your account"
    : "Welcome back";

  const formSubheading = showRoleChoiceStep
    ? `Signed in${user?.displayName ? ` as ${user.displayName}` : ""}. Tell us how you will use Pitchly.`
    : pendingProfileRetry
    ? "Your login succeeded, but we hit a network snag saving your profile."
    : showMissingProfileErrorStep
    ? "Retry loading your profile or sign out to switch accounts."
    : mode === "FORGOT_PASSWORD"
    ? "Enter your email and we will send a secure reset link."
    : mode === "SIGN_UP"
    ? isOwner
      ? "List your pitches, verify deposits, and run matchday check-ins."
      : "Book floodlit Kampala pitches in seconds with live slot availability."
    : "Sign in to manage bookings, Match Passes, and venues.";

  return (
    <div className="min-h-[100dvh] w-full relative flex flex-col lg:grid lg:grid-cols-12 bg-[#090C0A] lg:bg-app-base text-text-primary font-body selection:bg-primary-lime/30">
      {/* Mobile & Tablet Full-Bleed Atmospheric Photography Backdrop (< lg) */}
      <div className="lg:hidden fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#080C0A]">
        {!heroImageFailed && (
          <AnimatePresence mode="wait">
            <motion.img
              key={activeBackdrop}
              src={activeBackdrop}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setHeroImageFailed(true)}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 0.72, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="w-full h-full object-cover object-center"
            />
          </AnimatePresence>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/55 to-[#080B09]/95" />
      </div>

      {/* Desktop Left Editorial Showcase Panel (lg+) */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-[#070B09] flex-col justify-between p-10 xl:p-14 select-none">
        {/* Full-bleed photograph */}
        {!heroImageFailed && (
          <AnimatePresence mode="wait">
            <motion.img
              key={activeBackdrop}
              src={activeBackdrop}
              alt={
                isManagerVisualActive
                  ? "Pitch manager overlooking a floodlit turf facility in Kampala"
                  : "Floodlit 7-a-side artificial football pitch in Kampala at twilight"
              }
              referrerPolicy="no-referrer"
              onError={() => setHeroImageFailed(true)}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          </AnimatePresence>
        )}

        {/* Architectural Scrims for razor-sharp top & bottom contrast while keeping turf luminous */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/25 to-black/90" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/40 via-transparent to-black/30" />

        {/* Top Navigation Row */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/onboarding")}
            className="text-left focus:outline-none"
            aria-label="Pitchly Home"
          >
            <Logo size={36} showText={true} showTagline={true} variant="white" align="left" />
          </button>

          <button
            type="button"
            onClick={handleBackNavigation}
            className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-white/80 hover:text-white transition-colors px-3 py-2 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>{mode === "FORGOT_PASSWORD" ? "Back to Login" : "Back to Intro"}</span>
          </button>
        </div>

        {/* Bottom Editorial Value Proposition */}
        <div className="relative z-10 max-w-xl space-y-6">
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary-lime">
              {isManagerVisualActive
                ? "Venue Operations · Uganda"
                : "Kampala · Live Turf Booking"}
            </p>
            <h2 className="font-display text-3xl xl:text-[42px] font-extrabold text-white tracking-tight leading-[1.08]">
              {isManagerVisualActive
                ? "Run your entire venue from one live matchday board."
                : "Floodlit pitches across Kampala, booked in seconds."}
            </h2>
            <p className="text-[15px] text-white/75 leading-relaxed max-w-md">
              {isManagerVisualActive
                ? "Publish live hourly slots, verify Mobile Money deposits without chaos, and check teams in with QR Match Passes."
                : "Check live slot availability, pay a quick deposit via MTN or Airtel Money, and walk straight onto the turf."}
            </p>
          </div>

          {/* Unboxed Architectural Proof Strip */}
          <div className="grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-5">
            {isManagerVisualActive ? (
              <>
                <div className="pr-4">
                  <p className="font-display text-sm font-bold text-white">Live Calendar</p>
                  <p className="text-xs text-white/60 mt-0.5">Zero double bookings</p>
                </div>
                <div className="px-4">
                  <p className="font-display text-sm font-bold text-white">Direct Deposits</p>
                  <p className="text-xs text-white/60 mt-0.5">MTN &amp; Airtel proof</p>
                </div>
                <div className="pl-4">
                  <p className="font-display text-sm font-bold text-white">QR Check-In</p>
                  <p className="text-xs text-white/60 mt-0.5">Instant gate scanning</p>
                </div>
              </>
            ) : (
              <>
                <div className="pr-4">
                  <p className="font-display text-sm font-bold text-white">Real-Time Slots</p>
                  <p className="text-xs text-white/60 mt-0.5">Live pitch calendars</p>
                </div>
                <div className="px-4">
                  <p className="font-display text-sm font-bold text-white">Mobile Money</p>
                  <p className="text-xs text-white/60 mt-0.5">MTN &amp; Airtel deposit</p>
                </div>
                <div className="pl-4">
                  <p className="font-display text-sm font-bold text-white">QR Match Pass</p>
                  <p className="text-xs text-white/60 mt-0.5">Fast gate verification</p>
                </div>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Auth Column (Full-width centered over photo on Mobile/Tablet; Right column on Desktop) */}
      <main className="relative z-10 flex-1 lg:col-span-6 xl:col-span-5 flex flex-col justify-between min-h-[100dvh] lg:bg-app-base dark:lg:bg-[#0B0D10]">
        {/* Mobile & Tablet Balanced Header + Centered Logo (< lg) */}
        <header className="lg:hidden w-full max-w-[460px] mx-auto px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
          <div className="flex items-center justify-between min-h-[44px]">
            <button
              type="button"
              onClick={handleBackNavigation}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white transition-colors min-h-[44px] pr-3 -ml-1 cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>{mode === "FORGOT_PASSWORD" ? "Login" : "Intro"}</span>
            </button>
            <a
              href={getSupportMailto("Pitchly sign-in help")}
              className="text-xs font-semibold text-white/75 hover:text-white transition-colors min-h-[44px] inline-flex items-center pl-3"
            >
              Help
            </a>
          </div>

          <div className="mt-1 flex flex-col items-center text-center">
            <Logo
              size={40}
              showText={true}
              showTagline={true}
              variant="white"
              align="center"
            />
          </div>
        </header>

        {/* Desktop Top Utility Strip (lg+) */}
        <header className="hidden lg:flex items-center justify-end px-8 xl:px-12 pt-7">
          <div className="flex items-center gap-4 text-xs font-medium text-text-secondary">
            <a
              href={getSupportMailto("Pitchly sign-in help")}
              className="hover:text-text-primary transition-colors"
            >
              Need help?
            </a>
            {hasWhatsApp() && (
              <>
                <span className="text-border-prominent">·</span>
                <a
                  href={getWhatsAppUrl("Hello Pitchly Support, I need help signing in") || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
                >
                  WhatsApp Support
                </a>
              </>
            )}
          </div>
        </header>

        {/* Centered Auth Form Workspace */}
        <div className="w-full max-w-[460px] lg:max-w-[436px] mx-auto px-4 sm:px-6 lg:px-8 py-2 lg:py-8 my-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="rounded-3xl bg-surface-card/96 dark:bg-[#12151A]/95 backdrop-blur-xl border border-white/20 dark:border-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.45)] p-5 sm:p-7 lg:rounded-none lg:bg-transparent lg:dark:bg-transparent lg:backdrop-blur-none lg:border-0 lg:shadow-none lg:p-0"
          >
            {/* Title & Subtitle */}
            <div className="mb-6">
              <h1 className="font-display text-[22px] sm:text-[26px] font-extrabold tracking-tight text-text-primary leading-tight">
                {formHeading}
              </h1>
              <p className="text-[13.5px] text-text-secondary mt-1.5 leading-relaxed">
                {formSubheading}
              </p>
            </div>

            {/* Auth Notice Banner */}
            {authNotice && (
              <div className="bg-emerald-500/10 border border-emerald-500/25 p-3.5 rounded-xl mb-5 space-y-2">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="text-emerald-500 shrink-0 mt-0.5" size={17} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 leading-relaxed">
                      {authNotice}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        clearAuthNotice();
                        navigateToDestination();
                      }}
                      className="mt-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
                    >
                      Continue now
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* State 1: Pending Profile Retry */}
            {pendingProfileRetry ? (
              <div className="space-y-4">
                <div className="bg-red-500/10 border border-red-500/25 p-3.5 rounded-xl flex items-start gap-2.5">
                  <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={17} />
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400 leading-relaxed">
                    {error ||
                      "Your account was created, but we couldn't save your profile. Please tap Retry."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetryProfileSave}
                  disabled={isRetryingProfile}
                  className="w-full min-h-[50px] flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] rounded-xl font-extrabold text-[14.5px] transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-primary-lime/20 active:scale-[0.99]"
                >
                  {isRetryingProfile ? (
                    <>
                      <Loader2 className="animate-spin" size={18} />
                      <span>Saving profile...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw size={16} />
                      <span>Retry saving profile</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCancelIncompleteAuth}
                  disabled={isRetryingProfile}
                  className="w-full min-h-[44px] text-center text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                >
                  Sign out and start over
                </button>
              </div>
            ) : showRoleChoiceStep ? (
              /* State 2: New Google User Role Selection */
              <div className="space-y-5">
                {error && (
                  <div className="bg-red-500/10 border border-red-500/25 p-3.5 rounded-xl flex items-start gap-2.5">
                    <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={17} />
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 leading-relaxed">
                      {error}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedRoleChoice("PLAYER")}
                    disabled={isSavingRoleChoice}
                    className={`relative p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedRoleChoice === "PLAYER"
                        ? "bg-primary-lime/[0.09] border-primary-lime ring-1 ring-primary-lime/40"
                        : "bg-surface-raised border-border-subtle hover:border-border-prominent"
                    }`}
                  >
                    {selectedRoleChoice === "PLAYER" && (
                      <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-primary-lime text-[#0A1006] flex items-center justify-center">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                    <UserIcon
                      size={20}
                      className={
                        selectedRoleChoice === "PLAYER"
                          ? "text-primary-lime mb-2.5"
                          : "text-text-tertiary mb-2.5"
                      }
                    />
                    <p className="text-sm font-bold text-text-primary">Player</p>
                    <p className="text-xs text-text-secondary mt-0.5 leading-snug">
                      Find &amp; book football pitches
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedRoleChoice("OWNER")}
                    disabled={isSavingRoleChoice}
                    className={`relative p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedRoleChoice === "OWNER"
                        ? "bg-primary-lime/[0.09] border-primary-lime ring-1 ring-primary-lime/40"
                        : "bg-surface-raised border-border-subtle hover:border-border-prominent"
                    }`}
                  >
                    {selectedRoleChoice === "OWNER" && (
                      <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-primary-lime text-[#0A1006] flex items-center justify-center">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                    <Building2
                      size={20}
                      className={
                        selectedRoleChoice === "OWNER"
                          ? "text-primary-lime mb-2.5"
                          : "text-text-tertiary mb-2.5"
                      }
                    />
                    <p className="text-sm font-bold text-text-primary">Pitch Manager</p>
                    <p className="text-xs text-text-secondary mt-0.5 leading-snug">
                      List pitches &amp; manage slots
                    </p>
                  </button>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={roleChoiceTermsAccepted}
                    onChange={(e) => setRoleChoiceTermsAccepted(e.target.checked)}
                    disabled={isSavingRoleChoice}
                    className="mt-0.5 h-4 w-4 rounded border-border-subtle accent-primary-lime shrink-0 cursor-pointer"
                  />
                  <span className="text-xs text-text-secondary leading-relaxed">
                    I agree to the{" "}
                    <Link
                      to="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-text-primary underline decoration-primary-lime/60 underline-offset-2 hover:text-primary-lime"
                    >
                      Terms of Service
                    </Link>{" "}
                    and{" "}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-text-primary underline decoration-primary-lime/60 underline-offset-2 hover:text-primary-lime"
                    >
                      Privacy Policy
                    </Link>
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleCompleteRoleChoice}
                  disabled={isSavingRoleChoice || !roleChoiceTermsAccepted}
                  className="w-full min-h-[50px] flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] rounded-xl font-extrabold text-[14.5px] transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-primary-lime/20 active:scale-[0.99]"
                >
                  {isSavingRoleChoice ? (
                    <>
                      <Loader2 className="animate-spin" size={18} />
                      <span>Setting up account...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        Continue as {selectedRoleChoice === "OWNER" ? "Pitch Manager" : "Player"}
                      </span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>

                {!roleChoiceTermsAccepted && !isSavingRoleChoice && (
                  <p className="text-xs text-text-secondary text-center">
                    Agree to the Terms &amp; Privacy Policy to continue.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleCancelIncompleteAuth}
                  disabled={isSavingRoleChoice}
                  className="w-full min-h-[40px] text-center text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : showMissingProfileErrorStep ? (
              /* State 3: Missing Profile Recovery */
              <div className="space-y-4">
                <div className="bg-red-500/10 border border-red-500/25 p-3.5 rounded-xl flex items-start gap-2.5">
                  <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={17} />
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400 leading-relaxed">
                    {error ||
                      authError ||
                      profileError ||
                      "We couldn't load your account profile. Please retry or sign out."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    clearAuthError();
                    retryProfileLoad();
                  }}
                  className="w-full min-h-[50px] flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] rounded-xl font-extrabold text-[14.5px] transition-all cursor-pointer shadow-lg shadow-primary-lime/20"
                >
                  <RefreshCw size={16} />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelIncompleteAuth}
                  className="w-full min-h-[40px] text-center text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              /* State 4: Main Sign In / Register / Forgot Password Flow */
              <>
                {/* Architectural Segmented Mode Switcher */}
                {mode !== "FORGOT_PASSWORD" && (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="grid grid-cols-2 p-1 rounded-xl tab-track-premium mb-5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "SIGN_IN"}
                      onClick={() => switchMode("SIGN_IN")}
                      className={`relative min-h-[40px] rounded-lg text-[13px] font-bold transition-colors cursor-pointer ${
                        mode === "SIGN_IN"
                          ? "text-text-primary"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {mode === "SIGN_IN" && (
                        <motion.span
                          layoutId="auth-mode-pill"
                          transition={TAB_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-lg bg-surface-card tab-active-shadow pointer-events-none"
                        />
                      )}
                      <span className="relative z-10">Log In</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "SIGN_UP"}
                      onClick={() => switchMode("SIGN_UP")}
                      className={`relative min-h-[40px] rounded-lg text-[13px] font-bold transition-colors cursor-pointer ${
                        mode === "SIGN_UP"
                          ? "text-text-primary"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {mode === "SIGN_UP" && (
                        <motion.span
                          layoutId="auth-mode-pill"
                          transition={TAB_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-lg bg-surface-card tab-active-shadow pointer-events-none"
                        />
                      )}
                      <span className="relative z-10">Register</span>
                    </button>
                  </div>
                )}

                {/* Role Selector on Register */}
                {mode === "SIGN_UP" && (
                  <div className="mb-4 space-y-2">
                    <span className="block text-xs font-semibold text-text-secondary">
                      Account type
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsOwner(false)}
                        disabled={isGoogleLoading || loading || isSubmitting}
                        className={`relative p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          !isOwner
                            ? "bg-primary-lime/[0.09] border-primary-lime ring-1 ring-primary-lime/40"
                            : "bg-surface-raised/80 border-border-subtle hover:border-border-prominent"
                        }`}
                      >
                        {!isOwner && (
                          <span className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-primary-lime text-[#0A1006] flex items-center justify-center">
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                        <div className="flex items-center gap-2 pr-4">
                          <UserIcon
                            size={15}
                            className={!isOwner ? "text-primary-lime shrink-0" : "text-text-tertiary shrink-0"}
                          />
                          <span className="text-[13px] font-bold text-text-primary">Player</span>
                        </div>
                        <p className="text-[11px] text-text-secondary mt-1 leading-snug">
                          Find &amp; book pitches
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsOwner(true)}
                        disabled={isGoogleLoading || loading || isSubmitting}
                        className={`relative p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isOwner
                            ? "bg-primary-lime/[0.09] border-primary-lime ring-1 ring-primary-lime/40"
                            : "bg-surface-raised/80 border-border-subtle hover:border-border-prominent"
                        }`}
                      >
                        {isOwner && (
                          <span className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-primary-lime text-[#0A1006] flex items-center justify-center">
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                        <div className="flex items-center gap-2 pr-4">
                          <Building2
                            size={15}
                            className={isOwner ? "text-primary-lime shrink-0" : "text-text-tertiary shrink-0"}
                          />
                          <span className="text-[13px] font-bold text-text-primary">Pitch Manager</span>
                        </div>
                        <p className="text-[11px] text-text-secondary mt-1 leading-snug">
                          List pitches &amp; manage slots
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                {/* Terms Consent on Register (Applies to Google & Email Signup) */}
                {mode === "SIGN_UP" && (
                  <div className="mb-4">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        disabled={isGoogleLoading || loading || isSubmitting}
                        className="mt-0.5 h-4 w-4 rounded border-border-subtle accent-primary-lime shrink-0 cursor-pointer"
                      />
                      <span className="text-xs text-text-secondary leading-relaxed">
                        I agree to the{" "}
                        <Link
                          to="/terms"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-text-primary underline decoration-primary-lime/60 underline-offset-2 hover:text-primary-lime"
                        >
                          Terms of Service
                        </Link>{" "}
                        and{" "}
                        <Link
                          to="/privacy"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-text-primary underline decoration-primary-lime/60 underline-offset-2 hover:text-primary-lime"
                        >
                          Privacy Policy
                        </Link>
                      </span>
                    </label>
                  </div>
                )}

                {/* Google OAuth Button */}
                {mode !== "FORGOT_PASSWORD" && (
                  <div className="space-y-4 mb-5">
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={
                          isGoogleLoading ||
                          loading ||
                          isSubmitting ||
                          (mode === "SIGN_UP" && !termsAccepted)
                        }
                        className="w-full min-h-[48px] flex items-center justify-center gap-3 bg-surface-card hover:bg-surface-raised border border-border-subtle hover:border-border-prominent text-text-primary px-4 rounded-xl font-semibold text-[14px] transition-all active:scale-[0.99] shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {isGoogleLoading ? (
                          <>
                            <Loader2 className="animate-spin text-primary-lime" size={18} />
                            <span>Connecting to Google...</span>
                          </>
                        ) : (
                          <>
                            <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                fill="#4285F4"
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                              />
                              <path
                                fill="#34A853"
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                              />
                              <path
                                fill="#EA4335"
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                              />
                            </svg>
                            <span>
                              {mode === "SIGN_UP"
                                ? isOwner
                                  ? "Sign up with Google as Pitch Manager"
                                  : "Sign up with Google as Player"
                                : "Continue with Google"}
                            </span>
                          </>
                        )}
                      </button>
                      {mode === "SIGN_UP" && !termsAccepted && (
                        <p className="text-[11px] text-text-secondary">
                          Tick the Terms &amp; Privacy box above to enable Google sign-up.
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-px bg-border-subtle" />
                      <span className="text-[11px] font-medium text-text-tertiary uppercase tracking-wider">
                        or with email
                      </span>
                      <div className="flex-1 h-px bg-border-subtle" />
                    </div>
                  </div>
                )}

                {unauthorizedDomainMessage && (
                  <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-xl space-y-1.5 mb-4 text-left">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={17} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-medium text-text-primary leading-relaxed">
                          {unauthorizedDomainMessage}
                        </p>
                        <a
                          href={getSupportMailto("Pitchly Google sign-in help")}
                          className="inline-block text-xs font-bold text-primary-lime hover:underline"
                        >
                          Contact support
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {/* Email / Password Form */}
                <form onSubmit={handleSubmit} className="space-y-4">
                  <AnimatePresence initial={false}>
                    {error && (
                      <motion.div
                        key="auth-error"
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: [0, -4, 4, -2, 0] }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.28 }}
                        className="bg-red-500/10 border border-red-500/25 p-3.5 rounded-xl flex items-start gap-2.5"
                      >
                        <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={16} />
                        <p className="text-xs font-semibold text-red-600 dark:text-red-400 leading-relaxed">
                          {error}
                        </p>
                      </motion.div>
                    )}

                    {successMessage && (
                      <motion.div
                        key="auth-success"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="bg-emerald-500/10 border border-emerald-500/25 p-3.5 rounded-xl flex items-start gap-2.5"
                      >
                        <ShieldCheck className="text-emerald-500 shrink-0 mt-0.5" size={16} />
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 leading-relaxed">
                          {successMessage}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {mode === "SIGN_UP" && (
                    <>
                      <div>
                        <label
                          htmlFor="auth-fullname"
                          className="block text-xs font-semibold text-text-secondary mb-1.5"
                        >
                          Full name
                        </label>
                        <div className="relative">
                          <UserIcon
                            className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none ${
                              fullName.trim() ? "text-primary-lime" : "text-text-tertiary"
                            }`}
                            size={16}
                          />
                          <input
                            id="auth-fullname"
                            type="text"
                            required
                            autoComplete="name"
                            placeholder="e.g. Kato Emmanuel"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="w-full min-h-[48px] bg-surface-raised/80 focus:bg-surface-card border border-border-subtle focus:border-primary-lime focus:ring-2 focus:ring-primary-lime/20 rounded-xl pl-10 pr-4 text-[15px] font-medium text-text-primary outline-none transition-all placeholder:text-text-tertiary"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="auth-phone"
                          className="flex items-center justify-between text-xs font-semibold text-text-secondary mb-1.5"
                        >
                          <span>Uganda mobile number</span>
                          <span className="text-[11px] font-medium text-text-tertiary">
                            {isOwner ? "Required" : "Optional"}
                          </span>
                        </label>
                        <div className="relative">
                          <Phone
                            className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none ${
                              trimmedPhoneInput.length > 0 && isPhoneValidForSignup
                                ? "text-primary-lime"
                                : phoneInlineError
                                ? "text-red-500"
                                : "text-text-tertiary"
                            }`}
                            size={16}
                          />
                          <input
                            id="auth-phone"
                            type="tel"
                            required={isOwner}
                            autoComplete="tel"
                            placeholder="0772 123 456"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            onBlur={() => setPhoneTouched(true)}
                            className={`w-full min-h-[48px] bg-surface-raised/80 focus:bg-surface-card border rounded-xl pl-10 pr-4 text-[15px] font-medium text-text-primary outline-none transition-all placeholder:text-text-tertiary focus:ring-2 ${
                              phoneInlineError
                                ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                                : "border-border-subtle focus:border-primary-lime focus:ring-primary-lime/20"
                            }`}
                          />
                        </div>
                        {phoneInlineError && (
                          <p className="text-xs font-medium text-red-600 dark:text-red-400 mt-1.5">
                            {phoneInlineError}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-text-secondary mb-1.5"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none ${
                          validateEmail(email) ? "text-primary-lime" : "text-text-tertiary"
                        }`}
                        size={16}
                      />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full min-h-[48px] bg-surface-raised/80 focus:bg-surface-card border border-border-subtle focus:border-primary-lime focus:ring-2 focus:ring-primary-lime/20 rounded-xl pl-10 pr-4 text-[15px] font-medium text-text-primary outline-none transition-all placeholder:text-text-tertiary"
                      />
                    </div>
                  </div>

                  {mode !== "FORGOT_PASSWORD" && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="auth-password"
                          className="text-xs font-semibold text-text-secondary"
                        >
                          Password
                        </label>
                        {mode === "SIGN_IN" && (
                          <button
                            type="button"
                            onClick={() => switchMode("FORGOT_PASSWORD")}
                            className="text-xs font-semibold text-primary-lime hover:underline cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock
                          className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none ${
                            isPasswordLongEnough ? "text-primary-lime" : "text-text-tertiary"
                          }`}
                          size={16}
                        />
                        <input
                          id="auth-password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={mode === "SIGN_UP" ? 8 : 6}
                          autoComplete={mode === "SIGN_UP" ? "new-password" : "current-password"}
                          placeholder={mode === "SIGN_UP" ? "Minimum 8 characters" : "Enter your password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full min-h-[48px] bg-surface-raised/80 focus:bg-surface-card border border-border-subtle focus:border-primary-lime focus:ring-2 focus:ring-primary-lime/20 rounded-xl pl-10 pr-12 text-[15px] font-medium text-text-primary outline-none transition-all placeholder:text-text-tertiary"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-text-tertiary hover:text-text-primary transition-colors cursor-pointer rounded-lg"
                        >
                          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                      {mode === "SIGN_UP" && (
                        <p
                          className={`text-[11px] mt-1.5 ${
                            password.length === 0
                              ? "text-text-tertiary"
                              : password.length >= 8
                              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                              : "text-red-600 dark:text-red-400 font-semibold"
                          }`}
                        >
                          {password.length >= 8
                            ? "Password strength looks good."
                            : "Must be at least 8 characters."}
                        </p>
                      )}
                    </div>
                  )}

                  {mode === "SIGN_UP" && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-xs font-semibold text-text-secondary mb-1.5"
                      >
                        Confirm password
                      </label>
                      <div className="relative">
                        <Lock
                          className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none ${
                            doPasswordsMatch
                              ? "text-primary-lime"
                              : confirmPasswordInlineError
                              ? "text-red-500"
                              : "text-text-tertiary"
                          }`}
                          size={16}
                        />
                        <input
                          id="auth-confirm-password"
                          type={showConfirmPassword ? "text" : "password"}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Re-enter your password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className={`w-full min-h-[48px] bg-surface-raised/80 focus:bg-surface-card border rounded-xl pl-10 pr-12 text-[15px] font-medium text-text-primary outline-none transition-all placeholder:text-text-tertiary focus:ring-2 ${
                            confirmPasswordInlineError
                              ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                              : "border-border-subtle focus:border-primary-lime focus:ring-primary-lime/20"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          aria-label={
                            showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                          }
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-text-tertiary hover:text-text-primary transition-colors cursor-pointer rounded-lg"
                        >
                          {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                      {confirmPasswordInlineError && (
                        <p className="text-xs font-medium text-red-600 dark:text-red-400 mt-1.5">
                          {confirmPasswordInlineError}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting || loading || !isFormValid()}
                      className="w-full min-h-[50px] flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#9BE900] text-[#0A1006] rounded-xl font-extrabold text-[15px] tracking-tight transition-all disabled:opacity-45 disabled:cursor-not-allowed shadow-lg shadow-primary-lime/20 active:scale-[0.99] cursor-pointer"
                    >
                      {isSubmitting || loading ? (
                        <>
                          <Loader2 className="animate-spin" size={18} />
                          <span>
                            {mode === "SIGN_UP"
                              ? "Creating account..."
                              : mode === "FORGOT_PASSWORD"
                              ? "Sending link..."
                              : "Signing in..."}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>
                            {mode === "SIGN_IN"
                              ? "Sign In"
                              : mode === "SIGN_UP"
                              ? isOwner
                                ? "Create Manager Account"
                                : "Create Player Account"
                              : "Send Reset Link"}
                          </span>
                          <ArrowRight size={16} />
                        </>
                      )}
                    </button>

                    {!isFormValid() && !isSubmitting && !loading && (
                      <p className="text-[11px] text-text-tertiary leading-relaxed mt-2.5 text-center">
                        Still needed: {missingRequirements.join(", ")}.
                      </p>
                    )}
                  </div>

                  {mode === "FORGOT_PASSWORD" && (
                    <button
                      type="button"
                      onClick={() => switchMode("SIGN_IN")}
                      className="w-full min-h-[40px] text-center text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                    >
                      Back to Log In
                    </button>
                  )}
                </form>

                {/* Inline Support Footer */}
                <div className="mt-6 pt-5 border-t border-border-subtle text-center text-xs text-text-secondary">
                  <span>Need assistance? </span>
                  <a
                    href={getSupportMailto("Pitchly sign-in help")}
                    className="font-semibold text-text-primary hover:text-primary-lime transition-colors"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  {hasWhatsApp() && (
                    <>
                      <span className="mx-1.5 text-text-tertiary">·</span>
                      <a
                        href={getWhatsAppUrl("Hello Pitchly Support, I need help signing in") || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        WhatsApp
                      </a>
                    </>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </div>

        {/* Bottom Security Line */}
        <footer className="w-full px-4 sm:px-6 lg:px-10 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-white/60 lg:text-text-tertiary">
            <ShieldCheck size={13} className="text-primary-lime" />
            <span>Encrypted connection · Pitchly Uganda</span>
          </p>
        </footer>
      </main>
    </div>
  );
};
