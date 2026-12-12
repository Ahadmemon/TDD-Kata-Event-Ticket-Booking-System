import {
  ArrowUpRight,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Ticket,
} from "lucide-react";

export default function TopBar({
  user,
  activeView,
  onNavigate,
  onSignIn,
  onSignOut,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#f7f8f6]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
        <button
          className="flex items-center gap-3 text-left"
          onClick={() => onNavigate("events")}
          type="button"
          aria-label="Go to events"
        >
          <span className="grid size-10 place-items-center rounded-2xl bg-[#163d36] text-[#c8f16b] shadow-sm">
            <Ticket size={21} strokeWidth={2.2} />
          </span>
          <span>
            <span className="block text-lg font-black tracking-tight text-[#163d36]">
              Gatherly
            </span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
              Find your moment
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          <button
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeView === "events"
                ? "bg-white text-[#163d36] shadow-sm"
                : "text-slate-500 hover:bg-white/70 hover:text-[#163d36]"
            }`}
            onClick={() => onNavigate("events")}
            type="button"
          >
            Discover
          </button>
          {user && (
            <button
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                activeView === "bookings"
                  ? "bg-white text-[#163d36] shadow-sm"
                  : "text-slate-500 hover:bg-white/70 hover:text-[#163d36]"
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
                  ? "bg-white text-[#163d36] shadow-sm"
                  : "text-slate-500 hover:bg-white/70 hover:text-[#163d36]"
              }`}
              onClick={() => onNavigate("admin")}
              type="button"
            >
              Event studio
            </button>
          )}
        </nav>

        <div className="flex items-center gap-3">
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
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-[#163d36] hover:text-[#163d36]"
                onClick={onSignOut}
                type="button"
              >
                <LogOut size={15} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <button
              className="inline-flex items-center gap-2 rounded-full bg-[#163d36] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#163d36]/10 transition hover:-translate-y-0.5 hover:bg-[#20574c]"
              onClick={onSignIn}
              type="button"
            >
              Sign in
              <ArrowUpRight size={16} />
            </button>
          )}
          <div className="flex items-center gap-2 pl-1 md:hidden">
            <button
              className="grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-[#163d36]"
              onClick={() => onNavigate("events")}
              type="button"
              aria-label="Discover events"
            >
              <CalendarDays size={17} />
            </button>
            {user && (
              <button
                className="grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-[#163d36]"
                onClick={() => onNavigate("bookings")}
                type="button"
                aria-label="My tickets"
              >
                <Ticket size={17} />
              </button>
            )}
            {user?.role === "admin" && (
              <button
                className="grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-[#163d36]"
                onClick={() => onNavigate("admin")}
                type="button"
                aria-label="Event studio"
              >
                <LayoutDashboard size={17} />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
