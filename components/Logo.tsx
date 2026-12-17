import React from "react";
import { motion } from "motion/react";

export interface LogoProps {
  className?: string;
  size?: number;
  showText?: boolean;
  showTagline?: boolean;
  variant?: "light" | "dark" | "black" | "white" | "auto" | "icon-only";
  animated?: boolean;
  align?: "left" | "center";
}

/**
 * Bouncing Green Ball perched optically over the capital letter 'P'.
 * Uses smooth squash-and-stretch physics with a soft contact shadow.
 */
export const BouncingBall: React.FC<{
  fontSize: number;
  animated?: boolean;
  color?: string;
}> = ({ fontSize, animated = true, color = "#16A34A" }) => {
  const uniqueId = React.useId().replace(/:/g, "");

  // Proportioned cleanly to the cap height of Sora's capital 'P'
  const ballSize = Math.max(8, Math.round(fontSize * 0.31));
  const bounceHeight = Math.max(5, Math.round(fontSize * 0.25));
  const primaryColor = color || "#16A34A";

  return (
    <div
      className="absolute left-[42%] -translate-x-1/2 pointer-events-none select-none z-20"
      style={{
        bottom: "77%",
        width: `${ballSize}px`,
        height: `${ballSize}px`,
      }}
      aria-hidden="true"
    >
      {/* Ground Contact Shadow resting cleanly on the crown of 'P' */}
      <motion.div
        className="absolute -bottom-[2px] left-1/2 -translate-x-1/2 rounded-full pointer-events-none"
        style={{
          width: `${Math.max(5, Math.round(ballSize * 0.72))}px`,
          height: `${Math.max(2, Math.round(ballSize * 0.16))}px`,
          backgroundColor: "#000000",
          filter: "blur(0.9px)",
          transformOrigin: "center center",
        }}
        animate={
          animated
            ? {
                scaleX: [1.15, 0.48, 1.15],
                scaleY: [1.05, 0.45, 1.05],
                opacity: [0.3, 0.07, 0.3],
              }
            : { scaleX: 1, scaleY: 1, opacity: 0.22 }
        }
        transition={{
          duration: 0.78,
          repeat: Infinity,
          times: [0, 0.5, 1],
          ease: ["easeOut", "easeIn"],
        }}
      />

      {/* Vertical arc */}
      <motion.div
        className="w-full h-full relative"
        animate={
          animated
            ? {
                y: [0, -bounceHeight, 0],
              }
            : { y: 0 }
        }
        transition={{
          duration: 0.78,
          repeat: Infinity,
          times: [0, 0.5, 1],
          ease: ["easeOut", "easeIn"],
        }}
      >
        {/* Subtle impact squash & stretch */}
        <motion.div
          className="w-full h-full"
          style={{
            transformOrigin: "bottom center",
          }}
          animate={
            animated
              ? {
                  scaleY: [0.88, 1.06, 1.0, 1.06, 0.88],
                  scaleX: [1.14, 0.95, 1.0, 0.95, 1.14],
                }
              : { scaleY: 1, scaleX: 1 }
          }
          transition={{
            duration: 0.78,
            repeat: Infinity,
            times: [0, 0.15, 0.5, 0.85, 1],
            ease: "easeInOut",
          }}
        >
          <svg
            viewBox="0 0 32 32"
            className="w-full h-full overflow-visible drop-shadow-[0_2px_5px_rgba(34,197,94,0.38)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id={`greenBall-${uniqueId}`} cx="32%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#BEF264" />
                <stop offset="32%" stopColor="#4ADE80" />
                <stop offset="76%" stopColor={primaryColor} />
                <stop offset="100%" stopColor="#15803D" />
              </radialGradient>
            </defs>
            <circle cx="16" cy="16" r="14" fill={`url(#greenBall-${uniqueId})`} />
            <ellipse
              cx="11.5"
              cy="10.5"
              rx="3.8"
              ry="2.2"
              transform="rotate(-24 11.5 10.5)"
              fill="#FFFFFF"
              fillOpacity="0.45"
            />
          </svg>
        </motion.div>
      </motion.div>
    </div>
  );
};

export const BouncingNeonBall = BouncingBall;
export const BouncingBallWithShadow = BouncingBall;

/**
 * Icon-only Emblem for Pitchly
 * Renders the balanced capital 'P' with the bouncing green ball and reserved headroom.
 */
export const PitchlyEmblem: React.FC<{
  size: number;
  animated?: boolean;
  variant?: string;
  className?: string;
}> = ({ size, animated = true, variant = "auto", className = "" }) => {
  const isDarkVariant = variant === "white" || variant === "dark";
  const textColor = isDarkVariant ? "#FFFFFF" : "var(--text-primary, #0F172A)";
  const pFontSize = Math.max(20, Math.round(size * 0.74));
  const headroom = Math.round(pFontSize * 0.28);

  return (
    <motion.div
      className={`relative shrink-0 select-none inline-flex items-center justify-center ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        paddingTop: `${headroom}px`,
      }}
      whileHover={animated ? { scale: 1.05 } : undefined}
      whileTap={animated ? { scale: 0.95 } : undefined}
      transition={{ type: "spring", stiffness: 400, damping: 20 }}
    >
      <span className="relative inline-flex items-baseline" style={{ color: textColor }}>
        <BouncingBall fontSize={pFontSize} animated={animated} />
        <span
          className="font-display font-black select-none leading-none"
          style={{
            fontSize: `${pFontSize}px`,
            letterSpacing: "-0.04em",
            lineHeight: 0.9,
            fontWeight: 900,
          }}
        >
          P
        </span>
      </span>
    </motion.div>
  );
};

/**
 * Main Pitchly Logo Component:
 * - Geometrically balanced Sora wordmark ("Pitchly")
 * - Reserved headroom above 'P' so the bouncing ball never clips or collides with adjacent UI
 * - Supports left (navigation) and centered (hero/auth) alignment with proportional tagline
 */
export const Logo: React.FC<LogoProps> = ({
  className = "",
  size = 32,
  showText = true,
  showTagline = false,
  variant = "auto",
  animated = true,
  align = "left",
}) => {
  let textColorClass = "text-text-primary";
  if (variant === "black" || variant === "light") {
    textColorClass = "text-[#0F172A]";
  } else if (variant === "white") {
    textColorClass = "text-white";
  } else if (variant === "dark") {
    textColorClass = "text-[#F8FAFC]";
  }

  const fontSize = Math.max(19, Math.round(size * 0.74));
  const pFontSize = Math.round(fontSize * 1.02);
  // Reserve headroom proportional to ball size + bounce apex so the bounding box stays balanced
  const headroomPx = Math.max(7, Math.round(fontSize * 0.36));
  const taglineFontSize = Math.max(8, Math.min(10.5, Math.round(size * 0.22)));

  // Icon-only view
  if (!showText || variant === "icon-only") {
    return (
      <div
        className={`inline-flex items-center justify-center select-none cursor-pointer ${textColorClass} ${className}`}
        style={{ paddingTop: `${headroomPx}px` }}
        id="pitchly-brand-icon"
        aria-label="Pitchly"
      >
        <span className="relative inline-flex items-baseline">
          <BouncingBall fontSize={pFontSize} animated={animated} />
          <span
            className="font-display font-black select-none leading-none text-current"
            style={{
              fontSize: `${pFontSize}px`,
              letterSpacing: "-0.04em",
              lineHeight: 0.88,
              fontWeight: 900,
            }}
          >
            P
          </span>
        </span>
      </div>
    );
  }

  const isCentered = align === "center";

  return (
    <motion.div
      className={`inline-flex items-center select-none cursor-pointer group ${textColorClass} ${className}`}
      id="pitchly-brand-logo"
      aria-label="Pitchly"
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 450, damping: 26 }}
    >
      <div
        className={`flex flex-col justify-center leading-none ${
          isCentered ? "items-center" : "items-start"
        }`}
        style={{
          paddingTop: `${headroomPx}px`,
        }}
      >
        <div className="inline-flex items-baseline">
          {/* Capital 'P' with optically centered bouncing ball */}
          <span className="relative inline-flex items-baseline">
            <BouncingBall fontSize={pFontSize} animated={animated} />
            <span
              className="font-display font-black select-none text-current"
              style={{
                fontSize: `${pFontSize}px`,
                letterSpacing: "-0.045em",
                lineHeight: 0.88,
                fontWeight: 900,
              }}
            >
              P
            </span>
          </span>

          {/* Cohesive tight-tracked wordmark body */}
          <span
            className="font-display font-black select-none text-current"
            style={{
              fontSize: `${fontSize}px`,
              letterSpacing: "-0.038em",
              lineHeight: 0.88,
              fontWeight: 900,
              marginLeft: "-0.02em",
            }}
          >
            itchly
          </span>
        </div>

        {showTagline && (
          <div
            id="pitchly-tagline"
            className={`inline-flex items-center gap-1.5 select-none ${
              isCentered ? "justify-center mt-2" : "justify-start mt-1.5 pl-[1px]"
            }`}
          >
            {isCentered && (
              <span
                className="h-[1px] w-3 bg-primary-lime/55 rounded-full"
                aria-hidden="true"
              />
            )}
            <span
              className="font-extrabold uppercase text-primary-lime/95 group-hover:text-primary-lime transition-colors leading-none"
              style={{
                fontSize: `${taglineFontSize}px`,
                letterSpacing: "0.28em",
              }}
            >
              Uganda
            </span>
            {isCentered && (
              <span
                className="h-[1px] w-3 bg-primary-lime/55 rounded-full"
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const PLogo: React.FC<
  Omit<LogoProps, "showText" | "variant"> & {
    variant?: "light" | "dark" | "black" | "white" | "auto";
  }
> = (props) => {
  return <Logo {...props} showText={false} variant="icon-only" />;
};

export const LogoMark = PLogo;
