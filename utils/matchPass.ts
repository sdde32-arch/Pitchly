export interface ParsedMatchPass {
  raw: string;
  bookingId?: string;
  refCode?: string;
}

const MATCH_PASS_PREFIX = "PITCHLY:PASS:v1:";

/**
 * Returns a consistent, human-readable booking reference code (without leading '#').
 * Preserves an explicit bookingRef (e.g. "FTL-1A2B3C") intact, or falls back to the last 8 chars of the ID.
 */
export function getBookingRefCode(
  booking?: { bookingRef?: string | null; id?: string | null } | null,
  fallbackId?: string | null
): string {
  const explicitRef = String(booking?.bookingRef || "")
    .replace(/^#/, "")
    .trim();
  if (explicitRef) {
    return explicitRef.toUpperCase();
  }
  const rawId = String(booking?.id || fallbackId || "").trim();
  return rawId.slice(-8).toUpperCase();
}

/**
 * Generates a compact, canonical, scannable QR payload for a Pitchly Match Pass.
 */
export function buildMatchPassPayload(bookingId: string, refCode?: string): string {
  const cleanId = String(bookingId || "").trim();
  const cleanRef = String(refCode || cleanId.slice(-8))
    .replace(/^#/, "")
    .trim()
    .toUpperCase();
  return `${MATCH_PASS_PREFIX}${cleanId}:${cleanRef}`;
}

/**
 * Parses raw scanned QR text or manual owner entry into a booking ID and/or short reference code.
 * Supports:
 *  - Canonical QR payload: PITCHLY:PASS:v1:<bookingId>:<refCode>
 *  - Confirmation URLs: .../booking-confirmation/<bookingId>
 *  - Short ref codes: #ABC12345 or ABC12345
 *  - Direct Firestore booking document IDs
 */
export function parseMatchPassInput(rawInput: string): ParsedMatchPass {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return { raw: "" };
  }

  if (raw.startsWith(MATCH_PASS_PREFIX)) {
    const rest = raw.slice(MATCH_PASS_PREFIX.length);
    const parts = rest.split(":");
    const bookingId = parts[0]?.trim() || undefined;
    const refCode = parts[1]?.trim().toUpperCase() || undefined;
    return { raw, bookingId, refCode };
  }

  // Handle full booking-confirmation URLs
  const urlMatch = raw.match(/booking-confirmation\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) {
    const bookingId = urlMatch[1].trim();
    return {
      raw,
      bookingId,
      refCode: bookingId.slice(-8).toUpperCase(),
    };
  }

  const stripped = raw.replace(/^#/, "").trim();
  const upper = stripped.toUpperCase();

  // Short reference codes are typically 6-10 alphanumeric characters
  if (stripped.length <= 12) {
    return { raw, refCode: upper, bookingId: stripped };
  }

  return {
    raw,
    bookingId: stripped,
    refCode: upper.slice(-8),
  };
}
