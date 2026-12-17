import { c as createLucideIcon, a as reactExports, g as getCollectedAmount, j as jsxRuntimeExports, B as Building2, C as ChevronLeft, b as ChevronRight, S as Sparkles, d as Clock, X, P as Phone, e as Sun, M as Moon, u as useUser, f as useInteractiveWalkthrough, h as useNavigate, i as bookingService, R as React, k as CircleAlert, l as Plus, m as Compass, A as ArrowRight, n as Smartphone, o as ShieldCheck, p as PENDING_BOOKING_EXPIRATION_MINUTES, q as Wrench, s as CircleCheck, t as CircleHelp, v as PitchStatus, w as Calendar, D as DollarSign, x as Activity, L as LoaderCircle, y as Lock, z as CalendarDays, I as Info, E as pitchService } from "./index-B1X5NrHD.js";
import { F as Flame, O as OwnerAnalyticsDashboard } from "./OwnerAnalyticsDashboard-BHthiKRn.js";
/**
 * @license lucide-react v0.363.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const LockOpen = createLucideIcon("LockOpen", [
  ["rect", { width: "18", height: "11", x: "3", y: "11", rx: "2", ry: "2", key: "1w4ew1" }],
  ["path", { d: "M7 11V7a5 5 0 0 1 9.9-1", key: "1mm8w8" }]
]);
/**
 * @license lucide-react v0.363.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Sunset = createLucideIcon("Sunset", [
  ["path", { d: "M12 10V2", key: "16sf7g" }],
  ["path", { d: "m4.93 10.93 1.41 1.41", key: "2a7f42" }],
  ["path", { d: "M2 18h2", key: "j10viu" }],
  ["path", { d: "M20 18h2", key: "wocana" }],
  ["path", { d: "m19.07 10.93-1.41 1.41", key: "15zs5n" }],
  ["path", { d: "M22 22H2", key: "19qnx5" }],
  ["path", { d: "m16 6-4 4-4-4", key: "6wukr" }],
  ["path", { d: "M16 18a4 4 0 0 0-8 0", key: "1lzouq" }]
]);
const WeeklyOccupancyHeatmap = ({
  pitches,
  bookings
}) => {
  const [weekOffset, setWeekOffset] = reactExports.useState(0);
  const [selectedPitchId, setSelectedPitchId] = reactExports.useState("ALL");
  const [selectedCell, setSelectedCell] = reactExports.useState(null);
  const [activeMobileDayIndex, setActiveMobileDayIndex] = reactExports.useState(() => {
    const today = (/* @__PURE__ */ new Date()).getDay();
    return today === 0 ? 6 : today - 1;
  });
  const weekDays = reactExports.useMemo(() => {
    const now = /* @__PURE__ */ new Date();
    const currentDay = now.getDay();
    const distanceToMonday = currentDay === 0 ? -6 : 1 - currentDay;
    const monday = new Date(now);
    monday.setDate(now.getDate() + distanceToMonday + weekOffset * 7);
    monday.setHours(0, 0, 0, 0);
    const days = [];
    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const fullDayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dateStr = d.toISOString().split("T")[0];
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const formattedDate = `${monthNames[d.getMonth()]} ${d.getDate()}`;
      const isToday = (/* @__PURE__ */ new Date()).toISOString().split("T")[0] === dateStr;
      days.push({
        index: i,
        dayName: dayNames[i],
        fullDayName: fullDayNames[i],
        dateStr,
        formattedDate,
        dayNumber: d.getDate(),
        isToday,
        dateObj: d
      });
    }
    return days;
  }, [weekOffset]);
  const operatingTimes = reactExports.useMemo(() => {
    let minHour = 7;
    let maxHour = 23;
    if (selectedPitchId !== "ALL") {
      const targetPitch = pitches.find((p) => p.id === selectedPitchId);
      if (targetPitch) {
        const parsedO = parseInt((targetPitch.openingHour || "07:00").split(":")[0], 10);
        const parsedC = parseInt((targetPitch.closingHour || "23:00").split(":")[0], 10);
        const o = isNaN(parsedO) ? 7 : parsedO;
        const c = isNaN(parsedC) ? 23 : parsedC;
        minHour = o;
        maxHour = c;
      }
    }
    const times = [];
    for (let h = minHour; h < maxHour; h++) {
      times.push(`${String(h).padStart(2, "0")}:00`);
    }
    return times;
  }, [pitches, selectedPitchId]);
  const activeBookings = reactExports.useMemo(() => {
    return bookings.filter((b) => {
      const status = (b.status || "").toUpperCase();
      const isCancelled = status === "CANCELLED" || status === "REJECTED";
      if (isCancelled) return false;
      if (selectedPitchId !== "ALL" && b.pitchId !== selectedPitchId && b.turfId !== selectedPitchId) {
        return false;
      }
      return true;
    });
  }, [bookings, selectedPitchId]);
  const capacity = reactExports.useMemo(() => {
    if (selectedPitchId !== "ALL") return 1;
    return Math.max(1, pitches.length || 1);
  }, [pitches, selectedPitchId]);
  const slotMatrix = reactExports.useMemo(() => {
    const map = {};
    weekDays.forEach((day) => {
      operatingTimes.forEach((time) => {
        const key = `${day.dateStr}_${time}`;
        const matching = activeBookings.filter((b) => {
          var _a;
          if (b.date !== day.dateStr) return false;
          if (b.slots && Array.isArray(b.slots) && b.slots.length > 0) {
            return b.slots.includes(time);
          }
          return b.time === time || ((_a = b.time) == null ? void 0 : _a.startsWith(time));
        });
        const count = matching.length;
        const occupancyRate = Math.min(100, Math.round(count / capacity * 100));
        const revenue = matching.reduce((sum, b) => sum + getCollectedAmount(b), 0);
        map[key] = {
          count,
          occupancyRate,
          slotBookings: matching,
          revenue
        };
      });
    });
    return map;
  }, [weekDays, operatingTimes, activeBookings, capacity]);
  const weeklyMetrics = reactExports.useMemo(() => {
    let totalSlots = weekDays.length * operatingTimes.length * capacity;
    let totalBooked = 0;
    let totalWeeklyRevenue = 0;
    const peakSlots = [];
    const dailyOccupancy = {};
    weekDays.forEach((d) => {
      dailyOccupancy[d.dateStr] = { booked: 0, total: operatingTimes.length * capacity, dayName: d.dayName };
    });
    weekDays.forEach((day) => {
      operatingTimes.forEach((time) => {
        const key = `${day.dateStr}_${time}`;
        const slotData = slotMatrix[key];
        if (slotData) {
          totalBooked += slotData.count;
          totalWeeklyRevenue += slotData.revenue;
          if (dailyOccupancy[day.dateStr]) {
            dailyOccupancy[day.dateStr].booked += slotData.count;
          }
          if (slotData.occupancyRate >= 75) {
            peakSlots.push({
              dayName: day.dayName,
              formattedDate: day.formattedDate,
              time,
              count: slotData.count,
              rate: slotData.occupancyRate
            });
          }
        }
      });
    });
    const avgOccupancy = totalSlots > 0 ? Math.min(100, Math.round(totalBooked / totalSlots * 100)) : 0;
    let busiestDayName = "Friday";
    let highestDayRate = 0;
    Object.values(dailyOccupancy).forEach((d) => {
      const rate = d.total > 0 ? d.booked / d.total * 100 : 0;
      if (rate > highestDayRate) {
        highestDayRate = rate;
        busiestDayName = d.dayName;
      }
    });
    peakSlots.sort((a, b) => b.rate - a.rate);
    return {
      avgOccupancy,
      totalBooked,
      totalWeeklyRevenue,
      busiestDayName: highestDayRate > 0 ? busiestDayName : "Fri & Sat",
      peakSlotsCount: peakSlots.length,
      topPeaks: peakSlots.slice(0, 3)
    };
  }, [weekDays, operatingTimes, capacity, slotMatrix]);
  const getCellIntensity = (rate) => {
    if (rate === 0) {
      return {
        bg: "bg-surface-raised/40 hover:bg-surface-raised border-border-subtle/50 text-text-tertiary",
        label: "Empty",
        pill: "bg-surface-raised text-text-tertiary"
      };
    }
    if (rate <= 33) {
      return {
        bg: "bg-[#38BDF8]/15 hover:bg-[#38BDF8]/30 border-[#38BDF8]/30 text-[#38BDF8]",
        label: "Low",
        pill: "bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30"
      };
    }
    if (rate <= 66) {
      return {
        bg: "bg-[#FACC15]/20 hover:bg-[#FACC15]/35 border-[#FACC15]/40 text-[#FACC15]",
        label: "Moderate",
        pill: "bg-[#FACC15]/20 text-[#FACC15] border border-[#FACC15]/40"
      };
    }
    if (rate < 100) {
      return {
        bg: "bg-[#FB923C]/25 hover:bg-[#FB923C]/40 border-[#FB923C]/50 text-[#FB923C]",
        label: "High Demand",
        pill: "bg-[#FB923C]/25 text-[#FB923C] border border-[#FB923C]/50"
      };
    }
    return {
      bg: "bg-primary-lime/25 hover:bg-primary-lime/40 border-primary-lime/60 text-primary-lime font-black shadow-xs",
      label: "100% Peak",
      pill: "bg-primary-lime/25 text-primary-lime border border-primary-lime/60"
    };
  };
  const weekRangeLabel = `${weekDays[0].formattedDate} – ${weekDays[6].formattedDate}, ${weekDays[0].dateObj.getFullYear()}`;
  const getTimePeriodIcon = (time) => {
    const hour = parseInt(time.split(":")[0], 10);
    if (hour < 12) return /* @__PURE__ */ jsxRuntimeExports.jsx(Sun, { size: 12, className: "text-[#FACC15]" });
    if (hour < 17) return /* @__PURE__ */ jsxRuntimeExports.jsx(Sun, { size: 12, className: "text-[#FB923C]" });
    if (hour < 21) return /* @__PURE__ */ jsxRuntimeExports.jsx(Sunset, { size: 12, className: "text-[#38BDF8]" });
    return /* @__PURE__ */ jsxRuntimeExports.jsx(Moon, { size: 12, className: "text-[#A78BFA]" });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle space-y-5 shadow-sm font-sans animate-fadeIn w-full overflow-hidden", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border-subtle", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "p-1.5 rounded-lg bg-primary-lime/10 text-primary-lime border border-primary-lime/30 flex items-center justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Flame, { size: 16 }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base sm:text-lg font-extrabold text-text-primary tracking-tight", children: "Weekly Occupancy & Demand Heatmap" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary max-w-xl", children: "Visual pattern of slot booking density across the week. Identifies prime rush hours and unbooked off-peak slots." })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-2 sm:gap-3", children: [
        pitches.length > 1 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center bg-surface-raised rounded-xl px-2.5 py-1 border border-border-subtle", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Building2, { size: 14, className: "text-text-tertiary mr-1.5 shrink-0" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "select",
            {
              value: selectedPitchId,
              onChange: (e) => setSelectedPitchId(e.target.value),
              className: "bg-transparent text-text-primary text-xs font-bold focus:outline-none cursor-pointer",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsxs("option", { value: "ALL", children: [
                  "All Pitches (",
                  pitches.length,
                  ")"
                ] }),
                pitches.map((p) => /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: p.id, children: p.name }, p.id))
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center bg-surface-raised rounded-xl p-1 border border-border-subtle", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "button",
            {
              onClick: () => setWeekOffset((prev) => prev - 1),
              className: "w-7 h-7 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-card transition-colors cursor-pointer",
              title: "Previous Week",
              children: /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronLeft, { size: 16 })
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "button",
            {
              onClick: () => setWeekOffset(0),
              className: `px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${weekOffset === 0 ? "bg-primary-lime text-accent-text font-extrabold shadow-xs" : "text-text-secondary hover:text-text-primary"}`,
              children: weekOffset === 0 ? "This Week" : weekRangeLabel
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "button",
            {
              onClick: () => setWeekOffset((prev) => prev + 1),
              className: "w-7 h-7 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-card transition-colors cursor-pointer",
              title: "Next Week",
              children: /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronRight, { size: 16 })
            }
          )
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-raised rounded-xl p-3 border border-border-subtle flex flex-col justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] font-bold text-text-tertiary uppercase tracking-wider block", children: "Weekly Occupancy" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-baseline gap-1.5 mt-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-lg font-extrabold text-text-primary", children: [
            weeklyMetrics.avgOccupancy,
            "%"
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-[11px] text-text-secondary font-medium", children: [
            "(",
            weeklyMetrics.totalBooked,
            " matches)"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-raised rounded-xl p-3 border border-border-subtle flex flex-col justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] font-bold text-text-tertiary uppercase tracking-wider block", children: "Week Revenue" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-baseline gap-1.5 mt-1", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-lg font-extrabold text-primary-lime", children: [
          "UGX ",
          (weeklyMetrics.totalWeeklyRevenue / 1e3).toFixed(0),
          "k"
        ] }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-raised rounded-xl p-3 border border-border-subtle flex flex-col justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] font-bold text-text-tertiary uppercase tracking-wider block", children: "Peak Demand Days" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5 mt-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-extrabold text-[#FB923C]", children: weeklyMetrics.busiestDayName }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Flame, { size: 14, className: "text-[#FB923C]" })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-raised rounded-xl p-3 border border-border-subtle flex flex-col justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] font-bold text-text-tertiary uppercase tracking-wider block", children: "Peak Slots (>75%)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-baseline gap-1.5 mt-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lg font-extrabold text-[#38BDF8]", children: weeklyMetrics.peakSlotsCount }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-text-secondary", children: "prime hours" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "md:hidden space-y-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between text-xs font-bold text-text-secondary px-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Tap Day to Inspect" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-primary-lime text-[11px]", children: "Swipe or tap" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-7 gap-1 bg-surface-raised p-1 rounded-xl border border-border-subtle", children: weekDays.map((d, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          onClick: () => setActiveMobileDayIndex(i),
          className: `py-2 rounded-lg flex flex-col items-center justify-center transition-all cursor-pointer ${activeMobileDayIndex === i ? "bg-primary-lime text-accent-text font-black shadow-xs" : d.isToday ? "bg-surface-card text-text-primary border border-primary-lime/40" : "text-text-secondary hover:text-text-primary"}`,
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[9px] uppercase font-bold", children: d.dayName }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs font-extrabold", children: d.dayNumber })
          ]
        },
        d.dateStr
      )) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "relative", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "overflow-x-auto no-scrollbar rounded-xl border border-border-subtle bg-surface-raised/30", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-[640px] p-2 sm:p-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-8 gap-1.5 sm:gap-2 mb-2 sticky top-0 bg-surface-card/95 backdrop-blur-sm z-10 py-1 rounded-lg border border-border-subtle/50 px-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-[11px] font-extrabold text-text-tertiary uppercase tracking-wider flex items-center justify-center", children: "Time" }),
        weekDays.map((d, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "div",
          {
            onClick: () => setActiveMobileDayIndex(i),
            className: `text-center py-1.5 px-1 rounded-lg transition-colors cursor-pointer ${d.isToday ? "bg-primary-lime/10 border border-primary-lime/30 text-primary-lime" : "text-text-primary"}`,
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-[11px] font-extrabold uppercase tracking-tight", children: d.dayName }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-[10px] text-text-secondary font-medium", children: d.formattedDate })
            ]
          },
          d.dateStr
        ))
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-1.5 sm:space-y-2", children: operatingTimes.map((time) => {
        const hourNum = parseInt(time.split(":")[0], 10);
        const nextHourStr = `${String(hourNum + 1).padStart(2, "0")}:00`;
        const isPrimeTime = hourNum >= 18 && hourNum <= 21;
        return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-8 gap-1.5 sm:gap-2 items-center", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-center gap-1 text-[11px] font-bold text-text-secondary px-1 py-1 rounded-lg bg-surface-raised border border-border-subtle/60", children: [
            getTimePeriodIcon(time),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: isPrimeTime ? "text-primary-lime font-extrabold" : "", children: time })
          ] }),
          weekDays.map((day) => {
            const key = `${day.dateStr}_${time}`;
            const slotData = slotMatrix[key] || { count: 0, occupancyRate: 0, slotBookings: [], revenue: 0 };
            const intensity = getCellIntensity(slotData.occupancyRate);
            const isSelected = (selectedCell == null ? void 0 : selectedCell.dateStr) === day.dateStr && (selectedCell == null ? void 0 : selectedCell.time) === time;
            return /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                type: "button",
                onClick: () => {
                  setSelectedCell({
                    dateStr: day.dateStr,
                    dayLabel: `${day.fullDayName}, ${day.formattedDate}`,
                    formattedDate: day.formattedDate,
                    time: `${time} – ${nextHourStr}`,
                    occupancyRate: slotData.occupancyRate,
                    bookings: slotData.slotBookings,
                    capacity
                  });
                },
                className: `h-11 sm:h-12 rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer active:scale-95 select-none ${intensity.bg} ${isSelected ? "ring-2 ring-primary-lime ring-offset-2 ring-offset-surface-card" : ""}`,
                title: `${day.dayName} ${time}: ${slotData.occupancyRate}% (${slotData.count} bookings)`,
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "w-full flex items-center justify-between", children: [
                    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] sm:text-[11px] font-black leading-none", children: slotData.occupancyRate > 0 ? `${slotData.occupancyRate}%` : "—" }),
                    slotData.occupancyRate === 100 ? /* @__PURE__ */ jsxRuntimeExports.jsx(Flame, { size: 11, className: "text-primary-lime" }) : slotData.occupancyRate >= 66 ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-1.5 h-1.5 rounded-full bg-[#FB923C]" }) : null
                  ] }),
                  /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "w-full flex items-center justify-between text-[9px] font-bold opacity-80", children: [
                    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: slotData.count > 0 ? `${slotData.count} match` : "Open" }),
                    slotData.revenue > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "hidden sm:inline font-extrabold text-[8.5px]", children: [
                      (slotData.revenue / 1e3).toFixed(0),
                      "k"
                    ] })
                  ] })
                ]
              },
              key
            );
          })
        ] }, time);
      }) })
    ] }) }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border-subtle", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 sm:gap-3 flex-wrap", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] font-bold text-text-tertiary uppercase tracking-wider", children: "Demand Intensity:" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-3 h-3 rounded-md bg-surface-raised border border-border-subtle" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-text-secondary", children: "0% Open" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-3 h-3 rounded-md bg-[#38BDF8]/20 border border-[#38BDF8]/40" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-text-secondary", children: "1-33% Low" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-3 h-3 rounded-md bg-[#FACC15]/25 border border-[#FACC15]/50" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-text-secondary", children: "34-66% Med" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-3 h-3 rounded-md bg-[#FB923C]/30 border border-[#FB923C]/60" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-text-secondary", children: "67-99% High" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-3 h-3 rounded-md bg-primary-lime/30 border border-primary-lime/70" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-primary-lime font-bold", children: "100% Sold Out" })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5 text-xs text-text-secondary", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Sparkles, { size: 13, className: "text-[#38BDF8]" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Click any slot cell to view player matches" })
      ] })
    ] }),
    selectedCell && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card border border-border-subtle w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between border-b border-border-subtle pb-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${getCellIntensity(selectedCell.occupancyRate).pill}`, children: getCellIntensity(selectedCell.occupancyRate).label }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-xs font-bold text-text-tertiary", children: [
              selectedCell.occupancyRate,
              "% Occupancy"
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-base font-extrabold text-text-primary mt-1", children: selectedCell.dayLabel }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-text-secondary flex items-center gap-1 mt-0.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { size: 12, className: "text-[#38BDF8]" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: selectedCell.time })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: () => setSelectedCell(null),
            className: "w-8 h-8 rounded-lg bg-surface-raised text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer transition-colors",
            children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { size: 16 })
          }
        )
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-3", children: selectedCell.bookings.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "py-8 text-center bg-surface-raised rounded-xl border border-border-subtle p-4 space-y-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { size: 28, className: "mx-auto text-text-tertiary opacity-50" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs font-bold text-text-primary", children: "No bookings registered for this time slot" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-[11px] text-text-secondary max-w-xs mx-auto", children: "This slot is completely open for online player bookings or on-pitch walk-in games." })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-2 max-h-60 overflow-y-auto no-scrollbar pr-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-[11px] font-bold text-text-secondary uppercase tracking-wider block", children: [
          "Scheduled Matches (",
          selectedCell.bookings.length,
          ")"
        ] }),
        selectedCell.bookings.map((b) => {
          var _a;
          return /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "div",
            {
              className: "p-3 bg-surface-raised rounded-xl border border-border-subtle flex items-center justify-between gap-3",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs font-extrabold text-text-primary truncate", children: b.userName || b.playerName || "Player Match" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-[11px] text-text-secondary truncate", children: [
                    ((_a = pitches.find((p) => p.id === b.pitchId)) == null ? void 0 : _a.name) || "Main Pitch",
                    " · UGX ",
                    (b.totalPrice || b.price || 0).toLocaleString()
                  ] })
                ] }),
                /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5 shrink-0", children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${b.status === "CONFIRMED" || b.status === "CHECKED_IN" ? "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30" : "bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30"}`, children: b.status }),
                  b.userPhone && /* @__PURE__ */ jsxRuntimeExports.jsx(
                    "a",
                    {
                      href: `tel:${b.userPhone}`,
                      className: "w-7 h-7 rounded-lg bg-surface-card border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary",
                      title: "Call Player",
                      children: /* @__PURE__ */ jsxRuntimeExports.jsx(Phone, { size: 11 })
                    }
                  )
                ] })
              ]
            },
            b.id
          );
        })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "pt-3 border-t border-border-subtle flex items-center justify-between text-xs", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-secondary", children: [
          "Total Revenue: ",
          /* @__PURE__ */ jsxRuntimeExports.jsxs("strong", { className: "text-text-primary", children: [
            "UGX ",
            selectedCell.bookings.reduce((sum, b) => sum + getCollectedAmount(b), 0).toLocaleString()
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: () => setSelectedCell(null),
            className: "px-4 py-2 bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary rounded-xl font-bold cursor-pointer transition-colors",
            children: "Close"
          }
        )
      ] })
    ] }) })
  ] });
};
const BentoKpiCard = ({
  id,
  title,
  value,
  subtitle,
  icon: Icon,
  accentColor,
  badgeText,
  badgeBg = "bg-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/30",
  onClick
}) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
  "div",
  {
    id,
    onClick,
    className: `bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle flex flex-col justify-between hover:border-border-prominent transition-all group shadow-xs ${onClick ? "cursor-pointer active:scale-[0.98]" : ""}`,
    children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between mb-3.5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs font-bold text-text-secondary uppercase tracking-wider", children: title }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: `w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center ${accentColor} transition-transform group-hover:scale-105`, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { size: 18 }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-baseline gap-2 flex-wrap", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-2xl font-extrabold text-text-primary tracking-tight font-display", children: value }),
          badgeText && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${badgeBg}`, children: badgeText })
        ] }),
        subtitle && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary font-medium truncate", children: subtitle })
      ] })
    ]
  }
);
const OwnerOverview = () => {
  const { user, userProfile, loading: authLoading } = useUser();
  const { openWalkthrough } = useInteractiveWalkthrough();
  const [pitches, setPitches] = reactExports.useState([]);
  const [bookings, setBookings] = reactExports.useState([]);
  const [loading, setLoading] = reactExports.useState(true);
  const [loadError, setLoadError] = reactExports.useState(null);
  const [retryKey, setRetryKey] = reactExports.useState(0);
  const navigate = useNavigate();
  const [selectedPitchId, setSelectedPitchId] = reactExports.useState("");
  const [selectedDate, setSelectedDate] = reactExports.useState(() => (/* @__PURE__ */ new Date()).toISOString().split("T")[0]);
  const [slotFilter, setSlotFilter] = reactExports.useState("ALL");
  const [slotsAvailability, setSlotsAvailability] = reactExports.useState([]);
  const [loadingSlots, setLoadingSlots] = reactExports.useState(false);
  const [togglingSlot, setTogglingSlot] = reactExports.useState(null);
  const [toast, setToast] = reactExports.useState(null);
  reactExports.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4e3);
    return () => clearTimeout(timer);
  }, [toast]);
  reactExports.useEffect(() => {
    if (authLoading) return;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const uId = (userProfile == null ? void 0 : userProfile.id) || (user == null ? void 0 : user.uid);
        if (!uId) {
          setLoading(false);
          return;
        }
        const [realPitches, realBookings] = await Promise.all([
          pitchService.listByOwnerStrict(uId),
          bookingService.listByOwner(uId)
        ]);
        setPitches(realPitches);
        setBookings(realBookings);
        if (realPitches.length > 0 && !selectedPitchId) {
          setSelectedPitchId(realPitches[0].id);
        }
        setLoading(false);
      } catch (e) {
        console.error("Dashboard load error:", e);
        setLoadError("We could not load your facility reports. Please check your connection and try again.");
        setLoading(false);
      }
    };
    load();
  }, [user, userProfile, authLoading, retryKey]);
  reactExports.useEffect(() => {
    if (!selectedPitchId || !selectedDate) return;
    setLoadingSlots(true);
    const unsubscribe = bookingService.subscribeSlotAvailability(
      selectedPitchId,
      selectedDate,
      (availList) => {
        setSlotsAvailability(availList);
        setLoadingSlots(false);
      },
      (err) => {
        console.error("Error subscribing to owner slot grid:", err);
        setLoadingSlots(false);
      }
    );
    return () => unsubscribe();
  }, [selectedPitchId, selectedDate]);
  const activePitch = pitches.find((p) => p.id === selectedPitchId) || pitches[0];
  const operatingTimes = React.useMemo(() => {
    const open = (activePitch == null ? void 0 : activePitch.openingHour) || "07:00";
    const close = (activePitch == null ? void 0 : activePitch.closingHour) || "23:00";
    const openH = parseInt(open.split(":")[0], 10) || 7;
    const closeH = parseInt(close.split(":")[0], 10) || 23;
    const list = [];
    for (let h = openH; h < closeH; h++) {
      list.push(`${String(h).padStart(2, "0")}:00`);
    }
    return list;
  }, [activePitch]);
  const handleToggleSlotLock = async (time, currentStatus) => {
    if (!selectedPitchId || !selectedDate) return;
    const isCurrentlyBlocked = currentStatus === "blocked";
    const newBlockedState = !isCurrentlyBlocked;
    setTogglingSlot(time);
    try {
      await bookingService.toggleSlotBlock(
        selectedPitchId,
        selectedDate,
        time,
        newBlockedState,
        "walk-in-maintenance"
      );
    } catch (err) {
      console.error("Failed to toggle slot lock state", err);
      setToast({
        type: "error",
        title: "Slot Update Failed",
        message: "Could not update this slot. Please try again."
      });
    } finally {
      setTogglingSlot(null);
    }
  };
  const setDateToday = () => {
    setSelectedDate((/* @__PURE__ */ new Date()).toISOString().split("T")[0]);
  };
  const setDateTomorrow = () => {
    const d = /* @__PURE__ */ new Date();
    d.setDate(d.getDate() + 1);
    setSelectedDate(d.toISOString().split("T")[0]);
  };
  if (loading) {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4 md:space-y-6 w-full overflow-hidden", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full", children: [1, 2, 3, 4].map((i) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-4 border border-border-subtle h-28 shimmer-effect space-y-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-between items-center", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-3 w-20 rounded bg-surface-raised" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-8 h-8 rounded-xl bg-surface-raised" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-6 w-28 rounded-md bg-surface-raised" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-2.5 w-36 rounded bg-surface-raised" })
      ] }, i)) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-6 border border-border-subtle h-72 shimmer-effect space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-between items-center", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-4 w-36 rounded bg-surface-raised" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-8 w-24 rounded-xl bg-surface-raised" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2", children: [1, 2, 3, 4, 5, 6].map((s) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-16 rounded-xl bg-surface-raised" }, s)) })
      ] })
    ] });
  }
  if (loadError) {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-xl mx-auto bg-surface-card border border-border-subtle rounded-2xl p-6 text-center space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-12 h-12 mx-auto rounded-xl bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CircleAlert, { size: 24 }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-lg font-extrabold text-text-primary", children: "Could not load reports" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-text-secondary", children: loadError })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "button",
        {
          type: "button",
          onClick: () => setRetryKey((k) => k + 1),
          className: "px-5 py-2.5 min-h-[44px] bg-primary-lime hover:bg-[#96E600] text-accent-text font-extrabold text-sm rounded-xl transition-all cursor-pointer active:scale-95",
          children: "Try again"
        }
      )
    ] });
  }
  if (pitches.length === 0) {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { id: "owner-onboarding-hub", className: "space-y-6 sm:space-y-8 animate-fadeIn max-w-7xl mx-auto", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "relative overflow-hidden rounded-3xl bg-surface-card border border-border-subtle p-6 sm:p-8 lg:p-10 shadow-lg", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-2xl space-y-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap items-center gap-2", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-surface-raised text-text-secondary border border-border-subtle tracking-wide uppercase", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Building2, { size: 13, strokeWidth: 2.5 }),
            "Set up your pitch"
          ] }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { id: "onboarding-hero-title", className: "text-2xl sm:text-3xl lg:text-4xl font-extrabold text-text-primary tracking-tight leading-tight", children: "Welcome to Pitchly for owners" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm sm:text-base text-text-secondary leading-relaxed", children: "List your pitch so players can find it, book a time, and pay a deposit. Players pay your Mobile Money number directly. You review their proof and confirm bookings from your Today board." })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 lg:w-72", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "button",
            {
              id: "btn-onboarding-add-pitch",
              type: "button",
              onClick: () => navigate("/owner/add-pitch"),
              className: "w-full min-h-[44px] px-5 py-3.5 bg-cta-bg hover:bg-cta-bg-hover text-cta-text font-extrabold uppercase tracking-wider text-xs rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { size: 16, strokeWidth: 2.5 }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Add your pitch" })
              ]
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "button",
            {
              id: "btn-onboarding-walkthrough",
              type: "button",
              onClick: () => openWalkthrough(),
              className: "w-full min-h-[44px] px-4 py-2.5 text-xs font-bold text-text-secondary hover:text-text-primary flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx(Compass, { size: 14, className: "text-text-secondary" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "How it works" })
              ]
            }
          )
        ] })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center justify-between mb-4", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { id: "heading-setup-roadmap", className: "text-lg sm:text-xl font-extrabold text-text-primary tracking-tight scroll-mt-24", children: "3 steps to get your pitch live" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs sm:text-sm text-text-secondary", children: "Complete these three steps in the Add Pitch form to submit your pitch for review." })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-1 md:grid-cols-3 gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-5 border border-border-subtle transition-all flex flex-col justify-between space-y-4", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Building2, { size: 20 }) }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-surface-raised text-text-secondary border border-border-subtle", children: "Step 1" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-base font-bold text-text-primary", children: "Add your pitch details" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary mt-1.5 leading-relaxed", children: "Upload a cover photo, pin your location on the map, and set your match formats and opening and closing hours." })
              ] })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                type: "button",
                onClick: () => navigate("/owner/add-pitch"),
                className: "w-full min-h-[44px] py-2.5 px-3 bg-surface-raised hover:bg-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-between border border-border-subtle transition-all cursor-pointer",
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Add your pitch" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { size: 14, className: "text-text-secondary" })
                ]
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-5 border border-border-subtle transition-all flex flex-col justify-between space-y-4", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { size: 20 }) }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-surface-raised text-text-secondary border border-border-subtle", children: "Step 2" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-base font-bold text-text-primary", children: "Set your rates and deposit" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary mt-1.5 leading-relaxed", children: "Set your hourly rate in UGX and the deposit percentage you require (10% to 100%)." })
              ] })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                type: "button",
                onClick: () => navigate("/owner/add-pitch"),
                className: "w-full min-h-[44px] py-2.5 px-3 bg-surface-raised hover:bg-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-between border border-border-subtle transition-all cursor-pointer",
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Set rates and deposit" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { size: 14, className: "text-text-secondary" })
                ]
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-5 border border-border-subtle transition-all flex flex-col justify-between space-y-4", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-10 h-10 rounded-xl bg-status-success-tint border border-status-success/30 flex items-center justify-center text-status-success", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Smartphone, { size: 20 }) }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-status-success-tint text-status-success border border-status-success/30", children: "Step 3" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-base font-bold text-text-primary", children: "Add your Mobile Money number" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary mt-1.5 leading-relaxed", children: "Enter the Mobile Money number players pay and the name it is registered under in the Add Pitch form." })
              ] })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                type: "button",
                onClick: () => navigate("/owner/add-pitch"),
                className: "w-full min-h-[44px] py-2.5 px-3 bg-surface-raised hover:bg-border-subtle text-text-primary font-bold text-xs rounded-xl flex items-center justify-between border border-border-subtle transition-all cursor-pointer",
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Add Mobile Money details" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { size: 14, className: "text-text-secondary" })
                ]
              }
            )
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-1 md:grid-cols-3 gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-5 border border-border-subtle space-y-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-8 h-8 rounded-lg bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary mb-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { size: 18 }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h4", { className: "text-sm font-bold text-text-primary", children: "Anti-double booking holds" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-text-secondary leading-relaxed", children: [
            "When a player opens checkout, their slot is held for ",
            PENDING_BOOKING_EXPIRATION_MINUTES,
            " minutes while they submit payment, helping prevent double bookings."
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-5 border border-border-subtle space-y-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-8 h-8 rounded-lg bg-surface-raised border border-border-subtle flex items-center justify-center text-text-primary mb-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Wrench, { size: 18 }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h4", { className: "text-sm font-bold text-text-primary", children: "Walk-ins and closed slots" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary leading-relaxed", children: "Tap any free hour on Today to record a walk-in or phone booking, or close the slot so players cannot book it." })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-5 border border-border-subtle space-y-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-8 h-8 rounded-lg bg-status-success-tint border border-status-success/30 flex items-center justify-center text-status-success mb-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { size: 18 }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h4", { className: "text-sm font-bold text-text-primary", children: "You confirm payments" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary leading-relaxed", children: "When a player sends payment proof, review it and confirm the booking from Today." })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-10 h-10 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center text-text-secondary shrink-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Phone, { size: 18 }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs sm:text-sm font-bold text-text-primary", children: "Questions? Open Support." }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center gap-2 shrink-0", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "button",
          {
            type: "button",
            onClick: () => navigate("/support"),
            className: "min-h-[44px] px-4 py-2 rounded-xl bg-surface-raised hover:bg-border-subtle text-text-primary border border-border-subtle text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer",
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(CircleHelp, { size: 13 }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Owner FAQ" })
            ]
          }
        ) })
      ] })
    ] });
  }
  const now = /* @__PURE__ */ new Date();
  const todayStr = now.toISOString().split("T")[0];
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const activeBookings = bookings.filter(
    (b) => {
      var _a, _b;
      return b.status !== "CANCELLED" && ((_a = b.status) == null ? void 0 : _a.toUpperCase()) !== "CANCELLED" && b.status !== "REJECTED" && ((_b = b.status) == null ? void 0 : _b.toUpperCase()) !== "REJECTED";
    }
  );
  const todaysBookings = activeBookings.filter((b) => b.date === todayStr);
  const todaysBookingsCount = todaysBookings.length;
  const revenueThisMonth = activeBookings.filter((b) => Boolean(b.date && b.date.startsWith(currentYearMonth))).reduce((sum, b) => sum + getCollectedAmount(b), 0);
  const activePitches = pitches.filter((p) => p.status === PitchStatus.ACTIVE);
  const activePitchesCount = activePitches.length;
  const awaitingApprovalCount = pitches.filter(
    (p) => p.status === PitchStatus.PENDING_APPROVAL || p.status === PitchStatus.PENDING_INSPECTION
  ).length;
  const totalOperatingSlotsToday = activePitches.reduce((sum, p) => {
    if (!p.openingHour || !p.closingHour) return sum;
    const openH = parseInt(p.openingHour.split(":")[0], 10);
    const closeH = parseInt(p.closingHour.split(":")[0], 10);
    if (!isNaN(openH) && !isNaN(closeH) && closeH > openH) {
      return sum + (closeH - openH);
    }
    return sum;
  }, 0);
  const pitchUtilizationRate = totalOperatingSlotsToday > 0 ? Math.min(100, Math.round(todaysBookingsCount / totalOperatingSlotsToday * 100)) : 0;
  const filteredOperatingTimes = operatingTimes.filter((time) => {
    if (slotFilter === "ALL") return true;
    const slotInfo = slotsAvailability.find((s) => s.time === time);
    const status = (slotInfo == null ? void 0 : slotInfo.status) || "open";
    if (slotFilter === "OPEN") return status === "open";
    if (slotFilter === "LOCKED") return status === "blocked";
    if (slotFilter === "BOOKED") return status === "booked" || status === "held";
    return true;
  });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6 sm:space-y-8 animate-fadeIn font-sans w-full", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-card border border-border-subtle rounded-2xl p-4 sm:p-5 shadow-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#38BDF8]/10 text-[#38BDF8] border border-[#38BDF8]/30 uppercase tracking-wider", children: "Pitch Owner Hub" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1 text-[11px] text-[#22C55E] font-semibold", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" }),
            "Live Operations"
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { id: "heading-facility-overview", className: "text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight scroll-mt-24", children: "Facility Overview" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-text-secondary", children: [
          activePitchesCount,
          " active ",
          activePitchesCount === 1 ? "pitch" : "pitches",
          " · Kampala, Uganda",
          awaitingApprovalCount > 0 ? ` · ${awaitingApprovalCount} awaiting approval` : ""
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 pt-2 sm:pt-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: () => navigate("/owner?tab=Bookings"),
            className: "flex-1 sm:flex-initial px-3.5 py-2.5 bg-surface-raised hover:bg-border-subtle border border-border-subtle text-text-primary rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 text-center",
            children: "All Bookings"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "button",
          {
            onClick: () => navigate("/owner/add-pitch"),
            className: "flex-1 sm:flex-initial px-4 py-2.5 bg-primary-lime hover:bg-[#96E600] text-accent-text font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm shadow-primary-lime/20 active:scale-95 transition-all cursor-pointer",
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { size: 15, strokeWidth: 2.5 }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Add Pitch" })
            ]
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        BentoKpiCard,
        {
          id: "kpi-todays-bookings",
          title: "Today's Matches",
          value: todaysBookingsCount,
          subtitle: `${todaysBookings.filter((b) => b.status === "CONFIRMED").length} confirmed`,
          icon: Calendar,
          accentColor: "text-[#38BDF8]",
          badgeText: "Live",
          badgeBg: "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30",
          onClick: () => navigate("/owner?tab=Bookings")
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        BentoKpiCard,
        {
          id: "kpi-revenue",
          title: "Monthly Revenue",
          value: `UGX ${(revenueThisMonth / 1e3).toFixed(0)}k`,
          subtitle: `UGX ${revenueThisMonth.toLocaleString()} gross`,
          icon: DollarSign,
          accentColor: "text-primary-lime",
          badgeText: "UGX",
          badgeBg: "bg-primary-lime/10 text-primary-lime border-primary-lime/30",
          onClick: () => navigate("/owner?tab=Finances")
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        BentoKpiCard,
        {
          id: "kpi-utilization",
          title: "Pitch Utilization",
          value: totalOperatingSlotsToday > 0 ? `${pitchUtilizationRate}%` : "—",
          subtitle: `${todaysBookingsCount} of ${totalOperatingSlotsToday} slots`,
          icon: Activity,
          accentColor: "text-[#A78BFA]",
          badgeText: totalOperatingSlotsToday > 0 ? pitchUtilizationRate > 50 ? "High" : "Normal" : "—",
          badgeBg: "bg-[#A78BFA]/10 text-[#A78BFA] border-[#A78BFA]/30"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        BentoKpiCard,
        {
          id: "kpi-facilities",
          title: "Active Grounds",
          value: activePitchesCount,
          subtitle: awaitingApprovalCount > 0 ? `${awaitingApprovalCount} awaiting approval` : "Managed turf arenas",
          icon: Building2,
          accentColor: "text-[#FACC15]",
          badgeText: "Active",
          badgeBg: "bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30",
          onClick: () => navigate("/owner/pitches")
        }
      )
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(WeeklyOccupancyHeatmap, { pitches, bookings }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      OwnerAnalyticsDashboard,
      {
        pitches,
        bookings,
        selectedPitchId,
        onSelectPitch: setSelectedPitchId
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { id: "live-slot-control-section", className: "bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle space-y-5 shadow-sm scroll-mt-24", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border-subtle", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Wrench, { size: 16, className: "text-[#38BDF8]" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { id: "heading-live-slot-control", className: "text-base sm:text-lg font-bold text-text-primary tracking-tight scroll-mt-24", children: "Live Slot Control" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-text-secondary max-w-xl", children: "Tap any slot to lock/unlock for walk-in cash players or pitch repairs in real time." })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-2 sm:gap-3", children: [
          pitches.length > 1 && /* @__PURE__ */ jsxRuntimeExports.jsx(
            "select",
            {
              value: selectedPitchId,
              onChange: (e) => setSelectedPitchId(e.target.value),
              className: "flex-1 sm:flex-initial bg-surface-raised border border-border-subtle text-text-primary text-xs font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-[#38BDF8] min-h-[40px]",
              children: pitches.map((p) => /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: p.id, children: p.name }, p.id))
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center bg-surface-raised p-1 rounded-xl border border-border-subtle", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                type: "button",
                onClick: setDateToday,
                className: `px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${selectedDate === todayStr ? "bg-primary-lime text-accent-text font-extrabold" : "text-text-secondary hover:text-text-primary"}`,
                children: "Today"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                type: "button",
                onClick: setDateTomorrow,
                className: `px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${selectedDate !== todayStr ? "bg-primary-lime text-accent-text font-extrabold" : "text-text-secondary hover:text-text-primary"}`,
                children: "Tomorrow"
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              type: "date",
              value: selectedDate,
              onChange: (e) => setSelectedDate(e.target.value),
              className: "bg-surface-raised border border-border-subtle text-text-primary text-xs font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-[#38BDF8] min-h-[40px]"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1", children: [
        ["ALL", "OPEN", "LOCKED", "BOOKED"].map((f) => /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: () => setSlotFilter(f),
            className: `px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all shrink-0 ${slotFilter === f ? "bg-text-primary text-app-base font-extrabold" : "bg-surface-raised text-text-secondary hover:text-text-primary border border-border-subtle"}`,
            children: f === "ALL" ? "All Slots" : f.charAt(0) + f.slice(1).toLowerCase()
          },
          f
        )),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-[11px] text-text-tertiary ml-auto hidden sm:inline", children: [
          "Showing ",
          filteredOperatingTimes.length,
          " of ",
          operatingTimes.length,
          " slots"
        ] })
      ] }),
      loadingSlots ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "py-12 flex flex-col items-center justify-center gap-2 text-xs text-text-secondary", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { size: 20, className: "animate-spin text-[#38BDF8]" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Loading real-time availability..." })
      ] }) : filteredOperatingTimes.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "py-10 text-center text-xs text-text-tertiary bg-surface-raised rounded-xl border border-border-subtle", children: [
        'No slots match the "',
        slotFilter,
        '" filter for this date.'
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3", children: filteredOperatingTimes.map((time) => {
        const slotInfo = slotsAvailability.find((s) => s.time === time);
        const status = (slotInfo == null ? void 0 : slotInfo.status) || "open";
        const isBlocked = status === "blocked";
        const isBooked = status === "booked";
        const isHeld = status === "held";
        const isToggling = togglingSlot === time;
        let badgeStyle = "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30";
        let statusLabel = "Available for Players";
        let cardBg = "bg-surface-raised/60 hover:bg-surface-raised border-border-subtle";
        if (isBlocked) {
          badgeStyle = "bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30";
          statusLabel = "Locked (Maintenance/Walk-in)";
          cardBg = "bg-[#FACC15]/5 border-[#FACC15]/30";
        } else if (isBooked) {
          badgeStyle = "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30";
          statusLabel = "Booked by Player";
          cardBg = "bg-surface-card border-border-subtle opacity-80";
        } else if (isHeld) {
          badgeStyle = "bg-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/30";
          statusLabel = "In Player Checkout Cart";
          cardBg = "bg-[#38BDF8]/5 border-[#38BDF8]/30";
        }
        const startHour = parseInt(time.split(":")[0], 10);
        const nextHourStr = `${String(startHour + 1).padStart(2, "0")}:00`;
        return /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "div",
          {
            className: `p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-3 ${cardBg}`,
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { size: 15, className: "text-text-tertiary" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-sm font-bold text-text-primary", children: [
                    time,
                    " – ",
                    nextHourStr
                  ] })
                ] }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${badgeStyle}`, children: isBlocked ? "Locked" : isBooked ? "Booked" : isHeld ? "In Cart" : "Open" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between pt-2 border-t border-border-subtle text-xs gap-2", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[11px] text-text-secondary truncate", children: statusLabel }),
                !isBooked ? /* @__PURE__ */ jsxRuntimeExports.jsx(
                  "button",
                  {
                    type: "button",
                    disabled: isToggling,
                    onClick: () => handleToggleSlotLock(time, status),
                    className: `px-3 py-2 rounded-lg text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[36px] shrink-0 ${isBlocked ? "bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#22C55E] border border-[#22C55E]/30" : "bg-[#FACC15]/15 hover:bg-[#FACC15]/25 text-[#FACC15] border border-[#FACC15]/30"}`,
                    children: isToggling ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { size: 13, className: "animate-spin" }) : isBlocked ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
                      /* @__PURE__ */ jsxRuntimeExports.jsx(LockOpen, { size: 13 }),
                      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Unlock" })
                    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
                      /* @__PURE__ */ jsxRuntimeExports.jsx(Lock, { size: 13 }),
                      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Lock Slot" })
                    ] })
                  }
                ) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] text-[#EF4444] font-bold uppercase tracking-wider px-2 py-1 bg-[#EF4444]/10 rounded-md", children: "Reserved" })
              ] })
            ]
          },
          time
        );
      }) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { id: "todays-matches-section", className: "bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle space-y-4 shadow-sm scroll-mt-24", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(CalendarDays, { size: 18, className: "text-primary-lime" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { id: "heading-todays-matches", className: "text-base sm:text-lg font-bold text-text-primary tracking-tight scroll-mt-24", children: "Today's Scheduled Matches" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "button",
          {
            onClick: () => navigate("/owner?tab=Bookings"),
            className: "text-xs font-bold text-primary-lime hover:underline flex items-center gap-1",
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
                "View All (",
                todaysBookings.length,
                ")"
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronRight, { size: 14 })
            ]
          }
        )
      ] }),
      todaysBookings.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-3", children: todaysBookings.slice(0, 6).map((b) => {
        var _a;
        return /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "div",
          {
            className: "flex items-center justify-between p-3.5 bg-surface-raised rounded-xl border border-border-subtle hover:border-border-prominent transition-all",
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3 min-w-0", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-10 h-10 rounded-xl bg-surface-card border border-border-subtle flex items-center justify-center text-primary-lime shrink-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { size: 16 }) }),
                /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-bold text-text-primary truncate", children: b.userName || b.playerName || "Player Match" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-text-secondary truncate", children: [
                    b.time,
                    " · ",
                    ((_a = pitches.find((p) => p.id === b.pitchId)) == null ? void 0 : _a.name) || "Main Turf"
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 shrink-0", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `px-2.5 py-1 rounded-md text-[10px] font-bold border uppercase tracking-wider ${b.status === "CONFIRMED" || b.status === "CHECKED_IN" ? "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30" : "bg-[#FACC15]/10 text-[#FACC15] border-[#FACC15]/30"}`, children: b.status }),
                b.userPhone && /* @__PURE__ */ jsxRuntimeExports.jsx(
                  "a",
                  {
                    href: `tel:${b.userPhone}`,
                    className: "w-8 h-8 rounded-lg bg-surface-card border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary",
                    title: "Call Player",
                    children: /* @__PURE__ */ jsxRuntimeExports.jsx(Phone, { size: 13 })
                  }
                )
              ] })
            ]
          },
          b.id
        );
      }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "py-8 text-center bg-surface-raised rounded-xl border border-border-subtle text-xs text-text-secondary", children: "No player bookings scheduled for today yet." })
    ] }),
    toast && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "fixed bottom-6 right-6 z-[140] animate-fadeIn max-w-sm w-[calc(100%-3rem)] shadow-2xl", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "div",
      {
        className: `p-3.5 sm:p-4 rounded-2xl border flex items-center justify-between gap-3 backdrop-blur-xl shadow-2xl ${toast.type === "success" ? "bg-[#091a10]/95 border-[#22C55E]/60 text-[#22C55E]" : toast.type === "error" ? "bg-[#1f0909]/95 border-[#EF4444]/60 text-[#EF4444]" : "bg-[#071321]/95 border-[#38BDF8]/60 text-[#38BDF8]"}`,
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3 min-w-0", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "div",
              {
                className: `w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${toast.type === "success" ? "bg-[#22C55E]/20 border-[#22C55E]/40 text-[#22C55E]" : toast.type === "error" ? "bg-[#EF4444]/20 border-[#EF4444]/40 text-[#EF4444]" : "bg-[#38BDF8]/20 border-[#38BDF8]/40 text-[#38BDF8]"}`,
                children: toast.type === "success" ? /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { size: 18 }) : toast.type === "error" ? /* @__PURE__ */ jsxRuntimeExports.jsx(CircleAlert, { size: 18 }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Info, { size: 18 })
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs font-black text-text-primary tracking-wide", children: toast.title }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-[11px] text-text-secondary truncate mt-0.5", children: toast.message })
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "button",
            {
              type: "button",
              "aria-label": "Dismiss notification",
              onClick: () => setToast(null),
              className: "p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/10 shrink-0 cursor-pointer",
              children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { size: 14 })
            }
          )
        ]
      }
    ) })
  ] });
};
export {
  OwnerOverview
};
