import React from "react";
import { Calendar } from "lucide-react";
import { motion } from "motion/react";
import { TAB_SPRING } from "../../utils/motion";

interface MatchdayDateStripProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (date: string) => void;
}

export const MatchdayDateStrip: React.FC<MatchdayDateStripProps> = ({
  selectedDate,
  onSelectDate,
}) => {
  // Generate next 7 matchdays starting from today
  const matchdays = React.useMemo(() => {
    const days = [];
    const today = new Date();
    
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      
      const isoDate = d.toISOString().split("T")[0];
      const dayName = i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-US", { weekday: "short" });
      const dayNumber = d.getDate();
      const monthShort = d.toLocaleDateString("en-US", { month: "short" });

      days.push({
        iso: isoDate,
        dayName,
        dayNumber,
        monthShort,
        isToday: i === 0,
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
      });
    }
    return days;
  }, []);

  return (
    <div id="matchday-date-strip" className="space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-text-primary tracking-tight">
          <Calendar size={12} className="text-primary-lime" />
          <span>Select Matchday</span>
        </div>
        <span className="text-[10px] font-semibold text-text-tertiary">
          Real-time availability
        </span>
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-2xl tab-track-premium overflow-x-auto no-scrollbar max-w-full">
        {matchdays.map((day) => {
          const isSelected = selectedDate === day.iso;
          return (
            <button
              key={day.iso}
              id={`date-pill-${day.iso}`}
              type="button"
              onClick={() => onSelectDate(day.iso)}
              className={`relative flex flex-col items-center justify-center min-w-[54px] sm:min-w-[60px] h-[46px] rounded-xl px-2 py-1 transition-colors duration-150 active:scale-[0.96] cursor-pointer shrink-0 select-none ${
                isSelected
                  ? "text-accent-text font-bold"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-card/60"
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="matchday-date-active"
                  transition={TAB_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-primary-lime tab-active-lime-shadow pointer-events-none"
                />
              )}
              <span
                className={`relative z-10 text-[9px] uppercase font-bold tracking-wider leading-none ${
                  isSelected ? "text-accent-text/80" : day.isWeekend ? "text-[#38BDF8]" : "text-text-tertiary"
                }`}
              >
                {day.dayName}
              </span>
              <span
                className={`relative z-10 text-sm leading-tight font-extrabold tabular-nums mt-0.5 ${
                  isSelected ? "text-accent-text" : "text-text-primary"
                }`}
              >
                {day.dayNumber}
              </span>
              <div className="relative z-10 flex items-center gap-1 leading-none">
                <span className={`text-[9px] font-medium ${isSelected ? "text-accent-text/90" : "text-text-tertiary"}`}>
                  {day.monthShort}
                </span>
                {day.isToday && (
                  <span
                    className={`w-1 h-1 rounded-full ${
                      isSelected ? "bg-accent-text" : "bg-primary-lime"
                    }`}
                    title="Live matchday"
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
