import { Booking, SlotAvailability } from '../types/firebase';
import { BookingStatus, PaymentMethod } from '../types';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, query, where, orderBy, runTransaction, writeBatch, onSnapshot } from 'firebase/firestore';
import { offlineCacheService } from './offlineCacheService';
import { slotAlertService } from './slotAlertService';
import { isValidTransactionRef, normalizeUgPhone } from '../utils/validation';
import { computeCutoffMs } from '../utils/paymentCutoff';

export const PENDING_BOOKING_EXPIRATION_MINUTES = 15;
export const PENDING_BOOKING_EXPIRATION_MS = PENDING_BOOKING_EXPIRATION_MINUTES * 60 * 1000;

/**
 * Returns the ISO string of the kickoff moment in Africa/Kampala time (UTC+3, no DST),
 * formatted as `${date}T${HH}:${MM}:00+03:00`.
 * date is 'YYYY-MM-DD'. Takes the first time found in the slot string
 * (handles "18:00", "18:00 - 19:00", "6:00 PM", "9:30 AM", etc.).
 * If parsing fails, returns 23:59 of that day at +03:00.
 */
export function getKickoffISO(date: string, slot: string): string {
  const fallback = `${date}T23:59:00+03:00`;
  if (!date || !slot || typeof slot !== 'string') return fallback;
  try {
    const trimmed = slot.trim();
    // 12-hour format with AM/PM e.g. "6:00 PM", "6 PM", "06:30 pm", "6:00 PM - 7:00 PM"
    const match12 = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
    if (match12) {
      let hours = parseInt(match12[1], 10);
      const minutes = match12[2] ? parseInt(match12[2], 10) : 0;
      const meridiem = match12[3].toLowerCase();
      if (hours >= 1 && hours <= 12 && minutes >= 0 && minutes < 60) {
        if (meridiem === 'pm' && hours !== 12) hours += 12;
        else if (meridiem === 'am' && hours === 12) hours = 0;
        return `${date}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+03:00`;
      }
    }
    // 24-hour format e.g. "18:00", "18:00 - 19:00", "09:30"
    const match24 = trimmed.match(/^(\d{1,2}):(\d{2})/);
    if (match24) {
      const hours = parseInt(match24[1], 10);
      const minutes = parseInt(match24[2], 10);
      if (hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60) {
        return `${date}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+03:00`;
      }
    }
    // 24-hour hour-only format e.g. "18", "18 - 19"
    const matchHourOnly = trimmed.match(/^(\d{1,2})(?:\s*-\s*\d{1,2}|$)/);
    if (matchHourOnly) {
      const hours = parseInt(matchHourOnly[1], 10);
      if (hours >= 0 && hours < 24) {
        return `${date}T${String(hours).padStart(2, '0')}:00:00+03:00`;
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Checks if a TENTATIVE booking's hold window has expired.
 * Returns true when booking is TENTATIVE and holdExpiresAt is in the past.
 * Used by screens/components to derive and display an "Expired" hold state.
 */
export function isHoldExpired(booking: Partial<Booking> | null | undefined): boolean {
  if (!booking) return false;
  const isTentative =
    booking.status === BookingStatus.TENTATIVE ||
    (booking.status as any) === 'TENTATIVE';
  if (!isTentative) return false;

  const now = Date.now();
  if (booking.holdExpiresAt) {
    return new Date(booking.holdExpiresAt).getTime() <= now;
  }
  if (booking.createdAt) {
    return (new Date(booking.createdAt).getTime() + 48 * 60 * 60 * 1000) <= now;
  }
  return false;
}

/**
 * Returns the earliest kickoff moment in milliseconds across all slots of a booking.
 */
export function getBookingKickoffMs(booking: Partial<Booking> | null | undefined): number {
  if (!booking) return Date.now();
  const date = booking.date || '';
  const slots = Array.isArray(booking.slots) && booking.slots.length > 0
    ? booking.slots
    : (booking.time ? [booking.time] : []);
  if (slots.length === 0) return Date.now();
  const timestamps = slots.map(s => new Date(getKickoffISO(date, s)).getTime());
  return Math.min(...timestamps);
}

/**
 * Computes the auto-cancellation cutoff in milliseconds for a PAYMENT_SUBMITTED booking.
 * Proof submitted <1h before kickoff extends cutoff to kickoff itself.
 */
export function getPaymentCutoffMs(booking: Partial<Booking> | null | undefined): number {
  if (!booking) return Date.now();
  const kickoffMs = getBookingKickoffMs(booking);
  const submittedMs = booking.paymentSubmittedAt
    ? new Date(booking.paymentSubmittedAt).getTime()
    : (booking.createdAt ? new Date(booking.createdAt).getTime() : 0);
  return computeCutoffMs(kickoffMs, submittedMs);
}

/**
 * Returns true only if booking status is PAYMENT_SUBMITTED and current time >= payment cutoff.
 */
export function isPaymentCutoffPassed(booking: Partial<Booking> | null | undefined): boolean {
  if (!booking) return false;
  const isSubmitted =
    booking.status === BookingStatus.PAYMENT_SUBMITTED ||
    (booking.status as any) === 'PAYMENT_SUBMITTED';
  if (!isSubmitted) return false;
  return Date.now() >= getPaymentCutoffMs(booking);
}

const inFlightCutoffSweepIds = new Set<string>();

export const MAX_OPEN_UNPAID_HOLDS = 1;

/**
 * Counts active open unpaid tentative holds for a user.
 * Discards PREEMPTED, CANCELLED, REJECTED, and expired holds (via isHoldExpired).
 */
export function countOpenUnpaidHolds(bookings: Array<Partial<Booking>> | Booking[] | null | undefined): number {
  if (!Array.isArray(bookings)) return 0;
  return bookings.filter((b) => {
    if (!b) return false;
    const status = b.status as any;
    // PREEMPTED, CANCELLED, REJECTED and expired holds do not count
    if (status === BookingStatus.PREEMPTED || status === 'PREEMPTED') return false;
    if (status === BookingStatus.CANCELLED || status === 'CANCELLED') return false;
    if (status === BookingStatus.REJECTED || status === 'REJECTED') return false;

    const isTentative =
      status === BookingStatus.TENTATIVE ||
      status === 'TENTATIVE';
    if (!isTentative) return false;

    if (isHoldExpired(b)) return false;

    // Treat a TENTATIVE booking with a missing holdExpiresAt as expired once its booking date is in the past (Africa/Kampala)
    if (!b.holdExpiresAt && b.date) {
      const todayKampala = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala' }).format(new Date());
      if (b.date < todayKampala) return false;
    }

    return true;
  }).length;
}

export const ERROR_MESSAGES: Record<string, string> = {
  INVALID_HOLD: 'Invalid unpaid reservation details. Holds must use Cash payment, zero deposit, and tentative status.',
  CASH_ONLY_FOR_HOLDS: 'Cash payment is only available for pay-at-the-pitch unpaid reservations (tentative holds). Please pay a deposit or in full with MTN MoMo or Airtel Money.',
  PAYMENT_PROOF_REQUIRED: 'Please enter a valid mobile money transaction reference (6 to 25 characters, as on your MoMo message) or upload a payment screenshot.',
  PHONE_REQUIRED: 'A valid Ugandan phone number (e.g. 07XXXXXXXX or +2567XXXXXXXX) is required for unpaid reservations so the Pitch Manager can contact you.',
  OPEN_HOLD_LIMIT: 'You already have an open unpaid reservation. Pay a deposit or cancel it to reserve another.',
  SLOT_ALREADY_BOOKED: 'This slot is already booked and confirmed by another squad.',
  SLOT_ALREADY_TENTATIVE: 'This slot is already held by another player. Pay a deposit to take it.'
};

export const bookingService = {
  collectionPath: 'bookings',
  ERROR_MESSAGES,
  MAX_OPEN_UNPAID_HOLDS,
  countOpenUnpaidHolds,

  async create(booking: Booking): Promise<Booking> {
    console.log(`Creating booking in ${this.collectionPath}`, booking);

    const isTentativeBooking =
      (booking.status as any) === BookingStatus.TENTATIVE ||
      (booking.status as any) === 'TENTATIVE';

    const normalizedPaymentMethod = String(booking.paymentMethod || '').trim().toUpperCase();

    // a) if bookingTier is TENTATIVE or status TENTATIVE: require paymentMethod CASH (case-insensitive), depositAmount 0 and status TENTATIVE, else throw Error('INVALID_HOLD').
    if (isTentativeBooking) {
      const isCash = normalizedPaymentMethod === 'CASH';
      const isDepositZero = Number(booking.depositAmount || 0) === 0;
      const isStatusTentative =
        (booking.status as any) === BookingStatus.TENTATIVE ||
        (booking.status as any) === 'TENTATIVE';
      if (!isCash || !isDepositZero || !isStatusTentative) {
        throw new Error('INVALID_HOLD');
      }
    }

    // b) if paymentMethod is CASH and tier is not TENTATIVE: throw Error('CASH_ONLY_FOR_HOLDS').
    if (normalizedPaymentMethod === 'CASH' && booking.bookingTier !== 'TENTATIVE') {
      throw new Error('CASH_ONLY_FOR_HOLDS');
    }

    // c) if status is PAYMENT_SUBMITTED: require isValidTransactionRef(transactionRef) OR a paymentProofUrl longer than 10 characters, else throw Error('PAYMENT_PROOF_REQUIRED').
    const isSubmitted =
      booking.status === BookingStatus.PAYMENT_SUBMITTED ||
      (booking.status as any) === 'PAYMENT_SUBMITTED';

    if (typeof booking.transactionRef === 'string') {
      booking.transactionRef = booking.transactionRef.trim();
    }

    if (isSubmitted) {
      const hasValidTxRef = isValidTransactionRef(booking.transactionRef);
      const hasValidProofUrl = typeof booking.paymentProofUrl === 'string' && booking.paymentProofUrl.trim().length > 10;
      if (!hasValidTxRef && !hasValidProofUrl) {
        throw new Error('PAYMENT_PROOF_REQUIRED');
      }
    }

    // d) holds only: require a valid phone (normalizeUgPhone(booking.playerPhone)); if invalid throw Error('PHONE_REQUIRED'); store the normalized value in playerPhone.
    if (isTentativeBooking) {
      const normalizedPhone = normalizeUgPhone(booking.playerPhone);
      if (!normalizedPhone) {
        throw new Error('PHONE_REQUIRED');
      }
      booking.playerPhone = normalizedPhone;
    }

    // e) holds only: before the transaction query the player's own bookings (where playerId == auth uid),
    // count those with status TENTATIVE that are not expired by isHoldExpired; if the count >= MAX_OPEN_UNPAID_HOLDS throw Error('OPEN_HOLD_LIMIT').
    // PREEMPTED, CANCELLED, REJECTED and expired holds do not count.
    if (isTentativeBooking) {
      const authUid = auth.currentUser?.uid || booking.playerId || booking.userId;
      if (authUid) {
        const qPlayer = query(
          collection(db, this.collectionPath),
          where('playerId', '==', authUid)
        );
        const playerSnap = await getDocs(qPlayer);
        const playerBookings: Booking[] = [];
        playerSnap.forEach((docSnap) => {
          playerBookings.push({ id: docSnap.id, ...docSnap.data() } as Booking);
        });
        const openHolds = countOpenUnpaidHolds(playerBookings);
        if (openHolds >= MAX_OPEN_UNPAID_HOLDS) {
          throw new Error('OPEN_HOLD_LIMIT');
        }
      }
    }
    try {
      const currentUserId = auth.currentUser?.uid || booking.playerId || booking.userId || "";
      const slots = booking.slots && booking.slots.length > 0 ? booking.slots : [booking.time];
      const bookingRef = doc(db, this.collectionPath, booking.id);

      const incomingTier: Booking['bookingTier'] = booking.bookingTier || 'FULL';
      const bumpedBookingsMap = new Map<string, {
        bookingId: string;
        userId: string;
        slots: string[];
        pitchId: string;
        date: string;
        time: string;
      }>();
      const otherSlotsToRelease: Array<{
        lockId: string;
        lockRef: any;
        pitchId: string;
        date: string;
        time: string;
      }> = [];

      await runTransaction(db, async (transaction) => {
        // ========================================================
        // (a) READ PHASE (All transaction reads before any writes)
        // ========================================================

        // 1. Read slot locks for all slots selected by the paying booking
        for (const slot of slots) {
          const slotLockId = `${booking.pitchId}_${booking.date}_${slot}`.replace(/[\/\s—:]/g, '-');
          const slotLockRef = doc(db, 'slotLocks', slotLockId);
          const slotLockDoc = await transaction.get(slotLockRef);

          if (slotLockDoc.exists()) {
            const data = slotLockDoc.data();
            const expiresAt = typeof data.expiresAtMs === 'number'
              ? data.expiresAtMs
              : (data.expiresAt ? new Date(data.expiresAt).getTime() : 0);
            const isExpired = expiresAt > 0 && expiresAt < Date.now();
            const isTentativeLock = data.status === 'tentative';

            if (isTentativeLock && !isExpired && data.userId !== currentUserId) {
              if (incomingTier === 'DEPOSIT' || incomingTier === 'FULL') {
                // Incoming guaranteed booking with deposit or full payment preempts the tentative hold!
                if (data.bookingId && !bumpedBookingsMap.has(data.bookingId)) {
                  const allSlots = Array.isArray(data.slots) && data.slots.length > 0
                    ? data.slots
                    : [data.time || slot];
                  bumpedBookingsMap.set(data.bookingId, {
                    bookingId: data.bookingId,
                    userId: data.userId || '',
                    slots: allSlots,
                    pitchId: data.pitchId || booking.pitchId,
                    date: data.date || booking.date,
                    time: data.time || slot
                  });
                }
              } else {
                // Incoming booking is ALSO tentative - cannot overwrite an existing tentative booking with another tentative hold!
                throw new Error('SLOT_ALREADY_TENTATIVE');
              }
            } else if (data.status === 'active' && !isExpired && data.userId !== currentUserId) {
              throw new Error('SLOT_ALREADY_BOOKED');
            }
          }
        }

        // 2. Read slot locks for OTHER slots belonging to any bumped bookings (those not covered by the paying booking)
        const seenOtherLockIds = new Set<string>();
        for (const bumped of bumpedBookingsMap.values()) {
          for (const otherSlot of bumped.slots) {
            if (!slots.includes(otherSlot)) {
              const otherLockId = `${bumped.pitchId}_${bumped.date}_${otherSlot}`.replace(/[\/\s—:]/g, '-');
              if (!seenOtherLockIds.has(otherLockId)) {
                seenOtherLockIds.add(otherLockId);
                const otherLockRef = doc(db, 'slotLocks', otherLockId);
                const otherLockDoc = await transaction.get(otherLockRef);

                if (otherLockDoc.exists()) {
                  const otherData = otherLockDoc.data();
                  // Keep only those whose bookingId equals the bumped booking's id
                  if (otherData.bookingId === bumped.bookingId) {
                    otherSlotsToRelease.push({
                      lockId: otherLockId,
                      lockRef: otherLockRef,
                      pitchId: bumped.pitchId,
                      date: bumped.date,
                      time: otherSlot
                    });
                  }
                }
              }
            }
          }
        }

        // ========================================================
        // (b) WRITE PHASE (All transaction writes after reads)
        // ========================================================
        const nowIso = new Date().toISOString();

        // 1. Mark each bumped booking as PREEMPTED WITHOUT reading it (players cannot read other players' bookings)
        for (const bumped of bumpedBookingsMap.values()) {
          const bumpedBookingRef = doc(db, this.collectionPath, bumped.bookingId);
          transaction.update(bumpedBookingRef, {
            status: BookingStatus.PREEMPTED,
            preemptedAt: nowIso,
            preemptedByBookingId: booking.id,
            cancellationReason: 'Your tentative booking was reallocated to another squad who completed an instant deposit/full payment.',
            updatedAt: nowIso
          });
        }

        // 2. Release all other slots of bumped bookings (lock -> released, slotAvailability -> open)
        for (const item of otherSlotsToRelease) {
          transaction.update(item.lockRef, {
            status: 'released',
            releasedAt: nowIso,
            releaseReason: 'preempted'
          });

          const otherSlotAvailRef = doc(db, 'slotAvailability', item.lockId);
          transaction.set(otherSlotAvailRef, {
            id: item.lockId,
            pitchId: item.pitchId,
            date: item.date,
            time: item.time,
            status: 'open',
            updatedAt: nowIso
          }, { merge: true });
        }

        // 3. Notify the bumped player via a document in the `notifications` collection
        const pitchDisplayName = booking.turfName || booking.pitchName || 'the pitch';
        for (const bumped of bumpedBookingsMap.values()) {
          if (bumped.userId) {
            const notifRef = doc(collection(db, 'notifications'));
            const notifMessage = `Your unpaid reservation at ${pitchDisplayName} on ${bumped.date} ${bumped.time} was taken by a player who paid a deposit. Your other reserved hours at that pitch were released.`;
            transaction.set(notifRef, {
              id: notifRef.id,
              userId: bumped.userId,
              type: 'BOOKING_PREEMPTED',
              title: 'Your unpaid reservation was taken',
              message: notifMessage,
              body: notifMessage,
              ...(bumped.bookingId ? { bookingId: bumped.bookingId } : {}),
              ...(bumped.pitchId ? { pitchId: bumped.pitchId } : {}),
              read: false,
              isRead: false,
              createdAt: nowIso,
              updatedAt: nowIso
            });
          }
        }

        // 4. Write paying booking's own slot locks and slot availability mirrors (paying booking wins on shared slots)
        const isTentative = (incomingTier as any) === 'TENTATIVE';
        const hasPaymentProof =
          booking.status === BookingStatus.PAYMENT_SUBMITTED ||
          (booking.status as any) === 'PAYMENT_SUBMITTED' ||
          ((incomingTier === 'DEPOSIT' || incomingTier === 'FULL') &&
            Boolean(booking.transactionRef || booking.paymentProofUrl));

        const fifteenMinuteExpiryISO = new Date(Date.now() + PENDING_BOOKING_EXPIRATION_MS).toISOString();
        const primaryKickoffISO = getKickoffISO(booking.date, slots[0] || booking.time);

        const bookingHoldExpiresAt = hasPaymentProof
          ? primaryKickoffISO
          : isTentative
            ? primaryKickoffISO
            : fifteenMinuteExpiryISO;

        const slotLockStatus = isTentative ? 'tentative' : 'active';
        const slotAvailStatus = isTentative
          ? 'tentative'
          : (booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.DEPOSIT_PAID ? 'booked' : 'held');

        for (const slot of slots) {
          const slotLockId = `${booking.pitchId}_${booking.date}_${slot}`.replace(/[\/\s—:]/g, '-');
          const slotLockRef = doc(db, 'slotLocks', slotLockId);
          
          const slotKickoffISO = getKickoffISO(booking.date, slot);
          const slotExpiresAt = hasPaymentProof
            ? slotKickoffISO
            : isTentative
              ? slotKickoffISO
              : fifteenMinuteExpiryISO;
          const slotExpiresAtMs = new Date(slotExpiresAt).getTime();

          transaction.set(slotLockRef, {
            id: slotLockId,
            pitchId: booking.pitchId,
            date: booking.date,
            time: slot,
            slots: slots,
            bookingId: booking.id,
            userId: currentUserId,
            status: slotLockStatus,
            tier: incomingTier,
            createdAt: nowIso,
            expiresAt: slotExpiresAt,
            expiresAtMs: slotExpiresAtMs
          });

          // Write lightweight public slot availability mirror (no PII or payment details)
          const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
          transaction.set(slotAvailRef, {
            id: slotLockId,
            pitchId: booking.pitchId,
            date: booking.date,
            time: slot,
            status: slotAvailStatus,
            bookingTier: incomingTier,
            bookingId: booking.id,
            expiresAt: slotExpiresAt,
            updatedAt: nowIso
          });
        }

        // 5. Write paying booking document
        const safeBooking: Booking = {
          ...booking,
          playerId: currentUserId,
          bookingTier: incomingTier,
          status: booking.status || (isTentative ? BookingStatus.TENTATIVE : BookingStatus.PENDING_PAYMENT),
          holdExpiresAt: bookingHoldExpiresAt,
          updatedAt: nowIso
        };

        transaction.set(bookingRef, safeBooking);
      });

      // Notify window of any preemption so active UI/alerts update immediately
      if (bumpedBookingsMap.size > 0 && typeof window !== 'undefined') {
        const preemptedBookingIds = Array.from(bumpedBookingsMap.keys());
        window.dispatchEvent(new CustomEvent('pitchly:tentative_booking_preempted', {
          detail: { preemptedBookingIds, newBookingId: booking.id }
        }));
      }

      return { ...booking };
    } catch (error: any) {
      console.error("Failed to execute booking transaction", error);
      if (error.message === 'SLOT_ALREADY_BOOKED') {
        throw new Error('One or more of your selected time slots are no longer available. The schedule has been updated. Please select another time.');
      }
      if (error.message === 'SLOT_ALREADY_TENTATIVE') {
        throw new Error('This time slot is already tentatively held by another squad. To claim this slot, you must pay a deposit or pay in full.');
      }
      handleFirestoreError(error, OperationType.WRITE, this.collectionPath);
      throw error;
    }
  },

  /**
   * Upgrade a tentative reservation to a guaranteed booking (Deposit or Full Payment)
   */
  async upgradeTentativeBooking(
    bookingId: string,
    tier: 'DEPOSIT' | 'FULL',
    paymentDetails?: {
      paymentMethod?: PaymentMethod | string;
      paymentProofUrl?: string;
      transactionRef?: string;
      depositAmount?: number;
      balanceDue?: number;
    }
  ): Promise<Booking> {
    const bookingRef = doc(db, this.collectionPath, bookingId);
    let updatedBooking: Booking | null = null;

    await runTransaction(db, async (transaction) => {
      // 1. ALL READS FIRST: Read booking document
      const snap = await transaction.get(bookingRef);
      if (!snap.exists()) throw new Error('Booking not found');
      const b = snap.data() as Booking;

      if (b.status === BookingStatus.PREEMPTED) {
        throw new Error('This tentative reservation has already been claimed by another squad.');
      }
      if (b.status === BookingStatus.CANCELLED) {
        throw new Error('This booking has been cancelled.');
      }

      const slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];
      const pitchId = b.pitchId || b.turfId;

      // 2. ALL READS FIRST: Read all slotLocks before any writes
      const slotLockDataList: Array<{
        slot: string;
        slotLockId: string;
        slotLockRef: any;
        slotLockSnap: any;
        slotAvailRef: any;
        slotKickoffISO: string;
      }> = [];

      for (const slot of slots) {
        const slotLockId = `${pitchId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
        const slotLockRef = doc(db, 'slotLocks', slotLockId);
        const slotLockSnap = await transaction.get(slotLockRef);
        const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
        const slotKickoffISO = getKickoffISO(b.date, slot);

        slotLockDataList.push({
          slot,
          slotLockId,
          slotLockRef,
          slotLockSnap,
          slotAvailRef,
          slotKickoffISO,
        });
      }

      const earliestKickoffISO = slotLockDataList.length > 0
        ? [...slotLockDataList].map(d => d.slotKickoffISO).sort()[0]
        : getKickoffISO(b.date, slots[0] || b.time);

      const nextStatus = BookingStatus.PAYMENT_SUBMITTED;
      const nextPaymentStatus = tier === 'DEPOSIT' ? 'PARTIAL' : 'SUBMITTED';
      const nowIso = new Date().toISOString();

      let mappedMethod: PaymentMethod | undefined;
      if (paymentDetails?.paymentMethod) {
        const raw = String(paymentDetails.paymentMethod).trim().toUpperCase();
        if (raw === 'MTN' || raw.includes('MTN')) {
          mappedMethod = PaymentMethod.MTN;
        } else if (raw === 'AIRTEL' || raw.includes('AIRTEL')) {
          mappedMethod = PaymentMethod.AIRTEL;
        } else if (raw === 'CASH') {
          mappedMethod = PaymentMethod.CASH;
        } else if (raw === 'CARD') {
          mappedMethod = PaymentMethod.CARD;
        } else if (raw === 'MOBILE_MONEY') {
          mappedMethod = PaymentMethod.MOBILE_MONEY;
        }
      }

      const updates: Partial<Booking> = {
        bookingTier: tier,
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        paymentProofUrl: paymentDetails?.paymentProofUrl || b.paymentProofUrl,
        transactionRef: paymentDetails?.transactionRef ? paymentDetails.transactionRef.trim() : (b.transactionRef ? b.transactionRef.trim() : undefined),
        depositAmount: paymentDetails?.depositAmount ?? (b.depositAmount || 0),
        balanceDue: paymentDetails?.balanceDue ?? (b.balanceDue || 0),
        holdExpiresAt: earliestKickoffISO,
        paymentSubmittedAt: nowIso,
        updatedAt: nowIso
      };

      if (mappedMethod) {
        updates.paymentMethod = mappedMethod;
      }

      // 3. WRITES: Update booking document
      transaction.update(bookingRef, updates);
      updatedBooking = { ...b, ...updates };

      // 4. WRITES: Update slotLocks and slotAvailability for ALL slots
      for (const item of slotLockDataList) {
        const slotKickoffMs = new Date(item.slotKickoffISO).getTime();
        if (item.slotLockSnap.exists()) {
          transaction.update(item.slotLockRef, {
            status: 'active',
            tier: tier,
            expiresAt: item.slotKickoffISO,
            expiresAtMs: slotKickoffMs,
            updatedAt: nowIso
          });
        } else {
          transaction.set(item.slotLockRef, {
            id: item.slotLockId,
            pitchId: pitchId,
            date: b.date,
            time: item.slot,
            slots: slots,
            bookingId: b.id,
            userId: b.userId || b.playerId || '',
            status: 'active',
            tier: tier,
            createdAt: nowIso,
            expiresAt: item.slotKickoffISO,
            expiresAtMs: slotKickoffMs
          });
        }

        transaction.set(item.slotAvailRef, {
          id: item.slotLockId,
          pitchId: pitchId,
          date: b.date,
          time: item.slot,
          status: 'held',
          bookingTier: tier,
          bookingId: b.id,
          expiresAt: item.slotKickoffISO,
          updatedAt: nowIso
        }, { merge: true });
      }
    });

    const finalBooking = updatedBooking as Booking | null;
    if (!finalBooking) throw new Error('Failed to upgrade booking');

    // Fire-and-forget notification to the owner about submitted payment proof
    const targetOwnerId = (finalBooking as any).ownerId;
    if (targetOwnerId) {
      const notifRef = doc(collection(db, "notifications"));
      const title = "Payment proof submitted";
      const bodyMsg = `${(finalBooking as any).userName || "Player"} · ${finalBooking.date} ${finalBooking.time} · ${(finalBooking as any).pitchName || (finalBooking as any).turfName || "Pitch"}`;
      const nowIso = new Date().toISOString();
      const upgradePitchId = finalBooking.pitchId || (finalBooking as any).turfId;
      setDoc(notifRef, {
        id: notifRef.id,
        userId: targetOwnerId,
        type: "SYSTEM",
        title,
        body: bodyMsg,
        message: bodyMsg,
        ...(finalBooking.id ? { bookingId: finalBooking.id } : {}),
        ...(upgradePitchId ? { pitchId: upgradePitchId } : {}),
        link: "/owner",
        read: false,
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      }).catch((notifErr) => {
        console.warn("Failed to notify owner about upgraded booking payment proof:", notifErr);
      });
    }

    return finalBooking;
  },

  async getById(id: string): Promise<Booking | null> {
    console.log(`Fetching booking ${id} from ${this.collectionPath}`);
    try {
      const docRef = doc(db, this.collectionPath, id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as Booking;
      }
      return null;
    } catch (error) {
      console.warn("Failed to fetch from Firestore, returning null", error);
      return null;
    }
  },

  async listByUser(playerId: string): Promise<Booking[]> {
    console.log(`Fetching bookings for player ${playerId} from ${this.collectionPath}`);
    try {
      const q1 = query(
        collection(db, this.collectionPath),
        where("playerId", "==", playerId),
      );
      const q2 = query(
        collection(db, this.collectionPath),
        where("userId", "==", playerId),
      );
      const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
      const bookingsMap = new Map<string, Booking>();
      snap1.forEach((doc) => {
        const data = { id: doc.id, ...doc.data() } as Booking;
        bookingsMap.set(data.id, data);
      });
      snap2.forEach((doc) => {
        const data = { id: doc.id, ...doc.data() } as Booking;
        bookingsMap.set(data.id, data);
      });
      const bookings = Array.from(bookingsMap.values());
      // Sort in memory to avoid needing composite indexes if missing
      const sorted = bookings.sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());
      if (sorted.length > 0) {
        offlineCacheService.cacheUserBookings(playerId, sorted);
        return sorted;
      }
      const cached = offlineCacheService.getCachedUserBookings(playerId);
      return cached.length > 0 ? cached : [];
    } catch (error) {
      console.warn("Failed to fetch player bookings from Firestore, using offline cache", error);
      return offlineCacheService.getCachedUserBookings(playerId);
    }
  },

  async listByOwner(ownerId: string): Promise<Booking[]> {
    console.log(`Fetching bookings for owner ${ownerId} from ${this.collectionPath}`);
    try {
      const q = query(
        collection(db, this.collectionPath),
        where("ownerId", "==", ownerId),
      );
      const querySnapshot = await getDocs(q);
      const bookings: Booking[] = [];
      querySnapshot.forEach((doc) => {
        const raw = doc.data() as any;
        bookings.push({
          id: doc.id,
          ...raw,
          price: raw.price ?? raw.totalPrice ?? 0,
          totalPrice: raw.totalPrice ?? raw.price ?? 0,
          turfName: raw.turfName || raw.pitchName || "Sports Ground",
          pitchName: raw.pitchName || raw.turfName || "Sports Ground",
          userName: raw.userName || raw.playerName || "Player",
        } as Booking);
      });
      const sorted = bookings.sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());
      if (sorted.length > 0) {
        offlineCacheService.cacheOwnerBookings(ownerId, sorted);
        return sorted;
      }
      const cached = offlineCacheService.getCachedOwnerBookings(ownerId);
      return cached.length > 0 ? cached : [];
    } catch (error) {
      console.warn("Failed to fetch owner bookings from Firestore, using offline cache", error);
      return offlineCacheService.getCachedOwnerBookings(ownerId);
    }
  },

  subscribeByOwner(
    ownerId: string, 
    onUpdate: (bookings: Booking[]) => void, 
    onError?: (err: any) => void
  ): () => void {
    try {
      const q = query(
        collection(db, this.collectionPath),
        where("ownerId", "==", ownerId),
      );
      return onSnapshot(
        q,
        (snapshot) => {
          const bookings: Booking[] = [];
          snapshot.forEach((doc) => {
            const raw = doc.data() as any;
            bookings.push({
              id: doc.id,
              ...raw,
              price: raw.price ?? raw.totalPrice ?? 0,
              totalPrice: raw.totalPrice ?? raw.price ?? 0,
              turfName: raw.turfName || raw.pitchName || "Sports Ground",
              pitchName: raw.pitchName || raw.turfName || "Sports Ground",
              userName: raw.userName || raw.playerName || "Player",
            } as Booking);
          });
          const sorted = bookings.sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());
          offlineCacheService.cacheOwnerBookings(ownerId, sorted);
          onUpdate(sorted);
        },
        (error) => {
          console.warn("Error in owner booking subscription, falling back to cache:", error);
          const cached = offlineCacheService.getCachedOwnerBookings(ownerId);
          if (cached.length > 0) onUpdate(cached);
          if (onError) onError(error);
        }
      );
    } catch (err) {
      console.warn("Failed to establish snapshot listener for owner bookings, using cache:", err);
      const cached = offlineCacheService.getCachedOwnerBookings(ownerId);
      if (cached.length > 0) onUpdate(cached);
      if (onError) onError(err);
      return () => {};
    }
  },

  async cancelBooking(id: string, reason: string = 'Cancelled by player'): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.update(id, {
      status: BookingStatus.CANCELLED,
      cancelledAt: nowIso,
      cancellationReason: reason,
      updatedAt: nowIso
    });
  },

  async update(id: string, data: Partial<Booking>): Promise<void> {
    console.log(`Updating booking ${id} in ${this.collectionPath}`, data);
    try {
      const bookingRef = doc(db, this.collectionPath, id);
      
      if (data.status === BookingStatus.CANCELLED || data.status === BookingStatus.REJECTED) {
        let alertData: { pitchId: string; date: string; time: string; turfName: string } | null = null;
        await runTransaction(db, async (transaction) => {
          // 1. ALL READS FIRST
          const bookingDoc = await transaction.get(bookingRef);
          if (!bookingDoc.exists()) return;
          const b = bookingDoc.data() as Booking;

          // Guard: only trigger alerts if booking was not already cancelled or rejected
          if (b.status !== BookingStatus.CANCELLED && b.status !== BookingStatus.REJECTED) {
            alertData = {
              pitchId: b.pitchId || b.turfId || '',
              date: b.date,
              time: b.time || (b.slots && b.slots[0]) || '',
              turfName: b.turfName || b.pitchName || 'Pitch'
            };
          }

          const pitchId = b.pitchId || b.turfId || '';
          const slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];
          const lockItems: Array<{
            slot: string;
            slotLockId: string;
            slotLockRef: any;
            slotLockDoc: any;
            slotAvailRef: any;
          }> = [];

          for (const slot of slots) {
            const slotLockId = `${pitchId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
            const slotLockRef = doc(db, 'slotLocks', slotLockId);
            const slotLockDoc = await transaction.get(slotLockRef);
            const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
            lockItems.push({ slot, slotLockId, slotLockRef, slotLockDoc, slotAvailRef });
          }

          // 2. ALL WRITES AFTER READS
          const nowIso = new Date().toISOString();
          transaction.update(bookingRef, {
            ...data,
            updatedAt: nowIso
          });

          for (const item of lockItems) {
            const lockExists = item.slotLockDoc.exists();
            if (lockExists) {
              const lockData = item.slotLockDoc.data();
              const lockBookingId = lockData?.bookingId;
              if (lockBookingId && lockBookingId !== b.id && lockBookingId !== id) {
                // Skip BOTH the lock update AND the slotAvailability 'open' write for that slot
                continue;
              }
              transaction.update(item.slotLockRef, { 
                 status: 'released',
                 releasedAt: nowIso,
                 releaseReason: data.status === BookingStatus.CANCELLED ? 'player_cancelled' : 'owner_rejected_payment'
              });
            }

            // Update lightweight slot availability mirror to open
            transaction.set(item.slotAvailRef, {
              id: item.slotLockId,
              pitchId: pitchId,
              date: b.date,
              time: item.slot,
              status: 'open',
              updatedAt: nowIso
            }, { merge: true });
          }
        });

        // Trigger slot alerts once after cancel/reject transaction settles
        if (alertData && (alertData as any).pitchId && (alertData as any).date && (alertData as any).time) {
          try {
            await slotAlertService.triggerAlerts(
              (alertData as any).pitchId,
              (alertData as any).date,
              (alertData as any).time,
              (alertData as any).turfName
            );
          } catch (alertErr) {
            console.warn("Failed to trigger slot alerts after cancel/reject:", alertErr);
          }
        }
      } else if (data.status === BookingStatus.CONFIRMED || data.status === BookingStatus.DEPOSIT_PAID || data.status === BookingStatus.CHECKED_IN || data.status === BookingStatus.COMPLETED) {
        await runTransaction(db, async (transaction) => {
          const bookingDoc = await transaction.get(bookingRef);
          if (!bookingDoc.exists()) return;
          const b = bookingDoc.data() as Booking;

          transaction.update(bookingRef, {
            ...data,
            updatedAt: new Date().toISOString()
          });

          const slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];
          for (const slot of slots) {
            const slotLockId = `${b.pitchId || b.turfId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
            const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
            transaction.set(slotAvailRef, {
              id: slotLockId,
              pitchId: b.pitchId || b.turfId,
              bookingId: b.id,
              date: b.date,
              time: slot,
              status: 'booked',
              updatedAt: new Date().toISOString()
            }, { merge: true });
          }
        });
      } else {
        await updateDoc(bookingRef, {
          ...data,
          updatedAt: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error("Failed to update booking in Firestore", error);
      // Fallback direct updateDoc attempt if transaction failed
      try {
        await updateDoc(doc(db, this.collectionPath, id), {
          ...data,
          updatedAt: new Date().toISOString()
        });
      } catch (fallbackError) {
        console.error("Fallback updateDoc also failed:", fallbackError);
        throw fallbackError;
      }
    }
  },

  /**
   * Confirms an unpaid reservation (tentative hold) by the pitch owner.
   * Runs in ONE transaction with all reads first:
   * 1. Reads the booking document and all associated slotLock documents.
   * 2. Verifies booking status is TENTATIVE and hold is not expired.
   * 3. Sets booking status CONFIRMED, approvedAt, updatedAt, keeps paymentStatus UNPAID and balanceDue = total.
   * 4. For every slot, sets slotLocks status 'active' with expiresAt = that slot's getKickoffISO and slotAvailability status 'booked' (merge).
   * 5. Creates a notification for the player:
   *    title: "Reservation confirmed"
   *    message: "<pitch> on <date> <time> is confirmed. Pay UGX <balance> at the pitch."
   */
  async confirmUnpaidReservation(booking: Booking): Promise<void> {
    const ownerUid = auth.currentUser?.uid;
    if (!ownerUid) {
      throw new Error('You must be signed in as the Pitch Manager to confirm a reservation.');
    }
    const bookingId = booking.id;
    const bookingRef = doc(db, this.collectionPath, bookingId);
    const nowIso = new Date().toISOString();
    let balanceDueNumber = 0;
    let pitchName = '';
    let bookingDate = '';
    let bookingTime = '';
    let playerUserId = '';
    let resolvedPitchId = '';

    await runTransaction(db, async (transaction) => {
      // 1. ALL READS FIRST
      const bookingDoc = await transaction.get(bookingRef);
      if (!bookingDoc.exists()) {
        throw new Error('BOOKING_NOT_FOUND');
      }
      const b = bookingDoc.data() as Booking;

      if (b.status !== BookingStatus.TENTATIVE && (b.status as any) !== 'TENTATIVE') {
        throw new Error('NOT_A_TENTATIVE_RESERVATION');
      }

      if (this.isHoldExpired(b)) {
        throw new Error('RESERVATION_EXPIRED');
      }

      const pitchId = b.pitchId || b.turfId;
      resolvedPitchId = pitchId || '';
      const slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];

      // Read all slot lock documents
      const lockDocsWithRefs = [];
      for (const slot of slots) {
        const slotLockId = `${pitchId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
        const slotLockRef = doc(db, 'slotLocks', slotLockId);
        const slotLockDoc = await transaction.get(slotLockRef);
        const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
        lockDocsWithRefs.push({ slot, slotLockId, slotLockRef, slotLockDoc, slotAvailRef });
      }

      // Compute total and balance due
      const bAny = b as any;
      const totalAmount = Number(bAny.totalAmount || b.totalPrice || b.price || 0);
      balanceDueNumber = bAny.balanceDue ?? totalAmount;
      pitchName = bAny.turfName || bAny.pitchName || 'Pitch';
      bookingDate = b.date;
      bookingTime = bAny.time || '';
      playerUserId = b.userId || bAny.playerId || '';

      // 2. WRITES PHASE
      transaction.update(bookingRef, {
        status: BookingStatus.CONFIRMED,
        approvedAt: nowIso,
        updatedAt: nowIso,
        paymentStatus: 'UNPAID',
        balanceDue: balanceDueNumber
      });

      for (const item of lockDocsWithRefs) {
        const slotKickoffISO = getKickoffISO(b.date, item.slot);
        const slotKickoffMs = new Date(slotKickoffISO).getTime();
        if (item.slotLockDoc.exists()) {
          transaction.update(item.slotLockRef, {
            status: 'active',
            tier: 'CONFIRMED',
            expiresAt: slotKickoffISO,
            expiresAtMs: slotKickoffMs,
            updatedAt: nowIso
          });
        } else {
          transaction.set(item.slotLockRef, {
            id: item.slotLockId,
            pitchId: pitchId,
            date: b.date,
            time: item.slot,
            slots: slots,
            bookingId: b.id,
            userId: ownerUid,
            playerId: b.playerId || b.userId || '',
            status: 'active',
            tier: 'CONFIRMED',
            createdAt: nowIso,
            expiresAt: slotKickoffISO,
            expiresAtMs: slotKickoffMs
          });
        }

        transaction.set(item.slotAvailRef, {
          id: item.slotLockId,
          pitchId: pitchId,
          date: b.date,
          time: item.slot,
          status: 'booked',
          bookingTier: 'CONFIRMED',
          bookingId: b.id,
          expiresAt: slotKickoffISO,
          updatedAt: nowIso
        }, { merge: true });
      }
    });

    // 3. Create notification for player
    if (playerUserId) {
      try {
        const notifRef = doc(collection(db, 'notifications'));
        const notifMessage = `${pitchName} on ${bookingDate} ${bookingTime} is confirmed. Pay UGX ${balanceDueNumber.toLocaleString()} at the pitch.`;
        const notifPitchId = resolvedPitchId || booking.pitchId || booking.turfId;
        await setDoc(notifRef, {
          id: notifRef.id,
          userId: playerUserId,
          type: 'SYSTEM',
          title: 'Reservation confirmed',
          message: notifMessage,
          body: notifMessage,
          ...(bookingId ? { bookingId } : {}),
          ...(notifPitchId ? { pitchId: notifPitchId } : {}),
          read: false,
          isRead: false,
          createdAt: nowIso,
          updatedAt: nowIso
        });
      } catch (notifErr) {
        console.warn("Could not create reservation confirmation notification:", notifErr);
      }
    }
  },

  /**
   * Declines an unpaid reservation by the pitch owner.
   * Reuses the existing reject/cancel path in bookingService.update to update status to REJECTED,
   * release slot locks, and update slotAvailability to open.
   * Creates a notification for the player:
   * title: "Reservation declined"
   * message: "Your reservation at <pitch> on <date> was declined by the owner."
   */
  async declineUnpaidReservation(booking: Booking, reason?: string): Promise<void> {
    const trimmedReason = (reason || "").trim().slice(0, 240);
    const declineReason = trimmedReason || "Declined by Pitch Manager";
    await this.update(booking.id, {
      status: BookingStatus.REJECTED,
      rejectionReason: declineReason
    });

    const playerUserId = booking.userId || booking.playerId;
    if (playerUserId) {
      try {
        const notifRef = doc(collection(db, 'notifications'));
        const pitchName = booking.turfName || booking.pitchName || 'the pitch';
        const customNoteSuffix =
          trimmedReason && trimmedReason !== "Declined by Pitch Manager"
            ? ` Note: ${trimmedReason}`
            : "";
        const notifMessage = `Your reservation at ${pitchName} on ${booking.date} was declined by the Pitch Manager.${customNoteSuffix}`;
        const nowIso = new Date().toISOString();
        const declinePitchId = booking.pitchId || booking.turfId;
        await setDoc(notifRef, {
          id: notifRef.id,
          userId: playerUserId,
          type: 'SYSTEM',
          title: 'Reservation declined',
          message: notifMessage,
          body: notifMessage,
          ...(booking.id ? { bookingId: booking.id } : {}),
          ...(declinePitchId ? { pitchId: declinePitchId } : {}),
          link: booking.id ? `/booking-confirmation/${booking.id}` : '/bookings',
          read: false,
          isRead: false,
          createdAt: nowIso,
          updatedAt: nowIso
        });
      } catch (notifErr) {
        console.warn("Could not create decline notification:", notifErr);
      }
    }
  },

  async notifyPlayerOfOwnerDecision(
    booking: Partial<Booking>,
    decision: 'APPROVED' | 'DECLINED' | 'CANCELLED',
    customReason?: string
  ): Promise<void> {
    const playerUserId = booking.userId || booking.playerId;
    if (!playerUserId) return;

    const pitchName = booking.turfName || booking.pitchName || 'the pitch';
    const slotText = booking.time || (booking.slots && booking.slots[0]) || '';
    const datePart = booking.date ? ` on ${booking.date}` : '';
    const timePart = slotText ? ` ${slotText}` : '';
    const whenText = `${datePart}${timePart}`;
    const trimmedNote = (customReason || "").trim().slice(0, 240);
    const noteSuffix =
      trimmedNote && trimmedNote !== "Declined by Pitch Manager"
        ? ` Note: ${trimmedNote}`
        : "";

    let title: string;
    let body: string;

    if (decision === 'APPROVED') {
      title = 'Booking confirmed';
      body = `Your booking at ${pitchName}${whenText} is confirmed. Your Match Pass is ready.`;
    } else if (decision === 'DECLINED') {
      title = 'Booking declined';
      body = `Your request for ${pitchName}${whenText} was declined by the Pitch Manager.${noteSuffix}`;
    } else {
      title = 'Booking cancelled by Pitch Manager';
      body = `${pitchName}${whenText} was cancelled by the Pitch Manager.${noteSuffix}`;
    }

    const link = booking.id ? `/booking-confirmation/${booking.id}` : '/bookings';

    try {
      const notifRef = doc(collection(db, 'notifications'));
      const nowIso = new Date().toISOString();
      const pitchId = booking.pitchId || booking.turfId;
      await setDoc(notifRef, {
        id: notifRef.id,
        userId: playerUserId,
        type: 'SYSTEM',
        title,
        body,
        message: body,
        ...(booking.id ? { bookingId: booking.id } : {}),
        ...(pitchId ? { pitchId } : {}),
        link,
        read: false,
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    } catch (notifErr) {
      console.warn('Could not create owner decision notification:', notifErr);
    }
  },

  async delete(id: string): Promise<void> {
    console.log(`Deleting booking ${id} from ${this.collectionPath}`);
    try {
      await deleteDoc(doc(db, this.collectionPath, id));
    } catch (error) {
      console.warn("Failed to delete booking from Firestore", error);
    }
  },

  async releaseHold(bookingId: string): Promise<void> {
    console.log(`Releasing hold for booking ${bookingId}`);
    try {
      const bookingRef = doc(db, this.collectionPath, bookingId);
      await runTransaction(db, async (transaction) => {
        // 1. ALL READS FIRST
        const bookingDoc = await transaction.get(bookingRef);
        if (!bookingDoc.exists()) return;
        const b = bookingDoc.data() as Booking;

        const pitchId = b.pitchId || b.turfId || '';
        const slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];
        const lockItems: Array<{
          slot: string;
          slotLockId: string;
          slotLockRef: any;
          slotLockDoc: any;
          slotAvailRef: any;
        }> = [];

        for (const slot of slots) {
          const slotLockId = `${pitchId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
          const slotLockRef = doc(db, 'slotLocks', slotLockId);
          const slotLockDoc = await transaction.get(slotLockRef);
          const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
          lockItems.push({ slot, slotLockId, slotLockRef, slotLockDoc, slotAvailRef });
        }

        // 2. ALL WRITES AFTER READS
        const nowIso = new Date().toISOString();
        transaction.update(bookingRef, {
          status: BookingStatus.CANCELLED,
          updatedAt: nowIso
        });

        for (const item of lockItems) {
          const lockExists = item.slotLockDoc.exists();
          if (lockExists) {
            const lockData = item.slotLockDoc.data();
            const lockBookingId = lockData?.bookingId;
            if (lockBookingId && lockBookingId !== b.id && lockBookingId !== bookingId) {
              // Skip BOTH the lock update AND the slotAvailability 'open' write for that slot
              continue;
            }
            transaction.update(item.slotLockRef, {
              status: 'released',
              releasedAt: nowIso,
              releaseReason: 'hold_released'
            });
          }

          // Update lightweight slot availability mirror to open
          transaction.set(item.slotAvailRef, {
            id: item.slotLockId,
            pitchId: pitchId,
            date: b.date,
            time: item.slot,
            status: 'open',
            updatedAt: nowIso
          }, { merge: true });
        }
      });
    } catch (error) {
      console.warn("Failed to release temporary hold:", error);
    }
  },

  subscribeSlotAvailabilityByPitchAndDate(
    pitchId: string, 
    date: string, 
    onUpdate: (slots: SlotAvailability[]) => void, 
    onError?: (err: any) => void
  ) {
    const q = query(
      collection(db, 'slotAvailability'),
      where("pitchId", "==", pitchId),
      where("date", "==", date)
    );
    return onSnapshot(q, (snapshot) => {
      const slots: SlotAvailability[] = [];
      snapshot.forEach((doc) => {
        slots.push(doc.data() as SlotAvailability);
      });
      onUpdate(slots);
    }, (error) => {
      console.warn("Notice subscribing to slot availability:", error);
      if (onError) onError(error);
    });
  },

  subscribeByPitchAndDate(pitchId: string, date: string, onUpdate: (bookings: Booking[]) => void, onError?: (err: any) => void) {
    const q = query(
      collection(db, this.collectionPath),
      where("pitchId", "==", pitchId),
      where("date", "==", date)
    );
    return onSnapshot(q, (snapshot) => {
      const bookings: Booking[] = [];
      snapshot.forEach((doc) => {
        bookings.push(doc.data() as Booking);
      });
      onUpdate(bookings);
    }, (error) => {
      console.warn("Notice subscribing to pitch bookings:", error);
      if (onError) onError(error);
    });
  },

  subscribeByPlayer(playerId: string, onUpdate: (bookings: Booking[]) => void, onError?: (err: any) => void) {
    const q = query(
      collection(db, this.collectionPath),
      where("playerId", "==", playerId)
    );
    return onSnapshot(q, (snapshot) => {
      const bookings: Booking[] = [];
      snapshot.forEach((doc) => {
        bookings.push(doc.data() as Booking);
      });
      const sorted = bookings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(sorted);
    }, (error) => {
      console.warn("Notice subscribing to player bookings:", error);
      if (onError) onError(error);
    });
  },

  /**
   * Helper to check if a tentative hold has expired.
   */
  isHoldExpired(booking: Partial<Booking> | null | undefined): boolean {
    return isHoldExpired(booking);
  },

  /**
   * Helper to check if a booking is pending and has exceeded the 15-minute payment window.
   */
  isPendingBookingExpired(booking: Partial<Booking>): boolean {
    if (!booking) return false;
    // Finished, cancelled, reallocated, or terminal bookings are not eligible for auto-release
    if (
      booking.status === BookingStatus.CONFIRMED ||
      booking.status === BookingStatus.COMPLETED ||
      booking.status === BookingStatus.CHECKED_IN ||
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.REJECTED ||
      booking.status === BookingStatus.PREEMPTED ||
      booking.status === BookingStatus.PAYMENT_SUBMITTED ||
      (booking.status as any) === 'PAYMENT_SUBMITTED' ||
      booking.status === BookingStatus.DEPOSIT_PAID ||
      (booking.status as any) === 'DEPOSIT_PAID'
    ) {
      return false;
    }

    // If payment was verified/paid or deposit was already secured, or payment proof submitted, not pending expiration
    if (
      booking.paymentStatus === 'PAID' || 
      booking.paymentStatus === 'APPROVED' || 
      booking.paymentStatus === 'SUBMITTED' ||
      (booking.paymentStatus as any) === 'PARTIAL' ||
      Boolean(booking.transactionRef || booking.paymentProofUrl) ||
      (booking.bookingTier === 'DEPOSIT' && booking.depositAmount && booking.depositAmount > 0 && booking.paymentStatus === 'PARTIAL')
    ) {
      return false;
    }

    const now = Date.now();

    // Special handling for Tentative reservations:
    // They are NOT subject to the 15-minute payment countdown window!
    // They remain active for up to 48 hours (or kick-off time) unless preempted by a paying customer.
    if (booking.status === BookingStatus.TENTATIVE) {
      if (booking.holdExpiresAt) {
        return new Date(booking.holdExpiresAt).getTime() <= now;
      }
      if (booking.createdAt) {
        return (new Date(booking.createdAt).getTime() + 48 * 60 * 60 * 1000) <= now;
      }
      return false;
    }

    // Check if status represents pending payment or unconfirmed hold
    const isPending =
      booking.status === BookingStatus.PENDING_PAYMENT ||
      booking.status === BookingStatus.PENDING ||
      (booking.status as any) === 'temporarily_held' ||
      booking.paymentStatus === 'UNPAID';

    if (!isPending) return false;

    if (booking.holdExpiresAt) {
      return new Date(booking.holdExpiresAt).getTime() <= now;
    }
    if (booking.createdAt) {
      return (new Date(booking.createdAt).getTime() + PENDING_BOOKING_EXPIRATION_MS) <= now;
    }
    return false;
  },

  /**
   * Calculates remaining time in the 15-minute payment window in milliseconds.
   */
  getRemainingPaymentTimeMs(booking: Partial<Booking>): number {
    if (!booking) return 0;
    if (
      booking.status === BookingStatus.CONFIRMED ||
      booking.status === BookingStatus.COMPLETED ||
      booking.status === BookingStatus.CHECKED_IN ||
      booking.status === BookingStatus.PREEMPTED ||
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.REJECTED ||
      booking.status === BookingStatus.DEPOSIT_PAID ||
      booking.status === BookingStatus.PAYMENT_SUBMITTED ||
      (booking.status as any) === 'PAYMENT_SUBMITTED' ||
      booking.paymentStatus === 'PAID' ||
      booking.paymentStatus === 'APPROVED' ||
      booking.paymentStatus === 'SUBMITTED' ||
      (booking.paymentStatus as any) === 'PARTIAL' ||
      Boolean(booking.transactionRef || booking.paymentProofUrl) ||
      booking.status === BookingStatus.TENTATIVE
    ) {
      return 0;
    }

    const expiryTime = booking.holdExpiresAt
      ? new Date(booking.holdExpiresAt).getTime()
      : booking.createdAt
        ? new Date(booking.createdAt).getTime() + PENDING_BOOKING_EXPIRATION_MS
        : Date.now() + PENDING_BOOKING_EXPIRATION_MS;

    return Math.max(0, expiryTime - Date.now());
  },

  /**
   * Releases an individual pending booking:
   * 1. Marks booking status as CANCELLED with expiration explanation.
   * 2. Marks slot locks as expired with reason 'payment_window_expired_15min'.
   * 3. Sets public slotAvailability mirror back to 'open' so other players can book it immediately.
   * 4. Triggers slotAlertService notifications for waiting subscribers.
   * 5. Dispatches local browser event 'pitchly:pending_booking_released'.
   */
  async releasePendingBooking(
    bookingId: string,
    reason: string = 'Payment window expired (15-minute window exceeded without completed payment)'
  ): Promise<boolean> {
    console.log(`Auto-releasing pending booking: ${bookingId}. Reason: ${reason}`);
    try {
      const bookingRef = doc(db, this.collectionPath, bookingId);
      let pitchId = '';
      let turfName = 'Pitch';
      let date = '';
      let time = '';
      let slots: string[] = [];
      let didRelease = false;
      const nowIso = new Date().toISOString();

      await runTransaction(db, async (transaction) => {
        // 1. ALL READS FIRST
        const bookingDoc = await transaction.get(bookingRef);
        if (!bookingDoc.exists()) return;
        const b = bookingDoc.data() as Booking;

        // Skip if already cancelled, rejected, or preempted
        if (
          b.status === BookingStatus.CANCELLED ||
          b.status === BookingStatus.REJECTED ||
          b.status === BookingStatus.PREEMPTED
        ) {
          return;
        }

        // Skip if already confirmed, checked in, paid, or submitted payment proof / deposit paid
        const isPaidOrSubmitted =
          b.status === BookingStatus.CONFIRMED ||
          b.status === BookingStatus.COMPLETED ||
          b.status === BookingStatus.CHECKED_IN ||
          b.status === BookingStatus.PAYMENT_SUBMITTED ||
          (b.status as any) === 'PAYMENT_SUBMITTED' ||
          b.status === BookingStatus.DEPOSIT_PAID ||
          (b.status as any) === 'DEPOSIT_PAID' ||
          b.paymentStatus === 'PAID' ||
          b.paymentStatus === 'APPROVED' ||
          b.paymentStatus === 'SUBMITTED' ||
          (b.paymentStatus as any) === 'PARTIAL' ||
          Boolean(b.transactionRef || b.paymentProofUrl);
        if (isPaidOrSubmitted) {
          console.log(`Skipping auto-release for booking ${bookingId}: status is ${b.status}, paymentStatus is ${b.paymentStatus}, or proof attached.`);
          return;
        }

        // Only PENDING_PAYMENT without proof may be auto-cancelled
        didRelease = true;
        pitchId = b.pitchId || b.turfId || '';
        turfName = b.turfName || b.pitchName || 'Pitch';
        date = b.date;
        time = b.time;
        slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];

        const lockItems: Array<{
          slot: string;
          slotLockId: string;
          slotLockRef: any;
          slotLockDoc: any;
          slotAvailRef: any;
        }> = [];

        for (const slot of slots) {
          const slotLockId = `${pitchId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
          const slotLockRef = doc(db, 'slotLocks', slotLockId);
          const slotLockDoc = await transaction.get(slotLockRef);
          const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
          lockItems.push({ slot, slotLockId, slotLockRef, slotLockDoc, slotAvailRef });
        }

        // 2. ALL WRITES AFTER READS
        // Mark booking CANCELLED with auto-release audit reason
        transaction.update(bookingRef, {
          status: BookingStatus.CANCELLED,
          cancellationReason: reason,
          cancelledAt: nowIso,
          updatedAt: nowIso
        });

        // Release all associated slot locks
        for (const item of lockItems) {
          const lockExists = item.slotLockDoc.exists();
          if (lockExists) {
            const lockData = item.slotLockDoc.data();
            const lockBookingId = lockData?.bookingId;
            if (lockBookingId && lockBookingId !== b.id && lockBookingId !== bookingId) {
              // Skip BOTH the lock update AND the slotAvailability 'open' write for that slot
              continue;
            }
            transaction.update(item.slotLockRef, {
              status: 'expired',
              releasedAt: nowIso,
              releaseReason: 'payment_window_expired_15min'
            });
          }

          // Mark lightweight public slot mirror as open immediately
          transaction.set(item.slotAvailRef, {
            id: item.slotLockId,
            pitchId: pitchId,
            date: b.date,
            time: item.slot,
            status: 'open',
            updatedAt: nowIso
          }, { merge: true });
        }
      });

      if (!didRelease) {
        return false;
      }

      // 4. Trigger alert subscribers if any player registered an alert for this slot
      if (pitchId && date && time) {
        try {
          await slotAlertService.triggerAlerts(pitchId, date, time, turfName);
        } catch (alertErr) {
          console.warn("Failed to trigger slot alerts on booking auto-release:", alertErr);
        }
      }

      // 5. Dispatch event so UI screens can immediately react
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pitchly:pending_booking_released', {
            detail: { bookingId, pitchId, date, slots, reason }
          })
        );
      }

      return true;
    } catch (error) {
      console.error(`Failed to release pending booking ${bookingId}:`, error);
      return false;
    }
  },

  getBookingKickoffMs,
  getPaymentCutoffMs,
  isPaymentCutoffPassed,

  /**
   * Cancels unconfirmed PAYMENT_SUBMITTED booking at kickoff minus 1 hour (or kickoff if submitted <1h).
   * Executes atomic cancellation of booking + release of slotLocks + opening of slotAvailability in ONE transaction.
   */
  async autoCancelUnconfirmedPayment(bookingId: string): Promise<boolean> {
    if (!bookingId) return false;
    let didCancel = false;
    let pitchId = '';
    let turfName = 'Pitch';
    let date = '';
    let time = '';
    let slots: string[] = [];

    try {
      const bookingRef = doc(db, this.collectionPath, bookingId);
      const nowIso = new Date().toISOString();

      await runTransaction(db, async (transaction) => {
        // 1. ALL READS FIRST
        const bookingDoc = await transaction.get(bookingRef);
        if (!bookingDoc.exists()) return;
        const b = bookingDoc.data() as Booking;

        // Verify status is PAYMENT_SUBMITTED and cutoff has passed
        const isSubmitted =
          b.status === BookingStatus.PAYMENT_SUBMITTED ||
          (b.status as any) === 'PAYMENT_SUBMITTED';
        if (!isSubmitted) return;

        if (!isPaymentCutoffPassed(b)) return;

        didCancel = true;
        pitchId = b.pitchId || b.turfId || '';
        turfName = b.turfName || b.pitchName || 'Pitch';
        date = b.date;
        time = b.time;
        slots = b.slots && b.slots.length > 0 ? b.slots : [b.time];

        const lockItems: Array<{
          slot: string;
          slotLockId: string;
          slotLockRef: any;
          slotLockDoc: any;
          slotAvailRef: any;
        }> = [];

        for (const slot of slots) {
          const slotLockId = `${pitchId}_${b.date}_${slot}`.replace(/[\/\s—:]/g, '-');
          const slotLockRef = doc(db, 'slotLocks', slotLockId);
          const slotLockDoc = await transaction.get(slotLockRef);
          const slotAvailRef = doc(db, 'slotAvailability', slotLockId);
          lockItems.push({ slot, slotLockId, slotLockRef, slotLockDoc, slotAvailRef });
        }

        // 2. ALL WRITES AFTER READS
        transaction.update(bookingRef, {
          status: BookingStatus.CANCELLED,
          cancelledAt: nowIso,
          cancellationReason: 'Payment not confirmed before the cutoff (1 hour before kickoff)',
          updatedAt: nowIso
        });

        for (const item of lockItems) {
          if (item.slotLockDoc.exists()) {
            const lockData = item.slotLockDoc.data();
            const lockBookingId = lockData?.bookingId;
            if (lockBookingId && lockBookingId !== b.id && lockBookingId !== bookingId) {
              continue;
            }
            transaction.update(item.slotLockRef, {
              status: 'released',
              releasedAt: nowIso,
              releaseReason: 'payment_unconfirmed_cutoff'
            });
          }

          transaction.set(item.slotAvailRef, {
            id: item.slotLockId,
            pitchId: pitchId,
            date: b.date,
            time: item.slot,
            status: 'open',
            updatedAt: nowIso
          }, { merge: true });
        }

        // Notifications: If kickoff has ALREADY passed (Date.now() >= kickoff), cancel with NO notifications.
        const kickoffMs = getBookingKickoffMs(b);
        if (Date.now() < kickoffMs) {
          const playerUid = b.playerId || b.userId;
          if (playerUid) {
            const playerNotifRef = doc(collection(db, 'notifications'));
            const playerMsg = `Your booking at ${turfName} on ${b.date} ${b.time} was cancelled because the Pitch Manager did not confirm the payment in time.`;
            transaction.set(playerNotifRef, {
              id: playerNotifRef.id,
              userId: playerUid,
              type: 'SYSTEM',
              title: 'Booking cancelled',
              message: playerMsg,
              body: playerMsg,
              ...(bookingId ? { bookingId } : {}),
              ...(pitchId ? { pitchId } : {}),
              read: false,
              isRead: false,
              createdAt: nowIso,
              updatedAt: nowIso
            });
          }

          if (b.ownerId) {
            const ownerNotifRef = doc(collection(db, 'notifications'));
            const ownerMsg = `Unconfirmed booking by ${b.userName || 'Player'} on ${b.date} ${b.time} was cancelled automatically.`;
            transaction.set(ownerNotifRef, {
              id: ownerNotifRef.id,
              userId: b.ownerId,
              type: 'SYSTEM',
              title: 'Unconfirmed booking cancelled',
              message: ownerMsg,
              body: ownerMsg,
              ...(bookingId ? { bookingId } : {}),
              ...(pitchId ? { pitchId } : {}),
              read: false,
              isRead: false,
              createdAt: nowIso,
              updatedAt: nowIso
            });
          }
        }
      });

      if (!didCancel) return false;

      // After transaction: best-effort slot alerts in try/catch
      if (pitchId && date && time) {
        try {
          await slotAlertService.triggerAlerts(pitchId, date, time, turfName);
        } catch (alertErr) {
          console.warn("Failed to trigger slot alerts after autoCancelUnconfirmedPayment:", alertErr);
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pitchly:pending_booking_released', {
            detail: {
              bookingId,
              pitchId,
              date,
              slots,
              reason: 'Payment not confirmed before the cutoff (1 hour before kickoff)'
            }
          })
        );
      }

      return true;
    } catch (error) {
      console.warn(`Failed to auto-cancel unconfirmed booking ${bookingId}:`, error);
      return false;
    }
  },

  /**
   * Sweeps eligible bookings for the current user and auto-cancels any past the cutoff.
   * Processes at most 5 per call sequentially, guarding against duplicates via inFlightCutoffSweepIds.
   */
  async runCutoffSweep(bookings: Array<Booking | any>, currentUid: string): Promise<void> {
    if (!currentUid || !Array.isArray(bookings) || bookings.length === 0) return;

    const eligible = bookings.filter((b) => {
      if (!b || !b.id) return false;
      const isPlayer = b.playerId === currentUid || (b as any).userId === currentUid;
      const isOwner = b.ownerId === currentUid;
      if (!isPlayer && !isOwner) return false;
      if (inFlightCutoffSweepIds.has(b.id)) return false;
      return isPaymentCutoffPassed(b);
    });

    const batch = eligible.slice(0, 5);

    for (const b of batch) {
      inFlightCutoffSweepIds.add(b.id);
      try {
        await this.autoCancelUnconfirmedPayment(b.id);
      } catch (err) {
        console.warn(`runCutoffSweep failed for booking ${b.id}:`, err);
      } finally {
        inFlightCutoffSweepIds.delete(b.id);
      }
    }
  },

  /**
   * Main function to automatically release pending bookings if the user does not complete payment
   * within the 15-minute window.
   */
  async autoReleasePendingBookings(options?: {
    pitchId?: string;
    date?: string;
    userId?: string;
    bookingId?: string;
    forceNow?: boolean;
    skipBookingRelease?: boolean;
  }): Promise<{ releasedCount: number; releasedBookingIds: string[] }> {
    console.log("Checking and auto-releasing expired pending bookings (15m window)...", options);
    const releasedBookingIds: string[] = [];

    try {
      const currentUid = auth.currentUser?.uid;
      if (!currentUid) {
        return { releasedCount: 0, releasedBookingIds: [] };
      }

      // Direct single booking release check (caller's own or owner's booking)
      if (options?.bookingId) {
        const b = await this.getById(options.bookingId);
        const isParticipant = Boolean(
          b && (b.playerId === currentUid || b.userId === currentUid || b.ownerId === currentUid)
        );
        if (b && isParticipant && (options.forceNow || this.isPendingBookingExpired(b))) {
          const ok = await this.releasePendingBooking(
            options.bookingId,
            'Payment window expired (15-minute window exceeded without completed payment)'
          );
          if (ok) releasedBookingIds.push(options.bookingId);
        }
        return { releasedCount: releasedBookingIds.length, releasedBookingIds };
      }

      const queries = [
        query(
          collection(db, this.collectionPath),
          where('playerId', '==', currentUid)
        ),
        query(
          collection(db, this.collectionPath),
          where('userId', '==', currentUid)
        ),
      ];

      const docMap = new Map<string, Booking>();
      for (const q of queries) {
        try {
          const snap = await getDocs(q);
          snap.forEach((d) => {
            docMap.set(d.id, { id: d.id, ...d.data() } as Booking);
          });
        } catch (err) {
          console.warn("Notice querying bookings in autoReleasePendingBookings:", err);
        }
      }

      // Check cached bookings for any pending items needing release
      const cached = offlineCacheService.getCachedUserBookings(currentUid);
      for (const b of cached) {
        if (!docMap.has(b.id) && (b.playerId === currentUid || b.userId === currentUid)) {
          docMap.set(b.id, b);
        }
      }

      // Evaluate and release each expired pending booking belonging to the signed-in user
      for (const booking of docMap.values()) {
        const bPitchId = booking.pitchId || booking.turfId;
        if (options?.pitchId && bPitchId !== options.pitchId) continue;
        if (options?.date && booking.date !== options.date) continue;

        if (options?.forceNow || this.isPendingBookingExpired(booking)) {
          console.log(`Booking ${booking.id} pending payment exceeded 15 minutes. Releasing now.`);
          const released = await this.releasePendingBooking(
            booking.id,
            'Payment window expired (15-minute window exceeded without completed payment)'
          );
          if (released) {
            releasedBookingIds.push(booking.id);
          }
        }
      }

      // Clean up any remaining expired slotLocks for this pitch or date
      await this.releaseExpiredSlotLocks(options?.pitchId, options?.date, options?.skipBookingRelease);

      return { releasedCount: releasedBookingIds.length, releasedBookingIds };
    } catch (err) {
      console.error("Error running autoReleasePendingBookings:", err);
      return { releasedCount: releasedBookingIds.length, releasedBookingIds };
    }
  },

  // Helper for clearing expired slots safely in frontend.
  async releaseExpiredSlotLocks(pitchId?: string, date?: string, skipBookingRelease: boolean = false): Promise<void> {
    console.log("Checking for expired slot locks...");
    try {
      const currentUid = auth.currentUser?.uid;
      if (!currentUid) return;

      const constraints: any[] = [];
      if (pitchId) constraints.push(where('pitchId', '==', pitchId));
      if (date) constraints.push(where('date', '==', date));

      const q = constraints.length > 0
        ? query(collection(db, 'slotLocks'), ...constraints)
        : query(collection(db, 'slotLocks'));
      const snapshot = await getDocs(q);

      if (snapshot.empty) return;

      let count = 0;
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const associatedBookingIds = new Set<string>();

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const isTentativeLock = data.status === 'tentative';
        const isActiveLock = data.status === 'active';
        if (!isTentativeLock && !isActiveLock) continue;

        const hasNumericExpiry = typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs);
        // Active locks without numeric expiresAtMs cannot be released by third parties
        if (isActiveLock && data.userId !== currentUid && !hasNumericExpiry) continue;

        const isExpired = hasNumericExpiry
          ? data.expiresAtMs <= nowMs
          : Boolean(data.expiresAt && new Date(data.expiresAt).getTime() <= nowMs);
        if (!isExpired) continue;

        const slotKey = `${data.pitchId}_${data.date}_${data.time}`.replace(/[\/\s—:]/g, '-');
        const slotAvailRef = doc(db, 'slotAvailability', slotKey);

        try {
          // Never release or reopen a slot whose availability is already confirmed ('booked') or owner-blocked ('blocked')
          const availSnap = await getDoc(slotAvailRef);
          if (availSnap.exists()) {
            const availStatus = String(availSnap.data()?.status || '').toLowerCase();
            if (availStatus === 'booked' || availStatus === 'blocked') {
              continue;
            }
          }

          if (isTentativeLock) {
            // Release expired tentative hold + reopen availability atomically per lock
            const lockBatch = writeBatch(db);
            lockBatch.update(docSnap.ref, {
              status: 'released',
              releasedAt: now,
              releaseReason: 'hold_expired'
            });
            lockBatch.set(slotAvailRef, {
              id: slotKey,
              pitchId: data.pitchId,
              date: data.date,
              time: data.time,
              status: 'open',
              updatedAt: now
            }, { merge: true });
            await lockBatch.commit();
            count++;
          } else if (isActiveLock) {
            const lockBatch = writeBatch(db);
            lockBatch.update(docSnap.ref, {
              status: 'expired',
              releasedAt: now,
              releaseReason: 'payment_window_expired_15min'
            });
            lockBatch.set(slotAvailRef, {
              id: slotKey,
              pitchId: data.pitchId,
              date: data.date,
              time: data.time,
              status: 'open',
              updatedAt: now
            }, { merge: true });
            await lockBatch.commit();
            count++;

            if (!skipBookingRelease && data.bookingId && data.userId === currentUid) {
              associatedBookingIds.add(data.bookingId);
            }
          }
        } catch (lockErr) {
          // Per-lock isolation: a permission denial on one protected lock must not stop releasing other expired locks
          console.warn(`Skipped expired slot lock ${docSnap.id}:`, lockErr);
        }
      }

      if (count > 0) {
        console.log(`Released ${count} expired slot locks`);
      }

      // Release only the current user's own pending bookings when allowed
      for (const bookingId of associatedBookingIds) {
        await this.releasePendingBooking(
          bookingId,
          'Payment window expired (15-minute window exceeded without completed payment)'
        );
      }
    } catch (error) {
      console.warn("Failed to release expired slot locks:", error);
    }
  },

  /**
   * Starts a background polling interval that continuously monitors and automatically
   * releases pending bookings that have crossed the 15-minute expiration threshold.
   * Returns a cleanup function to cancel the interval on unmount.
   */
  startAutoReleaseInterval(intervalMs: number = 30000): () => void {
    const timer = setInterval(() => {
      this.autoReleasePendingBookings().catch((err) => {
        console.warn("Periodic auto-release error:", err);
      });
    }, intervalMs);

    return () => clearInterval(timer);
  },

  // Owner live slot toggle: Lock/Block for maintenance or walk-in, or unlock/open
  async toggleSlotBlock(
    pitchId: string,
    date: string,
    time: string,
    isBlocked: boolean,
    reason: string = 'maintenance',
    blockDetails?: {
      blockReason?: 'WALK_IN' | 'MAINTENANCE';
      blockNote?: string;
      blockPhone?: string;
    }
  ): Promise<void> {
    const currentUserId = auth.currentUser?.uid;
    if (!currentUserId) {
      throw new Error('You must be signed in as a Pitch Manager to block or unblock slots.');
    }

    const slotKey = `${pitchId}_${date}_${time}`.replace(/[\/\s—:]/g, '-');
    const slotAvailRef = doc(db, 'slotAvailability', slotKey);
    const slotLockRef = doc(db, 'slotLocks', slotKey);
    const slotNoteRef = doc(db, 'slotNotes', slotKey);
    const now = new Date().toISOString();

    try {
      if (isBlocked) {
        const resolvedBlockReason: 'WALK_IN' | 'MAINTENANCE' =
          blockDetails?.blockReason || (reason === 'walk_in' ? 'WALK_IN' : 'MAINTENANCE');

        const slotPayload: Record<string, any> = {
          id: slotKey,
          pitchId,
          date,
          time,
          status: 'blocked',
          reason,
          blockReason: resolvedBlockReason,
          updatedAt: now
        };

        // Mark as blocked in public availability (NO PII: no blockNote or blockPhone)
        await setDoc(slotAvailRef, slotPayload, { merge: true });

        // Also record in slotLocks so conflict checking prevents bookings
        const blockExpiresAtMs = Date.now() + 86400000 * 365;
        await setDoc(slotLockRef, {
          id: slotKey,
          pitchId,
          date,
          time,
          userId: currentUserId,
          status: 'active',
          reason: `owner_block_${reason}`,
          createdAt: now,
          expiresAt: new Date(blockExpiresAtMs).toISOString(), // Block indefinitely until unlocked
          expiresAtMs: blockExpiresAtMs
        }, { merge: true });

        // Store walk-in / maintenance note & phone in owner-private /slotNotes/{slotKey}
        if (blockDetails) {
          await setDoc(slotNoteRef, {
            id: slotKey,
            pitchId,
            ownerId: currentUserId,
            date,
            time,
            blockReason: resolvedBlockReason,
            blockNote: (blockDetails.blockNote ?? '').trim().slice(0, 120),
            blockPhone: (blockDetails.blockPhone ?? '').trim().slice(0, 120),
            updatedAt: now
          });
        }
      } else {
        // Unlock / Open slot (no PII fields on public slotAvailability)
        await setDoc(slotAvailRef, {
          id: slotKey,
          pitchId,
          date,
          time,
          status: 'open',
          reason: '',
          blockReason: '',
          updatedAt: now
        }, { merge: true });

        await setDoc(slotLockRef, {
          id: slotKey,
          pitchId,
          date,
          time,
          userId: currentUserId,
          status: 'released',
          releaseReason: 'owner_unlocked',
          releasedAt: now
        }, { merge: true });

        try {
          await deleteDoc(slotNoteRef);
        } catch {
          // Ignore if no private slotNote document existed for this slot
        }
      }
    } catch (error) {
      console.error("Failed to toggle slot block status in Firestore:", error);
      throw error;
    }
  },

  // Subscribe to real-time slot availability for a pitch and date
  subscribeSlotAvailability(
    pitchId: string, 
    date: string, 
    onUpdate: (slots: SlotAvailability[]) => void, 
    onError?: (err: any) => void
  ): () => void {
    const q = query(
      collection(db, 'slotAvailability'),
      where('pitchId', '==', pitchId),
      where('date', '==', date)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: SlotAvailability[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as SlotAvailability);
        });
        onUpdate(list);
      },
      (error) => {
        console.warn('Slot availability listener error:', error);
        if (onError) onError(error);
      }
    );
  }
};

