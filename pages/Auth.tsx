import React, { useState, useEffect, useCallback } from "react";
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
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  Shield,
  Eye,
  EyeOff,
  Building2,
  RefreshCw,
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
    const stateRole = typeof stateParams.role === "string" ? stateParams.role.toLowerCase() : "";
    const roleParam = searchParams.get("role")?.toLowerCase();
    const ownerParam = searchParams.get("isOwner")?.toLowerCase();
    const isOwnerIntent =
      Boolean(stateParams.isOwner) ||
      stateRole === "owner" ||
      roleParam === "owner" ||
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
    if (stateParams.isOwner || stateParams.role === "owner" || stateParams.role === "OWNER") return true;
    const roleParam = searchParams.get("role")?.toLowerCase();
    const ownerParam = searchParams.get("isOwner")?.toLowerCase();
    return roleParam === "owner" || ownerParam === "true";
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

  // Redirect once user AND Firestore profile are loaded (and no role choice / retry / active submit is pending)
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

    // Briefly show upgrade notice (e.g. player upgraded to Pitch Owner via Google) before redirecting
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
      ? "Phone number is required for Pitch Owner accounts."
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
        missing.push("a Uganda phone number (required for Pitch Owners)");
      } else if (normalizedPhone === null) {
        missing.push("a valid Uganda phone number");
      }
    } else if (trimmedPhoneInput.length > 0 && normalizedPhone === null) {
      missing.push("a valid Uganda phone number");
    }
    if (!validateEmail(email)) missing.push("a valid email address");
    if (password.length < 8) missing.push("a password of at least 8 characters");
    if (!doPasswordsMatch) missing.push("matching passwords");
    if (!termsAccepted) missing.push("agreement to the Terms of Service and Privacy Policy");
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
            // Firebase Auth account succeeded, but Firestore profile write failed even after retry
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
        // Navigation is handled by the useEffect once userProfile resolves via onSnapshot.
      } else if (mode === "FORGOT_PASSWORD") {
        await sendPasswordResetEmail(auth, email);
        setSuccessMessage("Password reset link sent to your email!");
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
      // On Register tab, pass the explicitly chosen role and recorded consent; on Sign In tab, prompt if brand-new user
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
        err && typeof err === "object" && "code" in err && typeof (err as { code?: unknown }).code === "string"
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

  return (
    <div
      className="fixed inset-0 h-full w-full bg-[#fafafa] dark:bg-[#0e0f12] overflow-y-auto overflow-x-hidden p-3 sm:p-6 animate-fadeIn font-body relative text-text-primary"
      style={{
        WebkitOverflowScrolling: "touch",
        touchAction: "pan-y",
      }}
    >
      {/* Visual Background Elements */}
      <div className="fixed top-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary-lime/5 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="fixed bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-blue-500/5 rounded-full blur-[120px] pointer-events-none"></div>

      <div className="max-w-md w-full mx-auto py-2 sm:py-6 pb-28 relative z-10 flex flex-col">
        <div className="mb-3 text-center animate-slideUp">
          <button
            onClick={() =>
              mode === "FORGOT_PASSWORD"
                ? setMode("SIGN_IN")
                : navigate("/onboarding")
            }
            className="mb-2 inline-flex items-center gap-1.5 text-text-secondary hover:text-primary-lime transition-all text-xs font-bold uppercase tracking-widest group cursor-pointer"
          >
            <ArrowLeft
              size={15}
              className="group-hover:-translate-x-1 transition-transform"
            />
            {mode === "FORGOT_PASSWORD" ? "Back to Login" : "Back to Intro"}
          </button>
          <Logo
            size={44}
            showText={true}
            showTagline={true}
            className="mx-auto"
          />
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-surface-card shadow-xl shadow-slate-200/50 dark:shadow-black/50 border border-border-subtle animate-slideUp">
          {authNotice && (
            <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 p-3.5 rounded-2xl mb-4 space-y-2 animate-fadeIn">
              <div className="flex items-start gap-2.5">
                <Shield className="text-emerald-500 shrink-0 mt-0.5" size={16} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 leading-relaxed">
                    {authNotice}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthNotice();
                      navigateToDestination();
                    }}
                    className="mt-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
                  >
                    Continue now
                  </button>
                </div>
              </div>
            </div>
          )}

          {pendingProfileRetry ? (
            <div className="space-y-4 py-2">
              <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 p-3.5 rounded-2xl flex items-start gap-2.5">
                <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={16} />
                <p className="text-xs font-bold text-red-600 dark:text-red-400 leading-relaxed">
                  {error ||
                    "Your account was created, but we couldn't save your profile. Please tap Retry."}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetryProfileSave}
                disabled={isRetryingProfile}
                className="w-full flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#96E600] text-accent-text py-3 rounded-full font-bold text-[13.5px] transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-primary-lime/20"
              >
                {isRetryingProfile ? (
                  <>
                    <Loader2 className="animate-spin" size={17} />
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
                className="w-full text-center text-xs font-bold text-text-secondary hover:text-text-primary transition-colors py-1 cursor-pointer"
              >
                Sign out and start over
              </button>
            </div>
          ) : showRoleChoiceStep ? (
            <div className="space-y-4 py-1 animate-fadeIn">
              <div className="text-center space-y-1">
                <h2 className="text-base font-black text-text-primary">
                  Choose your account type
                </h2>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Welcome{user?.displayName ? `, ${user.displayName}` : ""}! How will you use Pitchly?
                </p>
              </div>

              {error && (
                <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 p-3 rounded-2xl flex items-start gap-2.5">
                  <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={16} />
                  <p className="text-xs font-bold text-red-600 dark:text-red-400 leading-relaxed">
                    {error}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedRoleChoice("PLAYER")}
                  disabled={isSavingRoleChoice}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedRoleChoice === "PLAYER"
                      ? "bg-primary-lime/15 border-primary-lime text-text-primary shadow-xs"
                      : "bg-surface-raised border-border-subtle text-text-secondary hover:border-border-prominent"
                  }`}
                >
                  <UserIcon
                    size={18}
                    className={selectedRoleChoice === "PLAYER" ? "text-primary-lime mb-2" : "text-text-tertiary mb-2"}
                  />
                  <p className="text-xs font-black text-text-primary">Player</p>
                  <p className="text-[11px] text-text-secondary mt-0.5 leading-snug">
                    Find & book football pitches
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRoleChoice("OWNER")}
                  disabled={isSavingRoleChoice}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedRoleChoice === "OWNER"
                      ? "bg-primary-lime/15 border-primary-lime text-text-primary shadow-xs"
                      : "bg-surface-raised border-border-subtle text-text-secondary hover:border-border-prominent"
                  }`}
                >
                  <Building2
                    size={18}
                    className={selectedRoleChoice === "OWNER" ? "text-primary-lime mb-2" : "text-text-tertiary mb-2"}
                  />
                  <p className="text-xs font-black text-text-primary">Pitch Owner</p>
                  <p className="text-[11px] text-text-secondary mt-0.5 leading-snug">
                    List pitches & manage bookings
                  </p>
                </button>
              </div>

              <label className="flex items-start gap-2.5 px-1 cursor-pointer select-none">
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
                    className="font-bold text-primary-lime hover:underline"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-primary-lime hover:underline"
                  >
                    Privacy Policy
                  </Link>
                </span>
              </label>

              <button
                type="button"
                onClick={handleCompleteRoleChoice}
                disabled={isSavingRoleChoice || !roleChoiceTermsAccepted}
                className="w-full flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#96E600] text-accent-text py-3 rounded-full font-bold text-[13.5px] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md shadow-primary-lime/20 active:scale-[0.98]"
              >
                {isSavingRoleChoice ? (
                  <>
                    <Loader2 className="animate-spin" size={17} />
                    <span>Setting up account...</span>
                  </>
                ) : (
                  <span>
                    Continue as {selectedRoleChoice === "OWNER" ? "Pitch Owner" : "Player"}
                  </span>
                )}
              </button>

              {!roleChoiceTermsAccepted && !isSavingRoleChoice && (
                <p className="text-[11px] text-text-secondary text-center leading-relaxed">
                  Please agree to the Terms of Service and Privacy Policy to continue.
                </p>
              )}

              <button
                type="button"
                onClick={handleCancelIncompleteAuth}
                disabled={isSavingRoleChoice}
                className="w-full text-center text-xs font-bold text-text-secondary hover:text-text-primary transition-colors py-1 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : showMissingProfileErrorStep ? (
            <div className="space-y-4 py-2 animate-fadeIn">
              <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 p-3.5 rounded-2xl flex items-start gap-2.5">
                <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={16} />
                <p className="text-xs font-bold text-red-600 dark:text-red-400 leading-relaxed">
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
                className="w-full flex items-center justify-center gap-2 bg-primary-lime hover:bg-[#96E600] text-accent-text py-3 rounded-full font-bold text-[13.5px] transition-all cursor-pointer shadow-md shadow-primary-lime/20"
              >
                <RefreshCw size={16} />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={handleCancelIncompleteAuth}
                className="w-full text-center text-xs font-bold text-text-secondary hover:text-text-primary transition-colors py-1 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : (
            <>
              {mode !== "FORGOT_PASSWORD" && (
                <div className="flex gap-2 bg-surface-raised p-1 rounded-full mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("SIGN_IN");
                      setError(null);
                      setUnauthorizedDomainMessage(null);
                      clearAuthError();
                    }}
                    className={`flex-1 py-2.5 text-[11.5px] font-bold uppercase tracking-widest rounded-full transition-all cursor-pointer ${
                      mode === "SIGN_IN"
                        ? "bg-primary-lime text-accent-text shadow-sm shadow-primary-lime/20"
                        : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("SIGN_UP");
                      setError(null);
                      setUnauthorizedDomainMessage(null);
                      clearAuthError();
                    }}
                    className={`flex-1 py-2.5 text-[11.5px] font-bold uppercase tracking-widest rounded-full transition-all cursor-pointer ${
                      mode === "SIGN_UP"
                        ? "bg-primary-lime text-accent-text shadow-sm shadow-primary-lime/20"
                        : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    Register
                  </button>
                </div>
              )}

              {/* Role selector positioned ABOVE both Google signup and Email signup on Register tab */}
              {mode === "SIGN_UP" && (
                <div className="mb-4 space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-widest text-text-secondary px-1">
                    I am registering as
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsOwner(false)}
                      disabled={isGoogleLoading || loading || isSubmitting}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        !isOwner
                          ? "bg-primary-lime/15 border-primary-lime text-text-primary shadow-xs"
                          : "bg-surface-raised border-border-subtle text-text-secondary hover:border-border-prominent"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <UserIcon
                          size={15}
                          className={!isOwner ? "text-primary-lime shrink-0" : "text-text-tertiary shrink-0"}
                        />
                        <span className="text-xs font-black text-text-primary">Player</span>
                      </div>
                      <p className="text-[10px] text-text-secondary mt-1 leading-snug">
                        Find & book pitches
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsOwner(true)}
                      disabled={isGoogleLoading || loading || isSubmitting}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        isOwner
                          ? "bg-primary-lime/15 border-primary-lime text-text-primary shadow-xs"
                          : "bg-surface-raised border-border-subtle text-text-secondary hover:border-border-prominent"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Building2
                          size={15}
                          className={isOwner ? "text-primary-lime shrink-0" : "text-text-tertiary shrink-0"}
                        />
                        <span className="text-xs font-black text-text-primary">Pitch Owner</span>
                      </div>
                      <p className="text-[10px] text-text-secondary mt-1 leading-snug">
                        List pitches & manage slots
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Terms & Privacy consent checkbox on Register tab (required for both Google and Email registration) */}
              {mode === "SIGN_UP" && (
                <div className="mb-3.5 px-1">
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
                        className="font-bold text-primary-lime hover:underline"
                      >
                        Terms of Service
                      </Link>{" "}
                      and{" "}
                      <Link
                        to="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-primary-lime hover:underline"
                      >
                        Privacy Policy
                      </Link>
                    </span>
                  </label>
                </div>
              )}

              {mode !== "FORGOT_PASSWORD" && (
                <div className="space-y-3 mb-4">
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
                      className="w-full flex items-center justify-center gap-3 bg-surface-raised hover:bg-surface-card border border-border-subtle hover:border-primary-lime/40 text-text-primary py-2.5 px-4 rounded-full font-bold text-[13px] transition-all duration-200 active:scale-[0.98] shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isGoogleLoading ? (
                        <>
                          <Loader2 className="animate-spin text-primary-lime" size={17} />
                          <span>Signing in with Google...</span>
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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
                                ? "Sign up with Google as Pitch Owner"
                                : "Sign up with Google as Player"
                              : "Continue with Google"}
                          </span>
                        </>
                      )}
                    </button>
                    {mode === "SIGN_UP" && !termsAccepted && (
                      <p className="text-[11px] text-text-secondary px-2">
                        Tick the Terms &amp; Privacy box above to enable Google sign-up.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-border-subtle"></div>
                    <span className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">
                      or continue with email
                    </span>
                    <div className="flex-1 h-px bg-border-subtle"></div>
                  </div>
                </div>
              )}

              {unauthorizedDomainMessage && (
                <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-2xl space-y-2 mb-4 animate-fadeIn text-left">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={17} />
                    <div className="min-w-0 flex-1 space-y-1.5">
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

              <form onSubmit={handleSubmit} className="space-y-3">
                {error && (
                  <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 p-3 rounded-2xl flex items-center gap-2.5 animate-shake">
                    <AlertCircle
                      className="text-red-500 shrink-0 mt-0.5"
                      size={16}
                    />
                    <p className="text-[11px] font-bold text-red-600 dark:text-red-400 leading-relaxed">
                      {error}
                    </p>
                  </div>
                )}
                {successMessage && (
                  <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 p-3 rounded-2xl flex items-center gap-2.5 animate-fadeIn">
                    <Shield
                      className="text-emerald-500 shrink-0 mt-0.5"
                      size={16}
                    />
                    <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 leading-relaxed uppercase tracking-widest">
                      {successMessage}
                    </p>
                  </div>
                )}
                {mode === "SIGN_UP" && (
                  <>
                    <div className="relative group">
                      <UserIcon
                        className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${fullName ? "text-primary-lime" : "text-[#71717A]"}`}
                        size={16}
                      />
                      <input
                        type="text"
                        required
                        placeholder="Full Name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full bg-surface-raised border border-border-subtle focus:border-primary-lime rounded-full py-2.5 pl-10 pr-4 text-base min-h-11 font-medium text-text-primary outline-none transition-all placeholder:text-slate-400 focus:bg-surface-card"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="relative group">
                        <Phone
                          className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${
                            trimmedPhoneInput.length > 0 && isPhoneValidForSignup
                              ? "text-primary-lime"
                              : phoneInlineError
                              ? "text-red-500"
                              : "text-[#71717A]"
                          }`}
                          size={16}
                        />
                        <input
                          type="tel"
                          required={isOwner}
                          placeholder={
                            isOwner
                              ? "Phone Number (Required, e.g. 0772 123 456)"
                              : "Phone Number (Optional, e.g. 0772 123 456)"
                          }
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          onBlur={() => setPhoneTouched(true)}
                          className={`w-full bg-surface-raised border rounded-full py-2.5 pl-10 pr-4 text-base min-h-11 font-medium text-text-primary outline-none transition-all placeholder:text-slate-400 focus:bg-surface-card ${
                            phoneInlineError
                              ? "border-red-400 focus:border-red-500"
                              : "border-border-subtle focus:border-primary-lime"
                          }`}
                        />
                      </div>
                      {phoneInlineError && (
                        <p className="text-[11px] font-semibold text-red-600 dark:text-red-400 px-3">
                          {phoneInlineError}
                        </p>
                      )}
                    </div>
                  </>
                )}
                <div className="relative group">
                  <Mail
                    className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${validateEmail(email) ? "text-primary-lime" : "text-[#71717A]"}`}
                    size={16}
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email Address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-surface-raised border border-border-subtle focus:border-primary-lime rounded-full py-2.5 pl-10 pr-4 text-base min-h-11 font-medium text-text-primary outline-none transition-all placeholder:text-slate-400 focus:bg-surface-card"
                  />
                </div>
                {mode !== "FORGOT_PASSWORD" && (
                  <div className="space-y-1">
                    <div className="relative group">
                      <Lock
                        className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${isPasswordLongEnough ? "text-primary-lime" : "text-[#71717A]"}`}
                        size={16}
                      />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={mode === "SIGN_UP" ? 8 : 6}
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-surface-raised border border-border-subtle focus:border-primary-lime rounded-full py-2.5 pl-10 pr-10 text-base min-h-11 font-medium text-text-primary outline-none transition-all placeholder:text-slate-400 focus:bg-surface-card"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-primary-lime cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {mode === "SIGN_UP" && (
                      <p
                        className={`text-[11px] px-3 ${
                          password.length === 0
                            ? "text-text-secondary"
                            : password.length >= 8
                            ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                            : "text-red-600 dark:text-red-400 font-semibold"
                        }`}
                      >
                        At least 8 characters.
                      </p>
                    )}
                  </div>
                )}

                {mode === "SIGN_UP" && (
                  <div className="space-y-1">
                    <div className="relative group">
                      <Lock
                        className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${
                          doPasswordsMatch
                            ? "text-primary-lime"
                            : confirmPasswordInlineError
                            ? "text-red-500"
                            : "text-[#71717A]"
                        }`}
                        size={16}
                      />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        minLength={8}
                        placeholder="Confirm Password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={`w-full bg-surface-raised border rounded-full py-2.5 pl-10 pr-10 text-base min-h-11 font-medium text-text-primary outline-none transition-all placeholder:text-slate-400 focus:bg-surface-card ${
                          confirmPasswordInlineError
                            ? "border-red-400 focus:border-red-500"
                            : "border-border-subtle focus:border-primary-lime"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-primary-lime cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {confirmPasswordInlineError && (
                      <p className="text-[11px] font-semibold text-red-600 dark:text-red-400 px-3">
                        {confirmPasswordInlineError}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || loading || !isFormValid()}
                  className="w-full flex items-center justify-center gap-2 mt-4 bg-primary-lime hover:bg-[#96E600] text-accent-text py-3 rounded-full font-bold text-[13.5px] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-primary-lime/20 active:scale-[0.98] cursor-pointer"
                >
                  {isSubmitting || loading ? (
                    <>
                      <Loader2 className="animate-spin" size={17} />
                      <span>{mode === "SIGN_UP" ? "Creating..." : "Loading..."}</span>
                    </>
                  ) : mode === "SIGN_IN" ? (
                    "Enter Pitch"
                  ) : mode === "SIGN_UP" ? (
                    isOwner ? "Register Pitch Owner Account" : "Register Player Account"
                  ) : (
                    "Reset Password"
                  )}
                </button>

                {!isFormValid() && !isSubmitting && !loading && (
                  <p className="text-[11px] text-text-secondary leading-relaxed px-2 pt-1">
                    Still needed: {missingRequirements.join(", ")}.
                  </p>
                )}

                {mode === "SIGN_IN" && (
                  <button
                    type="button"
                    onClick={() => setMode("FORGOT_PASSWORD")}
                    className="w-full text-center text-[11px] font-bold text-text-secondary hover:text-primary-lime transition-colors mt-4"
                  >
                    Forgot Password?
                  </button>
                )}

                <div className="mt-5 pt-4 border-t border-border-subtle text-center text-xs text-text-secondary">
                  <span>Need help? </span>
                  <a
                    href={getSupportMailto("Pitchly sign-in help")}
                    className="text-primary-lime hover:underline font-medium"
                  >
                    Email {SUPPORT_EMAIL}
                  </a>
                  {hasWhatsApp() && (
                    <>
                      <span className="mx-1.5 text-text-tertiary">•</span>
                      <a
                        href={getWhatsAppUrl("Hello Pitchly Support, I need help signing in") || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-500 hover:underline font-medium"
                      >
                        WhatsApp
                      </a>
                    </>
                  )}
                </div>
              </form>
            </>
          )}
        </div>

        <p className="mt-4 text-center text-[10px] font-bold text-[#71717A] uppercase tracking-[0.2em] flex items-center justify-center gap-2">
          <Shield size={12} className="text-primary-lime" /> Secure connection (HTTPS)
        </p>
      </div>
      <style>{` @keyframes shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } } .animate-shake { animation: shake 0.3s ease-in-out; } `}</style>
    </div>
  );
};
