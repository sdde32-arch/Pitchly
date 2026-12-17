import React, { useState, useEffect } from "react";
import { sendEmailVerification } from "firebase/auth";
import { Mail, RefreshCw, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { auth } from "../lib/firebase";
import { useUser } from "../context/UserContext";
import { getAuthErrorMessage } from "../utils/authErrors";

const RESEND_COOLDOWN_SECONDS = 60;
let lastVerificationEmailSentAt = 0;

function getRemainingCooldown(): number {
  if (!lastVerificationEmailSentAt) return 0;
  const elapsedSec = Math.floor((Date.now() - lastVerificationEmailSentAt) / 1000);
  return Math.max(0, RESEND_COOLDOWN_SECONDS - elapsedSec);
}

interface EmailVerificationBannerProps {
  variant?: "banner" | "blocking";
}

export const EmailVerificationBanner: React.FC<EmailVerificationBannerProps> = ({
  variant = "banner",
}) => {
  const { user, emailVerified, isPasswordUser, refreshEmailVerified } = useUser();
  const [cooldown, setCooldown] = useState<number>(() => getRemainingCooldown());
  const [isResending, setIsResending] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown(getRemainingCooldown());
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  if (!user || emailVerified) {
    return null;
  }

  if (variant === "banner" && !isPasswordUser) {
    return null;
  }

  const userEmail = user.email || "your email address";

  const handleResend = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || isResending || cooldown > 0) return;

    setIsResending(true);
    setStatusMessage(null);
    try {
      await sendEmailVerification(currentUser);
      lastVerificationEmailSentAt = Date.now();
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStatusMessage({
        type: "info",
        text: "Verification email sent. Check your inbox and spam folder.",
      });
    } catch (err: unknown) {
      const code =
        err &&
        typeof err === "object" &&
        "code" in err &&
        typeof (err as { code?: unknown }).code === "string"
          ? (err as { code: string }).code
          : "";
      if (code === "auth/too-many-requests") {
        lastVerificationEmailSentAt = Date.now();
        setCooldown(RESEND_COOLDOWN_SECONDS);
        setStatusMessage({
          type: "error",
          text: "Too many verification emails requested. Please wait a few minutes and check your spam folder.",
        });
      } else {
        setStatusMessage({
          type: "error",
          text:
            getAuthErrorMessage(err) ||
            "We couldn't send the verification email right now. Please try again.",
        });
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleCheckVerified = async () => {
    if (isChecking) return;
    setIsChecking(true);
    setStatusMessage(null);
    try {
      const verified = await refreshEmailVerified();
      if (!verified) {
        setStatusMessage({
          type: "info",
          text: "Not verified yet. Open the link in your email, then tap \"I've verified\" again.",
        });
      }
    } catch (err: unknown) {
      setStatusMessage({
        type: "error",
        text:
          getAuthErrorMessage(err) ||
          "Couldn't check your verification status. Check your connection and try again.",
      });
    } finally {
      setIsChecking(false);
    }
  };

  if (variant === "blocking") {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-400/50 bg-amber-50 dark:bg-amber-500/10 p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Mail size={18} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-100">
              Email verification required to submit your pitch
            </p>
            <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
              Please verify your email. We sent a link to{" "}
              <strong className="font-bold break-all">{userEmail}</strong>. You can keep filling in the form while you verify.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResend}
            disabled={isResending || cooldown > 0}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isResending ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Sending...</span>
              </>
            ) : cooldown > 0 ? (
              <span>Resend email ({cooldown}s)</span>
            ) : (
              <>
                <RefreshCw size={13} />
                <span>Resend email</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={isChecking}
            className="px-3.5 py-2 rounded-xl bg-surface-card hover:bg-surface-raised border border-amber-400/50 text-text-primary text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isChecking ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Checking...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                <span>I&apos;ve verified</span>
              </>
            )}
          </button>
        </div>

        {statusMessage && (
          <p
            className={`text-xs font-semibold flex items-start gap-1.5 ${
              statusMessage.type === "error"
                ? "text-red-700 dark:text-red-400"
                : "text-amber-900 dark:text-amber-200"
            }`}
          >
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span>{statusMessage.text}</span>
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      role="status"
      className="w-full bg-amber-500/[0.08] dark:bg-amber-500/[0.10] border-b border-amber-500/20 text-text-primary z-40 shrink-0"
    >
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-2.5 flex-nowrap overflow-hidden">
        <div
          className="flex items-center gap-2 min-w-0 flex-1"
          title={
            statusMessage
              ? statusMessage.text
              : `Verify your email. Link sent to ${userEmail}.`
          }
        >
          <Mail size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
          <p className="text-xs font-medium leading-none truncate min-w-0 text-text-secondary">
            {statusMessage ? (
              <span
                className={
                  statusMessage.type === "error"
                    ? "text-red-600 dark:text-red-400 font-semibold"
                    : "text-amber-700 dark:text-amber-300 font-semibold"
                }
              >
                {statusMessage.text}
              </span>
            ) : (
              <>
                <span className="font-semibold text-text-primary">Verify email</span>
                <span className="mx-1.5 text-text-tertiary" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline">Link sent to </span>
                <span className="font-medium text-text-primary">{userEmail}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={handleResend}
            disabled={isResending || cooldown > 0}
            className="h-6.5 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isResending ? (
              <>
                <Loader2 size={11} className="animate-spin shrink-0" />
                <span>Sending</span>
              </>
            ) : cooldown > 0 ? (
              <span className="tabular-nums">Resend ({cooldown}s)</span>
            ) : (
              <span>Resend</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={isChecking}
            className="h-6.5 px-2.5 rounded-lg bg-surface-card hover:bg-surface-raised border border-border-subtle text-text-primary text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {isChecking ? (
              <>
                <Loader2 size={11} className="animate-spin shrink-0" />
                <span>Checking</span>
              </>
            ) : (
              <>
                <span className="hidden sm:inline">I&apos;ve verified</span>
                <span className="sm:hidden">Verified</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
