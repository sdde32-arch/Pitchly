import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useUser } from "./UserContext";
import {
  SPOTLIGHT_TOUR_STEPS,
  SpotlightTourStep,
  WalkthroughRole,
} from "../components/onboarding/walkthroughSteps";

interface WalkthroughContextType {
  /** True when either the How It Works guide sheet OR the live spotlight tour is open */
  isOpen: boolean;
  /** True when the How It Works guide & FAQ sheet is open */
  isSheetOpen: boolean;
  /** True when the live DOM-anchored interactive spotlight tour is active */
  isTourActive: boolean;
  /** Active role whose tour / guide is being displayed */
  activeRole: WalkthroughRole;
  /** Current 0-based index in the active tour */
  currentStepIndex: number;
  /** Steps for the active tour */
  steps: SpotlightTourStep[];
  /** Current step object if tour is active */
  currentStep: SpotlightTourStep | null;
  /** Opens the Guide & FAQ sheet (or launches tour if 'tour' is passed) */
  openWalkthrough: (mode?: "sheet" | "tour" | number | string) => void;
  /** Alias for openWalkthrough (backward compatible) */
  startWalkthrough: (mode?: "sheet" | "tour" | number | string) => void;
  /** Launches the live DOM-anchored interactive spotlight tour directly */
  startInteractiveTour: (roleOverride?: WalkthroughRole) => void;
  /** Advances to the next tour stop or completes on the final stop */
  nextStep: () => void;
  /** Moves to the previous tour stop */
  prevStep: () => void;
  /** Jumps to a specific tour stop */
  goToStep: (index: number) => void;
  /** Ends the spotlight tour (optionally marking completion in user profile) */
  endTour: (completed?: boolean) => void;
  /** Closes both the sheet and any active tour */
  closeWalkthrough: () => void;
  /** Alias for closeWalkthrough */
  endWalkthrough: () => void;
}

const WalkthroughContext = createContext<WalkthroughContextType | undefined>(undefined);

export const InteractiveWalkthroughProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isOwner, isAdmin, user, userProfile, updateProfile } = useUser();
  const navigate = useNavigate();
  const location = useLocation();

  const [isSheetOpen, setIsSheetOpen] = useState<boolean>(false);
  const [isTourActive, setIsTourActive] = useState<boolean>(false);
  const [tourRoleOverride, setTourRoleOverride] = useState<WalkthroughRole | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);

  const detectedRole: WalkthroughRole = useMemo(() => {
    if (isAdmin && location.pathname.startsWith("/admin")) return "admin";
    if (isOwner && !isAdmin) return "owner";
    if (isAdmin) return "admin";
    return "player";
  }, [isAdmin, isOwner, location.pathname]);

  const activeRole: WalkthroughRole = tourRoleOverride || detectedRole;
  const steps = useMemo(() => SPOTLIGHT_TOUR_STEPS[activeRole] || [], [activeRole]);
  const currentStep = isTourActive ? steps[currentStepIndex] ?? null : null;

  // Ensure route matches current step when tour starts or advances
  useEffect(() => {
    if (!isTourActive || !currentStep) return;
    const [targetPath, targetSearch] = currentStep.route.split("?");
    const currentFull = `${location.pathname}${location.search}`;
    const expectedFull = targetSearch ? `${targetPath}?${targetSearch}` : targetPath;
    const isSameBase =
      location.pathname === targetPath &&
      (!targetSearch || location.search.includes(targetSearch));
    if (!isSameBase && currentFull !== expectedFull) {
      navigate(expectedFull);
    }
  }, [isTourActive, currentStep, location.pathname, location.search, navigate]);

  // Close tour cleanly if user signs out or lands on auth/onboarding
  useEffect(() => {
    if (
      isTourActive &&
      (location.pathname === "/auth" ||
        location.pathname === "/onboarding" ||
        location.pathname === "/welcome-back")
    ) {
      setIsTourActive(false);
      setTourRoleOverride(null);
    }
  }, [isTourActive, location.pathname]);

  const persistTourCompletion = useCallback(
    (roleCompleted: WalkthroughRole) => {
      if (!user || !userProfile) return;
      const now = new Date().toISOString();
      const field =
        roleCompleted === "owner" ? "ownerWalkthroughCompletedAt" : "walkthroughCompletedAt";
      updateProfile({
        onboarding: {
          ...userProfile.onboarding,
          [field]: now,
        },
      }).catch((err) => {
        console.warn("Failed to persist walkthrough completion:", err);
      });
    },
    [user, userProfile, updateProfile]
  );

  const startInteractiveTour = useCallback(
    (roleOverride?: WalkthroughRole) => {
      const targetRole = roleOverride || detectedRole;
      const targetSteps = SPOTLIGHT_TOUR_STEPS[targetRole] || [];
      if (targetSteps.length === 0) return;

      setIsSheetOpen(false);
      setTourRoleOverride(targetRole);
      setCurrentStepIndex(0);
      setIsTourActive(true);

      const firstRoute = targetSteps[0].route;
      const [firstPath, firstSearch] = firstRoute.split("?");
      const alreadyThere =
        location.pathname === firstPath &&
        (!firstSearch || location.search.includes(firstSearch));
      if (!alreadyThere) {
        navigate(firstRoute);
      }
    },
    [detectedRole, location.pathname, location.search, navigate]
  );

  const openWalkthrough = useCallback(
    (mode?: "sheet" | "tour" | number | string) => {
      if (mode === "tour") {
        startInteractiveTour();
        return;
      }
      setIsTourActive(false);
      setTourRoleOverride(null);
      setIsSheetOpen(true);
    },
    [startInteractiveTour]
  );

  const startWalkthrough = useCallback(
    (mode?: "sheet" | "tour" | number | string) => {
      openWalkthrough(mode);
    },
    [openWalkthrough]
  );

  const endTour = useCallback(
    (completed = false) => {
      const finishedRole = activeRole;
      setIsTourActive(false);
      setTourRoleOverride(null);
      setCurrentStepIndex(0);
      if (completed) {
        persistTourCompletion(finishedRole);
      }
    },
    [activeRole, persistTourCompletion]
  );

  const nextStep = useCallback(() => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    } else {
      endTour(true);
    }
  }, [currentStepIndex, steps.length, endTour]);

  const prevStep = useCallback(() => {
    setCurrentStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goToStep = useCallback(
    (index: number) => {
      if (index >= 0 && index < steps.length) {
        setCurrentStepIndex(index);
      }
    },
    [steps.length]
  );

  const closeWalkthrough = useCallback(() => {
    setIsSheetOpen(false);
    setIsTourActive(false);
    setTourRoleOverride(null);
  }, []);

  const endWalkthrough = useCallback(() => {
    closeWalkthrough();
  }, [closeWalkthrough]);

  const isOpen = isSheetOpen || isTourActive;

  return (
    <WalkthroughContext.Provider
      value={{
        isOpen,
        isSheetOpen,
        isTourActive,
        activeRole,
        currentStepIndex,
        steps,
        currentStep,
        openWalkthrough,
        startWalkthrough,
        startInteractiveTour,
        nextStep,
        prevStep,
        goToStep,
        endTour,
        closeWalkthrough,
        endWalkthrough,
      }}
    >
      {children}
    </WalkthroughContext.Provider>
  );
};

export const useInteractiveWalkthrough = () => {
  const ctx = useContext(WalkthroughContext);
  if (!ctx) {
    throw new Error(
      "useInteractiveWalkthrough must be used within an InteractiveWalkthroughProvider"
    );
  }
  return ctx;
};
