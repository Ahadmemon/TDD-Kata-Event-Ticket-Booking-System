import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Ticket,
  UserRound,
  Sun,
} from "lucide-react";

export default function TopBar({
  user,
  activeView,
  onNavigate,
  onSignIn,
  onSignOut,
  unreadCount = 0,
  theme = "light",
  onToggleTheme,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#f8fafc]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-3 py-3 sm:px-8 sm:py-4">
        <button
          className="flex items-center gap-2 text-left sm:gap-3"
          onClick={() => onNavigate("events")}
          type="button"
          aria-label="Go to events"
        >
          <span className="grid size-10 place-items-center rounded-2xl bg-[#171738] text-[#fbbf24] shadow-sm">
            <Ticket size={21} strokeWidth={2.2} />
          </span>
          <span>
            <span className="block text-lg font-black tracking-tight text-[#171738]">
              Gatherly
            </span>
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 sm:block">
              Find your moment
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          <button
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeView === "events"
                ? "bg-white text-[#171738] shadow-sm"
                : "text-slate-500 hover:bg-white/70 hover:text-[#171738]"
            }`}
            onClick={() => onNavigate("events")}
            type="button"
          >
            Discover
          </button>
          {user && (
            <button
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                activeView === "profile"
                  ? "bg-white text-[#171738] shadow-sm"
                  : "text-slate-500 hover:bg-white/70 hover:text-[#171738]"
              }`}
              onClick={() => onNavigate("profile")}
              type="button"
            >
              Profile
            </button>
          )}
          {user && (
            <button
              className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${
                activeView === "notifications"
                  ? "bg-white text-[#171738] shadow-sm"
                  : "text-slate-500 hover:bg-white/70 hover:text-[#171738]"
              }`}
              onClick={() => onNavigate("notifications")}
              type="button"
            >
              Notifications
              {unreadCount > 0 && (
                <span className="ml-1 rounded-full bg-[#fbbf24] px-1.5 py-0.5 text-[10px] font-black text-[#171738]">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          )}
          {user && activeView !== "admin" && (
            <button
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                activeView === "bookings"
                  ? "bg-white text-[#171738] shadow-sm"
                  : "text-slate-500 hover:bg-white/70 hover:text-[#171738]"
              }`}
              onClick={() => onNavigate("bookings")}
              type="button"
            >
              My tickets
            </button>
          )}
          {user?.role === "admin" && (
            <button
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                activeView === "admin"
                  ? "bg-white text-[#171738] shadow-sm"
                  : "text-slate-500 hover:bg-white/70 hover:text-[#171738]"
              }`}
              onClick={() => onNavigate("admin")}
              type="button"
            >
              Event studio
            </button>
          )}
        </nav>

        <div className="flex items-center gap-1 sm:gap-3">
          {user ? (
            <>
              <div className="hidden text-right sm:block">
                <p className="max-w-36 truncate text-sm font-bold text-slate-800">
                  {user.name}
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {user.role}
                </p>
              </div>
              <button
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-[#171738] hover:text-[#171738]"
                onClick={onSignOut}
                type="button"
              >
                <LogOut size={15} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <button
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#171738] px-3 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#171738]/10 transition hover:-translate-y-0.5 hover:bg-[#3836a8] sm:px-5 sm:py-3"
              onClick={onSignIn}
              type="button"
            >
              Sign in
              <ArrowUpRight size={16} />
            </button>
          )}
          <button
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-[#171738] transition hover:border-[#6366f1]"
            onClick={onToggleTheme}
            type="button"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <details className="relative md:hidden">
            <summary
              aria-label="Open navigation menu"
              className="grid size-10 cursor-pointer list-none place-items-center rounded-full border border-slate-200 bg-white text-[#171738]"
            >
              <Menu size={18} />
            </summary>
            <nav
              aria-label="Mobile navigation"
              className="absolute right-0 top-12 z-40 grid min-w-48 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
            >
              {[
                ["Discover", "events", CalendarDays],
                ...(user && activeView !== "admin"
                  ? [["My tickets", "bookings", Ticket]]
                  : []),
                ...(user ? [["Profile", "profile", UserRound]] : []),
                ...(user
                  ? [["Notifications", "notifications", Bell]]
                  : []),
                ...(user?.role === "admin"
                  ? [["Event studio", "admin", LayoutDashboard]]
                  : []),
              ].map(([label, target, Icon]) => (
                <button
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-slate-600 hover:bg-[#eef2ff] hover:text-[#171738]"
                  key={target}
                  onClick={() => onNavigate(target)}
                  type="button"
                >
                  <Icon size={16} />
                  {label}
                  {target === "notifications" && unreadCount > 0 && (
                    <span className="ml-auto rounded-full bg-rose-500 px-2 py-0.5 text-[10px] text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
