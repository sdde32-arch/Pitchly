import React from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { NAV_SPRING } from "../../../utils/motion";
import { useUser } from "../../../context/UserContext";
import {
  LayoutDashboard,
  Map,
  Users,
  Building,
  CalendarDays,
  CreditCard,
  ShieldAlert,
  Activity,
  Settings,
  LogOut,
  Shield,
  Presentation,
  ExternalLink,
  ArrowRightCircle,
  Eye,
  Trophy,
  Compass,
  LifeBuoy,
} from "lucide-react";
import { Logo } from "../../../components/Logo";
import { PlayerAvatar } from "../../../components/PlayerAvatars";
import { FEATURES } from "../../../config/features";
import { useInteractiveWalkthrough } from "../../../context/InteractiveWalkthroughContext";

export const AdminLayout: React.FC = () => {
  const { userProfile, user, signOut, isAdmin } = useUser();
  const { openWalkthrough } = useInteractiveWalkthrough();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const isOrganizer = FEATURES.tournaments && Boolean(
    userProfile &&
      ((userProfile.roles as string[] | undefined)?.includes("ORGANIZER") ||
        (userProfile.role as string | undefined) === "ORGANIZER")
  );

  const allNavItems = [
    {
      path: "/admin/overview",
      label: "Overview",
      icon: <LayoutDashboard size={18} />,
    },
    ...(FEATURES.tournaments
      ? [
          {
            path: "/admin/tournaments",
            label: "Tournament Manager",
            icon: <Trophy size={18} />,
          },
        ]
      : []),
    { 
      path: "/admin/pitches", 
      label: "Pitch Reviews", 
      icon: <Map size={18} /> 
    },
    { 
      path: "/admin/users", 
      label: "Users", 
      icon: <Users size={18} /> 
    },
    { 
      path: "/admin/owners", 
      label: "Pitch Managers", 
      icon: <Building size={18} /> 
    },
    {
      path: "/admin/bookings",
      label: "Bookings",
      icon: <CalendarDays size={18} />,
    },
    {
      path: "/admin/payments",
      label: "Payments",
      icon: <CreditCard size={18} />,
    },
    {
      path: "/admin/reports",
      label: "Reports",
      icon: <ShieldAlert size={18} />,
    },
    {
      path: "/admin/support",
      label: "Support Tickets",
      icon: <LifeBuoy size={18} />,
    },
    {
      path: "/admin/audit-logs",
      label: "Audit Logs",
      icon: <Activity size={18} />,
    },
    {
      path: "/admin/settings",
      label: "Settings",
      icon: <Settings size={18} />,
    },
  ];

  const navItems = isAdmin
    ? allNavItems
    : FEATURES.tournaments && isOrganizer
    ? allNavItems.filter((item) => item.path === "/admin/tournaments")
    : [];

  return (
    <div className="min-h-screen h-screen w-full overflow-hidden bg-app-base flex flex-col lg:flex-row text-text-primary font-sans">
      {/* Desktop Sidebar matching Player Portal Design */}
      <aside className="hidden lg:flex flex-col w-72 bg-nav-bg border-r border-nav-border h-full shrink-0 p-4 shadow-xs text-nav-text">
        {/* Brand & Role Header */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="cursor-pointer" onClick={() => navigate(isAdmin ? "/admin/overview" : FEATURES.tournaments ? "/admin/tournaments" : "/home")}>
            <Logo
              size={32}
              showText={true}
              showTagline={false}
              variant="dark"
            />
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-nav-admin-border bg-nav-admin-tint shadow-xs">
            <Shield size={12} className="text-nav-admin" />
            <span className="text-[10px] font-bold text-nav-admin tracking-wider uppercase">
              Admin
            </span>
          </div>
        </div>

        {/* User Card */}
        <div className="flex items-center gap-3 bg-white/[0.04] p-3 rounded-2xl border border-nav-border mb-6">
          <div className="w-10 h-10 rounded-full bg-nav-admin-tint text-nav-admin border border-nav-admin-border flex items-center justify-center font-extrabold text-sm shrink-0">
            {userProfile?.name?.charAt(0) || "A"}
          </div>
          <div className="overflow-hidden flex-1">
            <p className="text-xs font-bold text-nav-text truncate">
              {userProfile?.name || "Admin User"}
            </p>
            <p className="text-[10px] text-nav-text-muted truncate font-medium">
              {userProfile?.email || user?.email || "Admin"}
            </p>
          </div>
        </div>

        {/* Navigation Menu */}
        <div className="mb-6 flex-1 overflow-y-auto no-scrollbar">
          <p className="font-bold text-[10px] uppercase tracking-widest text-nav-text-muted px-3 mb-2">
            Admin Console
          </p>
          <nav data-tour="admin-nav" className="space-y-1">
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              const tourKey =
                item.path === "/admin/pitches"
                  ? "admin-nav-pitches"
                  : item.path === "/admin/payments"
                  ? "admin-nav-payments"
                  : item.path === "/admin/audit-logs"
                  ? "admin-nav-audit"
                  : undefined;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  data-tour={tourKey}
                  className={`relative flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-lime active:scale-[0.985] ${
                    active
                      ? "text-nav-active-text font-bold"
                      : "text-nav-text-muted hover:bg-white/[0.06] hover:text-nav-text"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-sidebar-active-pill"
                      transition={NAV_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-nav-active-bg nav-active-shadow border border-nav-active-text/20 pointer-events-none"
                    />
                  )}
                  <span className={`relative z-10 shrink-0 transition-transform duration-200 ${active ? "text-nav-active-text scale-105" : "text-nav-text-muted"}`}>
                    {item.icon}
                  </span>
                  <span className="relative z-10">{item.label}</span>
                  {active && (
                    <div className="relative z-10 ml-auto w-1.5 h-1.5 bg-nav-active-text rounded-full shadow-[0_0_8px_#A8FF00]"></div>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Footer Actions */}
        <div className="mt-auto pt-4 border-t border-nav-border space-y-1 shrink-0">
          {!isAdmin && (
            <button
              onClick={() => navigate("/home")}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl w-full text-xs font-medium text-nav-text-muted hover:bg-white/[0.06] hover:text-nav-active-text transition-all group cursor-pointer"
              title="Switch to Player Portal view"
            >
              <Eye size={18} className="text-nav-active-text group-hover:scale-110 transition-transform" />
              <span>Player Portal</span>
              <ArrowRightCircle size={14} className="ml-auto opacity-60 group-hover:opacity-100 text-nav-text-muted" />
            </button>
          )}

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => openWalkthrough("sheet")}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl w-full text-xs font-medium text-nav-text-muted hover:bg-white/[0.06] hover:text-nav-text transition-all cursor-pointer group"
              >
                <Compass
                  size={18}
                  className="text-nav-active-text shrink-0"
                />
                <span>Admin Guide &amp; Tour</span>
              </button>
              <button
                onClick={() => navigate("/admin/settings")}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl w-full text-xs font-medium text-nav-text-muted hover:bg-white/[0.06] hover:text-nav-text transition-all cursor-pointer group"
              >
                <Settings
                  size={18}
                  className="group-hover:rotate-90 transition-transform duration-300 text-nav-text-muted"
                />
                <span>Settings</span>
              </button>
            </>
          )}

          <button
            onClick={handleSignOut}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl w-full text-xs font-medium text-[#EF4444] hover:bg-[#EF4444]/10 transition-all cursor-pointer group"
          >
            <LogOut
              size={18}
              className="group-hover:-translate-x-0.5 transition-transform text-[#EF4444]"
            />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0">
        {/* Mobile Header matching Player Portal */}
        <header className="bg-nav-bg-glass backdrop-blur-md flex justify-between items-center w-full px-4 py-3 sticky top-0 z-50 border-b border-nav-border lg:hidden text-nav-text">
          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-2 cursor-pointer"
              onClick={() => navigate(isAdmin ? "/admin/overview" : FEATURES.tournaments ? "/admin/tournaments" : "/home")}
            >
              <Logo
                size={30}
                showText={true}
                showTagline={false}
                variant="dark"
              />
            </div>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-nav-admin-border bg-nav-admin-tint">
              <Shield size={11} className="text-nav-admin" />
              <span className="text-[9px] font-bold text-nav-admin tracking-wider uppercase">
                Admin
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => openWalkthrough("sheet")}
                className="w-9 h-9 rounded-full bg-white/[0.06] border border-nav-border text-nav-active-text hover:bg-white/[0.12] flex items-center justify-center cursor-pointer transition-colors"
                title="Admin Guide & Tour"
                aria-label="Open admin guide and tour"
              >
                <Compass size={16} />
              </button>
            )}
            {!isAdmin && (
              <button
                onClick={() => navigate("/home")}
                className="px-2.5 py-1.5 rounded-full bg-white/[0.06] border border-nav-border text-[11px] font-bold text-nav-active-text flex items-center gap-1 cursor-pointer active:scale-95"
                title="Player View"
              >
                <Eye size={13} />
                <span className="hidden sm:inline">Player View</span>
              </button>
            )}
            <button
              onClick={handleSignOut}
              className="w-9 h-9 rounded-full bg-white/[0.06] border border-nav-border text-[#EF4444] hover:bg-[#EF4444]/10 flex items-center justify-center cursor-pointer transition-colors"
              title="Logout"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>

        {/* Mobile Sub-Navigation Bar matching sleek pills */}
        <div
          data-tour="admin-nav"
          className="lg:hidden bg-nav-bg border-b border-nav-border px-3 py-2 overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-1.5 min-w-max">
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              const tourKey =
                item.path === "/admin/pitches"
                  ? "admin-nav-pitches"
                  : item.path === "/admin/payments"
                  ? "admin-nav-payments"
                  : item.path === "/admin/audit-logs"
                  ? "admin-nav-audit"
                  : undefined;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  data-tour={tourKey}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    active
                      ? "bg-nav-active-bg text-nav-active-text shadow-xs"
                      : "bg-white/[0.04] text-nav-text-muted hover:text-nav-text border border-nav-border"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto no-scrollbar scroll-smooth bg-app-base">
          <div className="w-full min-h-full max-w-7xl mx-auto pb-16 overflow-x-hidden p-4">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
