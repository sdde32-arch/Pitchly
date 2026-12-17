import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { RefundRequest, RefundRequestStatus } from "../types/firebase";

const COLLECTION_NAME = "refundRequests";

export interface CreateRefundRequestInput {
  bookingId: string;
  pitchId: string;
  pitchName: string;
  playerId: string;
  playerName: string;
  ownerId: string;
  amount: number;
  reason: string;
  momoPhone: string;
  network: "MTN" | "AIRTEL";
}

function generateRefundId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ref_${Date.now()}_${rand}`;
}

export const refundService = {
  async createRequest(input: CreateRefundRequestInput): Promise<RefundRequest> {
    const id = generateRefundId();
    const now = new Date().toISOString();

    const trimmedReason = input.reason.trim().slice(0, 1000);
    const trimmedPhone = input.momoPhone.trim().slice(0, 30);

    if (trimmedReason.length < 5) {
      throw new Error("Please explain the reason for your refund request.");
    }
    if (trimmedPhone.length < 7) {
      throw new Error("Please enter a valid Mobile Money phone number.");
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error("Refund amount must be greater than UGX 0.");
    }

    const payload: RefundRequest = {
      id,
      bookingId: input.bookingId.slice(0, 128),
      pitchId: input.pitchId.slice(0, 128),
      pitchName: (input.pitchName || "Pitch").trim().slice(0, 140),
      playerId: input.playerId.slice(0, 128),
      playerName: (input.playerName || "Player").trim().slice(0, 100),
      ownerId: input.ownerId.slice(0, 128),
      amount: Math.round(input.amount),
      reason: trimmedReason,
      momoPhone: trimmedPhone,
      network: input.network,
      status: "PENDING",
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, COLLECTION_NAME, id), payload);
      return payload;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${COLLECTION_NAME}/${id}`);
    }
  },

  subscribeByPlayer(
    playerId: string,
    onData: (requests: RefundRequest[]) => void,
    onError?: (err: unknown) => void
  ): Unsubscribe {
    const q = query(
      collection(db, COLLECTION_NAME),
      where("playerId", "==", playerId)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as RefundRequest), id: d.id }))
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        onData(list);
      },
      (error) => {
        console.error("Player refund requests listener error:", error);
        if (onError) onError(error);
      }
    );
  },

  subscribeByOwner(
    ownerId: string,
    onData: (requests: RefundRequest[]) => void,
    onError?: (err: unknown) => void
  ): Unsubscribe {
    const q = query(
      collection(db, COLLECTION_NAME),
      where("ownerId", "==", ownerId)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as RefundRequest), id: d.id }))
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        onData(list);
      },
      (error) => {
        console.error("Owner refund requests listener error:", error);
        if (onError) onError(error);
      }
    );
  },

  async listAll(): Promise<RefundRequest[]> {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        ...(d.data() as RefundRequest),
        id: d.id,
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }
  },

  async updateStatus(
    refundId: string,
    updates: {
      status: RefundRequestStatus;
      ownerNotes?: string;
      refundTxRef?: string;
      reviewedBy?: string;
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    const patch: Record<string, string> = {
      status: updates.status,
      updatedAt: now,
    };
    if (typeof updates.ownerNotes === "string" && updates.ownerNotes.trim()) {
      patch.ownerNotes = updates.ownerNotes.trim().slice(0, 1000);
    }
    if (typeof updates.refundTxRef === "string" && updates.refundTxRef.trim()) {
      patch.refundTxRef = updates.refundTxRef.trim().slice(0, 64);
    }
    if (updates.reviewedBy) {
      patch.reviewedBy = updates.reviewedBy.slice(0, 128);
    }

    try {
      await updateDoc(doc(db, COLLECTION_NAME, refundId), patch);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${COLLECTION_NAME}/${refundId}`
      );
    }
  },
};
