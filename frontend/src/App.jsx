import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Compass,
  MapPin,
  Search,
  Sparkles,
  Ticket,
} from "lucide-react";
import { apiRequest, getApiErrorMessage } from "./api";
import AuthPanel from "./components/AuthPanel";
import AdminDashboard from "./components/AdminDashboard";
import BookingsPanel from "./components/BookingsPanel";
import EventCard from "./components/EventCard";
import TopBar from "./components/TopBar";
import useCurrentTime from "./useCurrentTime";

const CURRENT_YEAR = new Date().getFullYear();

function readSession() {
  const token = sessionStorage.getItem("gatherly.token");
  const rawUser = sessionStorage.getItem("gatherly.user");
  if (!token || !rawUser) return null;

  try {
    return { token, user: JSON.parse(rawUser) };
  } catch {
    sessionStorage.removeItem("gatherly.token");
    sessionStorage.removeItem("gatherly.user");
    return null;
  }
}

function formatFilterDate(value, isEnd = false) {
  if (!value) return "";
  return `${value}T${isEnd ? "23:59:59" : "00:00:00"}Z`;
}

function App() {
  const now = useCurrentTime();
  const [session, setSession] = useState(readSession);
  const [view, setView] = useState("events");
  const [authError, setAuthError] = useState("");
  const [busyAuth, setBusyAuth] = useState(false);
  const [eventError, setEventError] = useState("");
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [searchForm, setSearchForm] = useState({
    search: "",
    venue: "",
    category: "",
    minPrice: "",
    maxPrice: "",
    startDate: "",
    endDate: "",
    sortBy: "startsAt",
    sortOrder: "asc",
  });
  const [filters, setFilters] = useState(searchForm);
  const [page, setPage] = useState(1);

  const token = session?.token;
  const user = session?.user;

  const handleSessionExpired = useCallback(() => {
    sessionStorage.removeItem("gatherly.token");
    sessionStorage.removeItem("gatherly.user");
    setSession(null);
    setView("auth");
    setEventError("");
    setAuthError("Your session expired. Please sign in again.");
  }, []);

  const showNotice = useCallback((message) => {
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: "9",
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
    });
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.venue.trim()) params.set("venue", filters.venue.trim());
    if (filters.category) params.set("category", filters.category);
    if (filters.minPrice) params.set("minPrice", filters.minPrice);
    if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
    if (filters.startDate) {
      params.set("startDate", formatFilterDate(filters.startDate));
    }
    if (filters.endDate) {
      params.set("endDate", formatFilterDate(filters.endDate, true));
    }
    return params.toString();
  }, [filters, page]);

  useEffect(() => {
    let active = true;

    apiRequest(`/events/search?${queryString}`)
      .then((data) => {
        if (!active) return;
        setEvents(data.events);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (!active) return;
        setEventError(getApiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });

    return () => {
      active = false;
    };
  }, [queryString, refreshKey]);

  async function submitAuth(mode, values) {
    setBusyAuth(true);
    setAuthError("");
    try {
      const data = await apiRequest(`/auth/${mode}`, {
        method: "POST",
        body: values,
      });
      const nextSession = { token: data.token, user: data.user };
      sessionStorage.setItem("gatherly.token", nextSession.token);
      sessionStorage.setItem("gatherly.user", JSON.stringify(nextSession.user));
      setSession(nextSession);
      setView("events");
      setNotice(mode === "register" ? "Your account is ready." : "Welcome back.");
    } catch (requestError) {
      setAuthError(getApiErrorMessage(requestError));
    } finally {
      setBusyAuth(false);
    }
  }

  function signOut() {
    sessionStorage.removeItem("gatherly.token");
    sessionStorage.removeItem("gatherly.user");
    setSession(null);
    setView("events");
    setNotice("You have signed out.");
  }

  async function bookEvent(event, requestBody) {
    if (!session) {
      setView("auth");
      setAuthError("");
      return;
    }

    setEventError("");
    try {
      const data = await apiRequest(`/events/${event.id}/book`, {
        method: "POST",
        token,
        body: requestBody,
      });
      setNotice(
        `${data.booking.tickets} ${data.booking.tickets === 1 ? "ticket" : "tickets"} booked for ${event.title}.`,
      );
      setLoadingEvents(true);
      setEventError("");
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      if (requestError.status === 401) handleSessionExpired();
      setEventError(getApiErrorMessage(requestError));
      setLoadingEvents(false);
    }
  }

  function applyFilters(event) {
    event.preventDefault();
    setLoadingEvents(true);
    setEventError("");
    setPage(1);
    setFilters(searchForm);
    setRefreshKey((current) => current + 1);
  }

  function resetFilters() {
    const cleared = {
      search: "",
      venue: "",
      category: "",
      minPrice: "",
      maxPrice: "",
      startDate: "",
      endDate: "",
      sortBy: "startsAt",
      sortOrder: "asc",
    };
    setSearchForm(cleared);
    setFilters(cleared);
    setLoadingEvents(true);
    setEventError("");
    setPage(1);
    setRefreshKey((current) => current + 1);
  }

  function changePage(nextPage) {
    setLoadingEvents(true);
    setEventError("");
    setPage(nextPage);
  }

  const filtered =
    filters.search ||
    filters.venue ||
    filters.category ||
    filters.minPrice ||
    filters.maxPrice ||
    filters.startDate ||
    filters.endDate;

  return (
    <div className="min-h-screen bg-[#f7f8f6] text-slate-800">
      <TopBar
        activeView={view}
        onNavigate={(nextView) => {
          setView(nextView);
          setEventError("");
        }}
        onSignIn={() => {
          setAuthError("");
          setView("auth");
        }}
        onSignOut={signOut}
        user={user}
      />

      {view === "auth" ? (
        <AuthPanel
          busy={busyAuth}
          error={authError}
          onBack={() => setView("events")}
          onSubmit={submitAuth}
        />
      ) : view === "bookings" && session ? (
        <BookingsPanel
          onNotice={showNotice}
          onSessionExpired={handleSessionExpired}
          token={token}
        />
      ) : view === "admin" && user?.role === "admin" ? (
        <AdminDashboard
          onNotice={showNotice}
          onSessionExpired={handleSessionExpired}
          token={token}
        />
      ) : (
        <main>
          <section className="mx-auto max-w-7xl px-5 pb-8 pt-8 sm:px-8 sm:pt-12">
            <div className="relative overflow-hidden rounded-[2rem] bg-[#163d36] px-6 py-10 text-white sm:px-10 sm:py-14 lg:px-14 lg:py-16">
              <div className="absolute -right-20 -top-32 size-[27rem] rounded-full border border-white/[0.08]" />
              <div className="absolute -right-2 -top-16 size-[20rem] rounded-full border border-white/[0.08]" />
              <div className="absolute -bottom-48 right-1/4 size-[28rem] rounded-full bg-[#c8f16b]/[0.08] blur-3xl" />
              <div className="relative grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
                <div className="max-w-2xl">
                  <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#d3ee9c]">
                    <Sparkles size={14} />
                    Make a date with something different
                  </p>
                  <h1 className="max-w-xl text-5xl font-black leading-[0.98] tracking-[-0.075em] sm:text-6xl lg:text-7xl">
                    Find your
                    <span className="block text-[#c8f16b]">next moment.</span>
                  </h1>
                  <p className="mt-6 max-w-lg text-sm leading-7 text-white/70 sm:text-base">
                    From front-row nights to ideas that move you. Discover
                    experiences worth stepping out for.
                  </p>
                  <button
                    className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#c8f16b] px-5 py-3.5 text-sm font-black text-[#163d36] transition hover:-translate-y-0.5 hover:bg-[#d7f694]"
                    onClick={() =>
                      document
                        .getElementById("event-list")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                    type="button"
                  >
                    Explore events
                    <ArrowDownRight size={17} />
                  </button>
                </div>

                <div className="relative mx-auto hidden h-[310px] w-full max-w-[470px] lg:block">
                  <div className="absolute left-5 top-6 h-[245px] w-[190px] rotate-[-8deg] rounded-[1.8rem] border border-white/20 bg-gradient-to-br from-[#d6a181] via-[#d7b092] to-[#ece2cc] p-4 shadow-2xl shadow-black/20">
                    <div className="flex h-full flex-col justify-between rounded-[1.2rem] border border-white/45 bg-[#443b34]/10 p-4 backdrop-blur-sm">
                      <span className="w-fit rounded-full bg-white/80 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-[#493a33]">
                        Live music
                      </span>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-white/85">
                          An evening out
                        </p>
                        <p className="mt-1 text-2xl font-black leading-none tracking-tight text-white">
                          All the
                          <br />
                          good noise.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="absolute right-8 top-2 h-[255px] w-[205px] rotate-[7deg] rounded-[1.8rem] border border-white/20 bg-gradient-to-br from-[#b8cdbb] via-[#e1e7d4] to-[#ecdfc8] p-4 shadow-2xl shadow-black/25">
                    <div className="flex h-full flex-col justify-between rounded-[1.2rem] border border-white/60 bg-white/15 p-4">
                      <span className="w-fit rounded-full bg-[#163d36]/90 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-[#d8eea3]">
                        Ideas & people
                      </span>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#496655]">
                          Gather together
                        </p>
                        <p className="mt-1 text-2xl font-black leading-none tracking-tight text-[#163d36]">
                          A little
                          <br />
                          perspective.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="absolute bottom-1 left-24 flex items-center gap-3 rounded-2xl border border-white/70 bg-white px-4 py-3 text-[#163d36] shadow-xl">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#c8f16b]">
                      <Ticket size={19} />
                    </span>
                    <span>
                      <span className="block text-xs font-black">Your plans, sorted.</span>
                      <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                        Good things are happening
                      </span>
                    </span>
                  </div>
                  <span className="absolute right-2 top-[158px] grid size-12 place-items-center rounded-2xl bg-[#e98c6d] text-white shadow-lg">
                    <Compass size={23} />
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section
            className="mx-auto max-w-7xl px-5 pb-20 pt-7 sm:px-8"
            id="event-list"
          >
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="mb-2 text-xs font-black uppercase tracking-[0.19em] text-[#78913c]">
                  Curated for your calendar
                </p>
                <h2 className="text-3xl font-black tracking-[-0.06em] text-[#163d36] sm:text-4xl">
                  What&apos;s happening
                </h2>
              </div>
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <MapPin size={14} />
                Upcoming experiences
              </p>
            </div>

            <form
              className="mb-8 rounded-[1.5rem] border border-slate-200/80 bg-white p-4 shadow-[0_12px_42px_-35px_rgba(16,54,46,0.45)] sm:p-5"
              onSubmit={applyFilters}
            >
              <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr_auto]">
                <label className="relative block">
                  <span className="sr-only">Search events</span>
                  <Search
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#78913c]"
                    size={18}
                  />
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-[#fbfcfa] py-3.5 pl-11 pr-4 text-sm font-semibold text-slate-700 outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-[#527c55] focus:ring-4 focus:ring-[#527c55]/10"
                    onChange={(change) =>
                      setSearchForm((current) => ({
                        ...current,
                        search: change.target.value,
                      }))
                    }
                    placeholder="Search events, ideas, artists..."
                    value={searchForm.search}
                  />
                </label>
                <label className="relative block">
                  <span className="sr-only">Search venue</span>
                  <MapPin
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#78913c]"
                    size={17}
                  />
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-[#fbfcfa] py-3.5 pl-11 pr-4 text-sm font-semibold text-slate-700 outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-[#527c55] focus:ring-4 focus:ring-[#527c55]/10"
                    onChange={(change) =>
                      setSearchForm((current) => ({
                        ...current,
                        venue: change.target.value,
                      }))
                    }
                    placeholder="Venue or city"
                    value={searchForm.venue}
                  />
                </label>
                <button
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#163d36] px-6 py-3 text-sm font-black text-white transition hover:bg-[#20574c]"
                  type="submit"
                >
                  Find events
                  <ArrowRight size={16} />
                </button>
              </div>
              <details className="group mt-3">
                <summary className="flex cursor-pointer list-none items-center gap-2 py-2 text-xs font-black text-[#52735c]">
                  <span>More filters</span>
                  <span className="text-slate-300 transition group-open:rotate-90">›</span>
                </summary>
                <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Category
                    </span>
                    <input
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                      onChange={(change) =>
                        setSearchForm((current) => ({
                          ...current,
                          category: change.target.value,
                        }))
                      }
                      placeholder="Any category"
                      value={searchForm.category}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      From date
                    </span>
                    <input
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                      onChange={(change) =>
                        setSearchForm((current) => ({
                          ...current,
                          startDate: change.target.value,
                        }))
                      }
                      type="date"
                      value={searchForm.startDate}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      To date
                    </span>
                    <input
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                      onChange={(change) =>
                        setSearchForm((current) => ({
                          ...current,
                          endDate: change.target.value,
                        }))
                      }
                      type="date"
                      value={searchForm.endDate}
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Min price
                      </span>
                      <input
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                        min="0"
                        onChange={(change) =>
                          setSearchForm((current) => ({
                            ...current,
                            minPrice: change.target.value,
                          }))
                        }
                        placeholder="$"
                        step="0.01"
                        type="number"
                        value={searchForm.minPrice}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Max price
                      </span>
                      <input
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                        min="0"
                        onChange={(change) =>
                          setSearchForm((current) => ({
                            ...current,
                            maxPrice: change.target.value,
                          }))
                        }
                        placeholder="$"
                        step="0.01"
                        type="number"
                        value={searchForm.maxPrice}
                      />
                    </label>
                  </div>
                  <label className="block sm:col-span-2 lg:col-span-1">
                    <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Sort by
                    </span>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                      onChange={(change) =>
                        setSearchForm((current) => ({
                          ...current,
                          sortBy: change.target.value,
                        }))
                      }
                      value={searchForm.sortBy}
                    >
                      <option value="startsAt">Soonest</option>
                      <option value="price">Price</option>
                      <option value="title">Name</option>
                      <option value="createdAt">Recently added</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2 lg:col-span-1">
                    <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Order
                    </span>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#527c55]"
                      onChange={(change) =>
                        setSearchForm((current) => ({
                          ...current,
                          sortOrder: change.target.value,
                        }))
                      }
                      value={searchForm.sortOrder}
                    >
                      <option value="asc">Ascending</option>
                      <option value="desc">Descending</option>
                    </select>
                  </label>
                  {filtered && (
                    <div className="flex items-end sm:col-span-2 lg:col-span-2">
                      <button
                        className="text-xs font-black text-slate-400 underline decoration-slate-300 underline-offset-4 hover:text-[#163d36]"
                        onClick={resetFilters}
                        type="button"
                      >
                        Clear all filters
                      </button>
                    </div>
                  )}
                </div>
              </details>
            </form>

            {eventError && (
              <div
                className="mb-6 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
                role="alert"
              >
                <CircleAlert size={17} />
                {eventError}
                <button
                  className="ml-auto text-xs font-black underline"
                  onClick={() => setRefreshKey((current) => current + 1)}
                  type="button"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-400">
                {pagination
                  ? `${pagination.total} ${pagination.total === 1 ? "experience" : "experiences"} to explore`
                  : "Find your next experience"}
              </p>
              {filtered && (
                <button
                  className="text-xs font-black text-[#52735c] hover:underline"
                  onClick={resetFilters}
                  type="button"
                >
                  Reset filters
                </button>
              )}
            </div>

            {loadingEvents ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div className="h-[460px] animate-pulse rounded-[1.65rem] bg-slate-200/70" key={item} />
                ))}
              </div>
            ) : events.length === 0 ? (
              <section className="rounded-[2rem] border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center">
                <span className="mx-auto mb-5 grid size-16 place-items-center rounded-3xl bg-[#eaf1e4] text-[#517052]">
                  <CalendarDays size={28} />
                </span>
                <h3 className="text-2xl font-black tracking-tight text-slate-800">
                  No events match just yet
                </h3>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                  Try broadening your search or clearing a filter. There&apos;s
                  always something around the corner.
                </p>
                {filtered && (
                  <button
                    className="mt-5 rounded-xl bg-[#163d36] px-4 py-3 text-xs font-black text-white"
                    onClick={resetFilters}
                    type="button"
                  >
                    Clear filters
                  </button>
                )}
              </section>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {events.map((event) => (
                  <EventCard
                    event={event}
                    key={event.id}
                    now={now}
                    onBook={bookEvent}
                    onSignIn={() => {
                      setAuthError("");
                      setView("auth");
                    }}
                    signedIn={Boolean(session)}
                  />
                ))}
              </div>
            )}

            {pagination && pagination.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-3">
                <button
                  aria-label="Previous page"
                  className="grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={!pagination.hasPreviousPage || loadingEvents}
                  onClick={() => changePage(Math.max(1, page - 1))}
                  type="button"
                >
                  <ChevronLeft size={17} />
                </button>
                <span className="text-xs font-black text-slate-500">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  aria-label="Next page"
                  className="grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={!pagination.hasNextPage || loadingEvents}
                  onClick={() =>
                    changePage(Math.min(pagination.totalPages, page + 1))
                  }
                  type="button"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </section>
        </main>
      )}

      {notice && (
        <div
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#163d36] px-5 py-3 text-sm font-bold text-white shadow-2xl shadow-[#163d36]/30"
          role="status"
        >
          <Sparkles size={15} className="text-[#c8f16b]" />
          {notice}
        </div>
      )}

      <footer className="border-t border-slate-200 bg-white/50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs font-semibold text-slate-400 sm:px-8">
          <span>© {CURRENT_YEAR} Gatherly · Make room for a good time.</span>
          <span className="inline-flex items-center gap-1.5">
            Built for real-world moments
            <Sparkles size={13} className="text-[#78913c]" />
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
