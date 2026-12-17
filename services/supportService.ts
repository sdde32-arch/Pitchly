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
import {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
} from "../types/firebase";

const COLLECTION_NAME = "supportTickets";

export interface CreateSupportTicketInput {
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  bookingId?: string;
}

function generateTicketId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `tkt_${Date.now()}_${rand}`;
}

export const supportService = {
  async createTicket(input: CreateSupportTicketInput): Promise<SupportTicket> {
    const id = generateTicketId();
    const now = new Date().toISOString();

    const trimmedSubject = input.subject.trim().slice(0, 140);
    const trimmedMessage = input.message.trim().slice(0, 2000);
    const trimmedBookingId = input.bookingId?.trim().slice(0, 128);

    if (trimmedSubject.length < 3) {
      throw new Error("Please enter a subject (at least 3 characters).");
    }
    if (trimmedMessage.length < 5) {
      throw new Error("Please describe your issue (at least 5 characters).");
    }

    const payload: SupportTicket = {
      id,
      userId: input.userId.slice(0, 128),
      userName: (input.userName || "Pitchly User").trim().slice(0, 100),
      userEmail: (input.userEmail || "").trim().slice(0, 160),
      userRole: (input.userRole || "PLAYER").trim().slice(0, 32),
      category: input.category,
      subject: trimmedSubject,
      message: trimmedMessage,
      ...(trimmedBookingId ? { bookingId: trimmedBookingId } : {}),
      status: "OPEN",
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

  subscribeUserTickets(
    userId: string,
    onData: (tickets: SupportTicket[]) => void,
    onError?: (err: unknown) => void
  ): Unsubscribe {
    const q = query(
      collection(db, COLLECTION_NAME),
      where("userId", "==", userId)
    );

    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as SupportTicket),
            id: d.id,
          }))
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        onData(list);
      },
      (error) => {
        console.error("Support ticket subscription error:", error);
        if (onError) onError(error);
      }
    );
  },

  async listAllTickets(): Promise<SupportTicket[]> {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        ...(d.data() as SupportTicket),
        id: d.id,
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }
  },

  async updateTicket(
    ticketId: string,
    updates: {
      status: SupportTicketStatus;
      adminReply?: string;
      resolvedBy?: string;
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    const patch: Record<string, string> = {
      status: updates.status,
      updatedAt: now,
    };
    if (typeof updates.adminReply === "string") {
      patch.adminReply = updates.adminReply.trim().slice(0, 2000);
    }
    if (updates.resolvedBy) {
      patch.resolvedBy = updates.resolvedBy.slice(0, 128);
    }

    try {
      await updateDoc(doc(db, COLLECTION_NAME, ticketId), patch);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${COLLECTION_NAME}/${ticketId}`
      );
    }
  },
};
