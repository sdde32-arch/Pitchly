import React, { useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Lock } from "lucide-react";
import { buildMatchPassPayload } from "../../utils/matchPass";

interface MatchPassQrProps {
  bookingId: string;
  refCode?: string;
  size?: number;
  locked?: boolean;
  lockedLabel?: string;
  compact?: boolean;
  showCopyRef?: boolean;
}

export const MatchPassQr: React.FC<MatchPassQrProps> = ({
  bookingId,
  refCode,
  size = 156,
  locked = false,
  lockedLabel = "Activates after manager verifies",
  compact = false,
  showCopyRef = true,
}) => {
  const [copied, setCopied] = useState(false);
  const svgWrapRef = useRef<HTMLDivElement>(null);

  const normalizedRef = useMemo(() => {
    const raw = (refCode || bookingId || "").replace(/^#/, "").trim();
    return (raw.length > 10 ? raw.slice(-8) : raw).toUpperCase();
  }, [bookingId, refCode]);

  const payload = useMemo(
    () => buildMatchPassPayload(bookingId, normalizedRef),
    [bookingId, normalizedRef]
  );

  const handleCopyRef = () => {
    if (!normalizedRef) return;
    navigator.clipboard?.writeText(`#${normalizedRef}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`bg-white rounded-xl flex flex-col items-center justify-center text-neutral-900 border border-neutral-200 ${
        compact ? "p-2.5 gap-1.5" : "p-4 gap-2.5"
      }`}
    >
      <div
        ref={svgWrapRef}
        className="relative flex items-center justify-center rounded-lg bg-white p-1.5"
      >
        <div className={locked ? "blur-[3px] opacity-40 select-none pointer-events-none" : ""}>
          <QRCodeSVG
            value={payload}
            size={size}
            level="M"
            bgColor="#FFFFFF"
            fgColor="#0B0F19"
            includeMargin={false}
          />
        </div>
        {locked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            <div className="w-8 h-8 rounded-full bg-neutral-900 text-amber-400 flex items-center justify-center shadow-md mb-1">
              <Lock size={15} />
            </div>
            <span className="text-[10px] font-extrabold text-neutral-900 bg-white/95 px-2 py-0.5 rounded-md shadow-xs leading-tight">
              {lockedLabel}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="font-mono text-xs font-extrabold tracking-widest text-neutral-800">
          #{normalizedRef}
        </span>
        {showCopyRef && !compact && (
          <button
            type="button"
            onClick={handleCopyRef}
            aria-label="Copy booking reference"
            className="p-1 rounded-md text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
          </button>
        )}
      </div>
    </div>
  );
};
