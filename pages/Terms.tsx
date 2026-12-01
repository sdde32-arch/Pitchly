import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";
import { Logo } from "../components/Logo";
import { TERMS_VERSION } from "../constants/legal";

export const Terms: React.FC = () => {
  return (
    <div className="min-h-screen w-full bg-[#fafafa] dark:bg-[#0e0f12] text-text-primary p-4 sm:p-8 font-body">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-text-secondary hover:text-primary-lime transition-colors"
          >
            <ArrowLeft size={15} />
            Back to Sign In
          </Link>
          <Logo size={32} showText={true} />
        </div>

        <div className="p-6 sm:p-8 rounded-2xl bg-surface-card border border-border-subtle shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <FileText size={20} className="text-primary-lime shrink-0" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-text-primary">
              Terms of Service
            </h1>
          </div>

          <p className="text-xs font-bold uppercase tracking-wider text-text-tertiary">
            Version: {TERMS_VERSION}
          </p>

          <div className="pt-2 border-t border-border-subtle text-sm text-text-secondary leading-relaxed">
            <p>[PLACEHOLDER - legal text to be inserted]</p>
          </div>

          <div className="pt-4 border-t border-border-subtle flex items-center justify-between text-xs text-text-secondary">
            <span>Also read our legal notices:</span>
            <Link
              to="/privacy"
              className="font-bold text-primary-lime hover:underline"
            >
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
