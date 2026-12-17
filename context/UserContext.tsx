import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { USER_STATS, BADGES } from "../constants";
import { auth, db } from "../lib/firebase";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  User,
} from "firebase/auth";
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { userService } from "../services/userService";
import { ADMIN_UID } from "../utils/admin";
import { getAuthErrorMessage } from "../utils/authErrors";
import { TERMS_VERSION } from "../constants/legal";

const GOOGLE_REDIRECT_ROLE_KEY = "pitchly_google_redirect_role";
const GOOGLE_REDIRECT_TERMS_KEY = "pitchly_google_redirect_terms";
const SLOW_CONNECTION_TIMEOUT_MS = 10000;

function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /WhatsApp|Instagram|FBAN|FBAV|FB_IAB|FBIOS|BytedanceWebview|TikTok|musical_ly/i.test(ua);
}

function createFriendlyError(message: string, cause?: unknown): Error & { userMessage: string } {
  const err = new Error(message) as Error & { userMessage: string; cause?: unknown };
  err.userMessage = message;
  if (cause !== undefined) {
    err.cause = cause;
  }
  return err;
}

function isAdminRoleValue(role: unknown, uid?: string): boolean {
  if (uid && uid === ADMIN_UID) return true;
  return (
    role === "admin" ||
    role === "ADMIN" ||
    role === "super_admin" ||
    role === "SUPER_ADMIN"
  );
}

export interface Badge {
  id: string;
  name: string;
  icon: string;
  desc: string;
  earned: boolean;
}

interface UserStats {
  level: number;
  currentXP: number;
  nextLevelXP: number;
  rank: number;
  totalGames: number;
}

export interface UserProfileData {
  id?: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  bio: string;
  role:
    | "PLAYER"
    | "OWNER"
    | "ADMIN"
    | "player"
    | "owner"
    | "admin"
    | "staff"
    | "super_admin";
  roles?: ("PLAYER" | "OWNER")[];
  hasCompletedOnboarding?: boolean;
  onboardingCompletedAt?: string;
  onboarding?: {
    checklistDismissedAt?: string;
    ownerChecklistDismissedAt?: string;
    viewedPitch?: boolean;
    walkthroughCompletedAt?: string;
    ownerWalkthroughCompletedAt?: string;
    tipsSeen?: Record<string, boolean>;
  };
  chatReadAt?: Record<string, string>;
  chatReadBaselineAt?: string;
  avatarId?: string;
  createdAt?: string;
  isVerified?: boolean;
  termsAcceptedAt?: unknown;
  termsVersion?: string;
  notificationPrefs?: {
    slots?: boolean;
    reminders?: boolean;
    invites?: boolean;
    push?: boolean;
    sms?: boolean;
    upcomingMatches?: boolean;
  };
  privacyPrefs?: {
    visibility?: "public" | "teams" | "private";
  };
}

export type UserRole =
  | "PLAYER"
  | "OWNER"
  | "ADMIN"
  | "player"
  | "owner"
  | "admin"
  | "staff"
  | "super_admin";

export interface CreateUserProfileInput {
  user: User;
  role: "PLAYER" | "OWNER";
  fullName?: string;
  phone?: string;
  termsAccepted?: boolean;
  termsVersion?: string;
}

export interface GoogleSignInResult {
  user: User | null;
  outcome: "signed_in" | "created" | "upgraded_to_owner" | "needs_role_choice" | "redirected" | "cancelled";
}

interface UserContextType {
  user: User | null;
  session: any;
  loading: boolean;
  emailVerified: boolean;
  isPasswordUser: boolean;
  profileSlow: boolean;
  profileError: string | null;
  needsRoleChoice: boolean;
  authNotice: string | null;
  authError: string | null;
  role: UserRole;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isOwner: boolean;
  isPlayer: boolean;
  isStaff: boolean;
  stats: UserStats;
  badges: Badge[];
  userProfile: UserProfileData | null;
  addXP: (amount: number) => void;
  updateProfile: (data: Partial<UserProfileData>) => Promise<void>;
  beginSignup: (pendingRole?: "PLAYER" | "OWNER") => void;
  endSignup: () => void;
  createUserProfile: (input: CreateUserProfileInput) => Promise<UserProfileData>;
  refreshEmailVerified: () => Promise<boolean>;
  retryProfileLoad: () => void;
  showAuthNotice: (message: string) => void;
  clearAuthNotice: () => void;
  clearAuthError: () => void;
  signOut: () => Promise<void>;
  signInWithGoogle: (
    preferredRole?: "PLAYER" | "OWNER",
    options?: { termsAccepted?: boolean; termsVersion?: string }
  ) => Promise<GoogleSignInResult>;
  switchRole: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

function buildProfileFromData(firebaseUser: User, data: Record<string, any>): UserProfileData {
  const fallbackIndex = (firebaseUser.uid.charCodeAt(0) % 20) + 1;
  const fallbackAvatarId = `avatar_${String(fallbackIndex).padStart(2, "0")}`;
  const resolvedRole = (data.role || "PLAYER") as UserRole;
  const isOwnerDoc = resolvedRole === "OWNER" || resolvedRole === "owner";

  return {
    id: firebaseUser.uid,
    name:
      data.name ||
      firebaseUser.displayName ||
      firebaseUser.email?.split("@")[0] ||
      "Pitchly User",
    email: data.email || firebaseUser.email || "",
    phone: data.phone || "",
    avatar: data.avatar || firebaseUser.photoURL || "",
    bio: data.bio || (isOwnerDoc ? "Pitch Manager" : "Ready to play."),
    role: resolvedRole,
    roles: Array.isArray(data.roles)
      ? data.roles
      : isOwnerDoc
      ? ["PLAYER", "OWNER"]
      : ["PLAYER"],
    hasCompletedOnboarding:
      typeof data.hasCompletedOnboarding === "boolean" ? data.hasCompletedOnboarding : undefined,
    onboardingCompletedAt: data.onboardingCompletedAt,
    onboarding: data.onboarding,
    chatReadAt: data.chatReadAt,
    chatReadBaselineAt: data.chatReadBaselineAt,
    avatarId: data.avatarId || fallbackAvatarId,
    createdAt: data.createdAt,
    isVerified: data.isVerified === true,
    termsAcceptedAt: data.termsAcceptedAt,
    termsVersion: data.termsVersion,
    notificationPrefs: data.notificationPrefs,
    privacyPrefs: data.privacyPrefs,
  };
}

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authEventReceived, setAuthEventReceived] = useState(false);
  const [redirectResolved, setRedirectResolved] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSlow, setProfileSlow] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [needsRoleChoice, setNeedsRoleChoice] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileRetryKey, setProfileRetryKey] = useState(0);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [stats, setStats] = useState<UserStats>(USER_STATS);
  const [badges, setBadges] = useState(BADGES);

  // In-memory signup/redirect guards so onSnapshot never races with active registration
  const signupInFlightRef = useRef(false);
  const pendingRoleRef = useRef<"PLAYER" | "OWNER" | null>(null);
  const redirectCheckInFlightRef = useRef(true);
  const snapshotStatusRef = useRef<"pending" | "exists" | "missing">("pending");
  const profileUnsubRef = useRef<(() => void) | null>(null);

  const beginSignup = useCallback((pendingRole?: "PLAYER" | "OWNER") => {
    signupInFlightRef.current = true;
    pendingRoleRef.current = pendingRole ?? null;
    setNeedsRoleChoice(false);
    setAuthError(null);
  }, []);

  const endSignup = useCallback(() => {
    signupInFlightRef.current = false;
    pendingRoleRef.current = null;
  }, []);

  const showAuthNotice = useCallback((message: string) => setAuthNotice(message), []);
  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  const refreshEmailVerified = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) {
      setEmailVerified(false);
      return false;
    }
    await current.reload();
    const verified = Boolean(auth.currentUser?.emailVerified);
    setEmailVerified(verified);
    return verified;
  }, []);

  const retryProfileLoad = useCallback(() => {
    setProfileSlow(false);
    setProfileError(null);
    setProfileRetryKey((k) => k + 1);
  }, []);

  // Single shared profile creator used by both Email signup and Google signup/role-choice
  const createUserProfile = useCallback(
    async ({
      user: firebaseUser,
      role,
      fullName,
      phone,
      termsAccepted,
      termsVersion,
    }: CreateUserProfileInput): Promise<UserProfileData> => {
      const assignedRole: "PLAYER" | "OWNER" = role === "OWNER" ? "OWNER" : "PLAYER";
      const isOwnerRole = assignedRole === "OWNER";
      const resolvedName =
        (fullName && fullName.trim()) ||
        firebaseUser.displayName ||
        firebaseUser.email?.split("@")[0] ||
        "Pitchly User";
      const resolvedPhone = (phone && phone.trim()) || firebaseUser.phoneNumber || "";
      const avatarIndex = (firebaseUser.uid.charCodeAt(0) % 20) + 1;
      const avatarId = `avatar_${String(avatarIndex).padStart(2, "0")}`;
      const hasTermsConsent = Boolean(termsAccepted);
      const resolvedTermsVersion = termsVersion || TERMS_VERSION;

      const newProfile: UserProfileData = {
        id: firebaseUser.uid,
        name: resolvedName,
        email: firebaseUser.email || "",
        phone: resolvedPhone,
        avatar: firebaseUser.photoURL || "",
        avatarId,
        bio: isOwnerRole ? "Pitch Manager" : "Ready to play.",
        role: assignedRole,
        roles: isOwnerRole ? ["PLAYER", "OWNER"] : ["PLAYER"],
        hasCompletedOnboarding: false,
        createdAt: new Date().toISOString(),
        ...(hasTermsConsent ? { termsVersion: resolvedTermsVersion } : {}),
      };

      const firestorePayload = hasTermsConsent
        ? {
            ...newProfile,
            termsAcceptedAt: serverTimestamp(),
            termsVersion: resolvedTermsVersion,
          }
        : newProfile;

      const docRef = doc(db, "users", firebaseUser.uid);
      let lastError: unknown = null;

      // Attempt write and retry once on transient network/Firestore errors
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await setDoc(docRef, firestorePayload, { merge: true });
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 400));
          }
        }
      }

      if (lastError) {
        console.error("Failed to create user profile in Firestore after retry:", lastError);
        throw createFriendlyError(
          "We could not save your profile right now. Please check your connection and try again.",
          lastError
        );
      }

      snapshotStatusRef.current = "exists";
      setUserProfile(newProfile);
      setNeedsRoleChoice(false);
      setProfileLoading(false);
      setProfileError(null);
      setProfileSlow(false);

      try {
        localStorage.setItem("pitchly_last_user", JSON.stringify(newProfile));
      } catch {}

      userService
        .syncPublicProfile(firebaseUser.uid, {
          name: newProfile.name,
          avatar: newProfile.avatar,
          avatarId: newProfile.avatarId,
        })
        .catch(console.warn);

      return newProfile;
    },
    []
  );

  // Shared post-Google-auth profile resolution (used by both popup and redirect flows)
  const finalizeGoogleUser = useCallback(
    async (
      firebaseUser: User,
      preferredRole?: "PLAYER" | "OWNER",
      options?: { termsAccepted?: boolean; termsVersion?: string }
    ): Promise<GoogleSignInResult> => {
      const docRef = doc(db, "users", firebaseUser.uid);
      let snap;
      try {
        snap = await getDoc(docRef);
      } catch (err) {
        console.error("Error reading user profile after Google sign-in:", err);
        throw createFriendlyError(
          "Signed in with Google, but we couldn't load your profile. Please check your connection and try again.",
          err
        );
      }

      if (!snap.exists()) {
        if (!preferredRole || !options?.termsAccepted) {
          snapshotStatusRef.current = "missing";
          setNeedsRoleChoice(true);
          setProfileLoading(false);
          setProfileError(null);
          setProfileSlow(false);
          return { user: firebaseUser, outcome: "needs_role_choice" };
        }

        await createUserProfile({
          user: firebaseUser,
          role: preferredRole,
          termsAccepted: true,
          termsVersion: options.termsVersion || TERMS_VERSION,
        });
        return { user: firebaseUser, outcome: "created" };
      }

      const data = snap.data() || {};
      const existingProfile = buildProfileFromData(firebaseUser, data);
      const existingIsAdmin = isAdminRoleValue(data.role, firebaseUser.uid);
      const existingHasOwner =
        data.role === "OWNER" ||
        data.role === "owner" ||
        (Array.isArray(data.roles) && data.roles.includes("OWNER"));

      if (preferredRole === "OWNER" && !existingIsAdmin && (!existingHasOwner || existingProfile.role !== "OWNER")) {
        try {
          await setDoc(
            docRef,
            { roles: ["PLAYER", "OWNER"], role: "OWNER" },
            { merge: true }
          );
        } catch (err) {
          console.error("Failed to upgrade Google player account to owner:", err);
          throw createFriendlyError(
            "We signed you in, but couldn't upgrade your account to Pitch Manager. Please try again or upgrade in Settings.",
            err
          );
        }

        const upgradedProfile: UserProfileData = {
          ...existingProfile,
          role: "OWNER",
          roles: ["PLAYER", "OWNER"],
        };
        snapshotStatusRef.current = "exists";
        setUserProfile(upgradedProfile);
        setNeedsRoleChoice(false);
        setProfileLoading(false);
        setAuthNotice("Your account has been upgraded to Pitch Manager.");
        try {
          localStorage.setItem("pitchly_last_user", JSON.stringify(upgradedProfile));
        } catch {}
        return { user: firebaseUser, outcome: "upgraded_to_owner" };
      }

      snapshotStatusRef.current = "exists";
      setUserProfile(existingProfile);
      setNeedsRoleChoice(false);
      setProfileLoading(false);
      try {
        localStorage.setItem("pitchly_last_user", JSON.stringify(existingProfile));
      } catch {}
      return { user: firebaseUser, outcome: "signed_in" };
    },
    [createUserProfile]
  );

  // 1. Auth state listener + Google redirect result handler on app load
  useEffect(() => {
    let active = true;
    redirectCheckInFlightRef.current = true;

    const handleRedirectOnLoad = async () => {
      let savedRole: string | null = null;
      let savedTermsVersion: string | null = null;
      try {
        savedRole = sessionStorage.getItem(GOOGLE_REDIRECT_ROLE_KEY);
        savedTermsVersion = sessionStorage.getItem(GOOGLE_REDIRECT_TERMS_KEY);
      } catch {}

      try {
        const result = await getRedirectResult(auth);
        if (!active) return;

        if (result?.user) {
          try {
            sessionStorage.removeItem(GOOGLE_REDIRECT_ROLE_KEY);
            sessionStorage.removeItem(GOOGLE_REDIRECT_TERMS_KEY);
          } catch {}
          const preferredRole: "PLAYER" | "OWNER" | undefined =
            savedRole === "OWNER" || savedRole === "PLAYER" ? savedRole : undefined;

          try {
            await finalizeGoogleUser(result.user, preferredRole, {
              termsAccepted: Boolean(savedTermsVersion),
              termsVersion: savedTermsVersion || undefined,
            });
          } catch (err: any) {
            if (!active) return;
            const msg =
              err?.userMessage ||
              "We couldn't finish setting up your Google account. Please try again.";
            setAuthError(msg);
          }
        } else if (savedRole || savedTermsVersion) {
          try {
            sessionStorage.removeItem(GOOGLE_REDIRECT_ROLE_KEY);
            sessionStorage.removeItem(GOOGLE_REDIRECT_TERMS_KEY);
          } catch {}
        }
      } catch (err: any) {
        if (!active) return;
        try {
          sessionStorage.removeItem(GOOGLE_REDIRECT_ROLE_KEY);
          sessionStorage.removeItem(GOOGLE_REDIRECT_TERMS_KEY);
        } catch {}
        const friendly = getAuthErrorMessage(err);
        if (friendly) {
          setAuthError(friendly);
        }
      } finally {
        redirectCheckInFlightRef.current = false;
        if (active) {
          setRedirectResolved(true);
        }
      }
    };

    handleRedirectOnLoad();

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setAuthEventReceived(true);

      if (firebaseUser) {
        try {
          localStorage.removeItem("pitchly_is_guest");
        } catch {}
      } else {
        if (profileUnsubRef.current) {
          profileUnsubRef.current();
          profileUnsubRef.current = null;
        }
        snapshotStatusRef.current = "pending";
        setUserProfile(null);
        setNeedsRoleChoice(false);
        setProfileLoading(false);
        setProfileError(null);
        setProfileSlow(false);
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }
    };
  }, [finalizeGoogleUser]);

  // 2. Real-time Firestore profile subscription via onSnapshot
  useEffect(() => {
    if (!user) {
      return;
    }

    snapshotStatusRef.current = "pending";
    setProfileLoading(true);
    setProfileError(null);
    setProfileSlow(false);

    const docRef = doc(db, "users", user.uid);
    const unsubscribeProfile = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          snapshotStatusRef.current = "exists";
          const profile = buildProfileFromData(user, snap.data() || {});
          setUserProfile(profile);
          setNeedsRoleChoice(false);
          setProfileLoading(false);
          setProfileError(null);
          setProfileSlow(false);

          try {
            localStorage.setItem("pitchly_last_user", JSON.stringify(profile));
          } catch {}

          if (profile.name && profile.privacyPrefs?.visibility !== "private") {
            userService
              .syncPublicProfile(user.uid, {
                name: profile.name,
                avatar: profile.avatar,
                avatarId: profile.avatarId,
              })
              .catch(console.warn);
          }
        } else {
          snapshotStatusRef.current = "missing";
          // Do not create a conflicting doc or prompt while signup or redirect check is in flight
          if (signupInFlightRef.current || redirectCheckInFlightRef.current) {
            return;
          }
          setUserProfile(null);
          setNeedsRoleChoice(true);
          setProfileLoading(false);
          setProfileError(null);
          setProfileSlow(false);
        }
      },
      (err) => {
        console.error("Firestore profile listener error:", err);
        setProfileError("Connection is slow or offline. We couldn't load your profile.");
        // Keep loading true so role guards show retry UI instead of redirecting as logged-out/non-owner
        setProfileLoading(true);
      }
    );

    profileUnsubRef.current = unsubscribeProfile;

    return () => {
      unsubscribeProfile();
      if (profileUnsubRef.current === unsubscribeProfile) {
        profileUnsubRef.current = null;
      }
    };
  }, [user, profileRetryKey]);

  // 3. Once redirect check finishes, if snapshot already reported doc missing and no signup is in flight, prompt role choice
  useEffect(() => {
    if (
      redirectResolved &&
      user &&
      !userProfile &&
      snapshotStatusRef.current === "missing" &&
      !signupInFlightRef.current
    ) {
      setNeedsRoleChoice(true);
      setProfileLoading(false);
    }
  }, [redirectResolved, user, userProfile]);

  const loading =
    !authEventReceived ||
    !redirectResolved ||
    profileLoading ||
    (Boolean(user) && !userProfile && !needsRoleChoice);

  // 4. 10-second slow-connection failsafe: surfaces retry UI without forcing loading=false
  useEffect(() => {
    if (!loading) {
      setProfileSlow(false);
      return;
    }

    const slowTimer = setTimeout(() => {
      setProfileSlow(true);
    }, SLOW_CONNECTION_TIMEOUT_MS);

    return () => clearTimeout(slowTimer);
  }, [loading, profileRetryKey]);

  const updateProfile = async (data: Partial<UserProfileData>) => {
    // 1. Sanitize input to prevent privilege escalation or tampering
    const sanitizedData: Record<string, any> = { ...data };
    delete sanitizedData.isAdmin;
    delete sanitizedData.isSuperAdmin;
    delete sanitizedData.permissions;
    delete sanitizedData.isVerified;

    // 2. Persist to Firestore first and await confirmation before mutating React state
    if (user) {
      const docRef = doc(db, "users", user.uid);
      await setDoc(docRef, sanitizedData, { merge: true });

      const nextVisibility =
        sanitizedData.privacyPrefs?.visibility ?? userProfile?.privacyPrefs?.visibility ?? "public";
      if (nextVisibility === "private") {
        userService.removePublicProfile(user.uid).catch(console.warn);
      } else if (
        sanitizedData.name ||
        sanitizedData.avatar ||
        sanitizedData.avatarId ||
        sanitizedData.privacyPrefs
      ) {
        userService
          .syncPublicProfile(user.uid, {
            name: sanitizedData.name || userProfile?.name,
            avatar: sanitizedData.avatar || userProfile?.avatar,
            avatarId: sanitizedData.avatarId || userProfile?.avatarId,
          })
          .catch(console.warn);
      }
    }

    // 3. Update local state and cache only after persistent write succeeds
    setUserProfile((prev) => {
      if (!prev) return null;
      const updated = {
        ...prev,
        ...sanitizedData,
        ...(sanitizedData.chatReadAt
          ? { chatReadAt: { ...prev.chatReadAt, ...sanitizedData.chatReadAt } }
          : {}),
      };
      try {
        localStorage.setItem("pitchly_last_user", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const switchRole = async () => {
    if (isAdmin) {
      console.warn("switchRole is disabled for admin accounts");
      return;
    }
    if (!userProfile || !user) return;

    // Normalize current roles to ensure valid array with PLAYER present
    const currentRoles = (userProfile.roles || [userProfile.role || "PLAYER"]).filter(
      (r) => r === "PLAYER" || r === "OWNER"
    ) as ("PLAYER" | "OWNER")[];

    const targetRole: "PLAYER" | "OWNER" = userProfile.role === "PLAYER" ? "OWNER" : "PLAYER";
    // Security rules require: roles.hasAll(['PLAYER']) and roles.hasOnly(['PLAYER', 'OWNER'])
    // and new role must be in resulting roles list
    const updatedRoles = Array.from(new Set([...currentRoles, "PLAYER", targetRole])) as ("PLAYER" | "OWNER")[];

    await updateProfile({
      role: targetRole,
      roles: updatedRoles,
    });
  };

  const addXP = (amount: number) => {
    setStats((prev) => {
      let newXP = prev.currentXP + amount;
      let newLevel = prev.level;
      let newNextLevelXP = prev.nextLevelXP;
      while (newXP >= newNextLevelXP) {
        newXP -= newNextLevelXP;
        newLevel += 1;
        newNextLevelXP = Math.floor(newNextLevelXP * 1.2);
      }
      return {
        ...prev,
        currentXP: newXP,
        level: newLevel,
        nextLevelXP: newNextLevelXP,
        totalGames: prev.totalGames + 1,
      };
    });
  };

  const startGoogleRedirect = async (
    provider: GoogleAuthProvider,
    preferredRole?: "PLAYER" | "OWNER",
    options?: { termsAccepted?: boolean; termsVersion?: string }
  ): Promise<GoogleSignInResult> => {
    try {
      sessionStorage.setItem(GOOGLE_REDIRECT_ROLE_KEY, preferredRole ?? "PROMPT");
      if (options?.termsAccepted) {
        sessionStorage.setItem(GOOGLE_REDIRECT_TERMS_KEY, options.termsVersion || TERMS_VERSION);
      } else {
        sessionStorage.removeItem(GOOGLE_REDIRECT_TERMS_KEY);
      }
    } catch {}
    await signInWithRedirect(auth, provider);
    return { user: null, outcome: "redirected" };
  };

  const signInWithGoogle = async (
    preferredRole?: "PLAYER" | "OWNER",
    options?: { termsAccepted?: boolean; termsVersion?: string }
  ): Promise<GoogleSignInResult> => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    setAuthError(null);
    setAuthNotice(null);

    if (isInAppBrowser()) {
      return startGoogleRedirect(provider, preferredRole, options);
    }

    beginSignup(preferredRole);
    try {
      let result;
      try {
        result = await signInWithPopup(auth, provider);
      } catch (popupErr: any) {
        const code =
          popupErr && typeof popupErr === "object" && typeof popupErr.code === "string"
            ? popupErr.code
            : "";
        if (code === "auth/popup-blocked") {
          return await startGoogleRedirect(provider, preferredRole, options);
        }
        if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
          return { user: null, outcome: "cancelled" };
        }
        throw popupErr;
      }

      return await finalizeGoogleUser(result.user, preferredRole, options);
    } finally {
      endSignup();
    }
  };

  const signOut = async () => {
    if (profileUnsubRef.current) {
      profileUnsubRef.current();
      profileUnsubRef.current = null;
    }
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.warn("Firebase signout error:", e);
    }
    try {
      localStorage.removeItem("pitchly_is_guest");
    } catch {}
    try {
      localStorage.removeItem("pitchly_last_user");
    } catch {}
    try {
      sessionStorage.removeItem(GOOGLE_REDIRECT_ROLE_KEY);
      sessionStorage.removeItem(GOOGLE_REDIRECT_TERMS_KEY);
    } catch {}
    snapshotStatusRef.current = "pending";
    signupInFlightRef.current = false;
    pendingRoleRef.current = null;
    setNeedsRoleChoice(false);
    setProfileLoading(false);
    setProfileError(null);
    setProfileSlow(false);
    setAuthNotice(null);
    setAuthError(null);
    setUserProfile(null);
    setEmailVerified(false);
    setUser(null);
  };

  const targetUid = ADMIN_UID;
  const isHardcodedAdmin = user?.uid === targetUid;
  const isAdmin =
    isHardcodedAdmin ||
    userProfile?.role === "admin" ||
    userProfile?.role === "ADMIN" ||
    userProfile?.role === "super_admin";
  const isSuperAdmin =
    isHardcodedAdmin ||
    userProfile?.role === "super_admin";
  const isOwner = userProfile?.role === "owner" || userProfile?.role === "OWNER";
  const isStaff = (userProfile?.role as any) === "staff" || (userProfile?.role as any) === "STAFF";
  const isPlayer =
    !isHardcodedAdmin &&
    (userProfile?.role === "player" ||
      userProfile?.role === "PLAYER" ||
      userProfile?.role === undefined);
  const isPasswordUser = Boolean(
    user?.providerData?.some((provider) => provider.providerId === "password")
  );

  return (
    <UserContext.Provider
      value={{
        user,
        session: null,
        loading,
        emailVerified,
        isPasswordUser,
        profileSlow,
        profileError,
        needsRoleChoice,
        authNotice,
        authError,
        role: userProfile?.role || "PLAYER",
        isAdmin,
        isSuperAdmin,
        isOwner,
        isPlayer,
        isStaff,
        stats,
        badges,
        addXP,
        userProfile,
        updateProfile,
        beginSignup,
        endSignup,
        createUserProfile,
        refreshEmailVerified,
        retryProfileLoad,
        showAuthNotice,
        clearAuthNotice,
        clearAuthError,
        signOut,
        signInWithGoogle,
        switchRole,
      }}
    >
      {" "}
      {children}{" "}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) throw new Error("useUser must be used within a UserProvider");
  return context;
};
