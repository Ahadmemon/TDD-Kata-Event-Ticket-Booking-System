import { useCallback, useEffect, useState } from "react";
import { CircleAlert, RefreshCw, Shield, UserRound, UsersRound } from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";

function formatLogin(value) {
  if (!value) return "Never signed in";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function AdminUsersPanel({ token, onNotice, onSessionExpired, onBack }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [newUser, setNewUser] = useState({ name: "", email: "" });
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [setupWarning, setSetupWarning] = useState("");

  const fetchUsers = useCallback(async (page = 1) => {
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (query) params.set("search", query);
    return apiRequest(`/admin/users?${params}`, { token });
  }, [query, token]);

  const loadUsers = useCallback(async (page = 1) => {
    const result = await fetchUsers(page);
    setUsers(result.users);
    setPagination(result.pagination);
  }, [fetchUsers]);

  useEffect(() => {
    let active = true;
    fetchUsers()
      .then((result) => {
        if (!active) return;
        setUsers(result.users);
        setPagination(result.pagination);
        setError("");
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401) onSessionExpired();
        setError(getApiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchUsers, onSessionExpired]);

  async function updateStatus(user) {
    const status = ["suspended", "deleted"].includes(user.status) ? "active" : "suspended";
    setBusyId(user.id);
    setError("");
    try {
      const result = await apiRequest(`/admin/users/${user.id}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      setUsers((current) =>
        current.map((item) => item.id === user.id ? result.user : item),
      );
      onNotice(status === "active" ? "User activated." : "User suspended.");
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyId("");
    }
  }

  async function removeUser(user) {
    if (!window.confirm(`Remove ${user.name}'s account? Booking history will be retained.`)) return;
    setBusyId(user.id);
    setError("");
    try {
      const result = await apiRequest(`/admin/users/${user.id}`, {
        method: "DELETE",
        token,
      });
      setUsers((current) =>
        current.map((item) => item.id === user.id ? result.user : item),
      );
      onNotice("Client account removed. Booking records were retained.");
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyId("");
    }
  }

  async function createUser(event) {
    event.preventDefault();
    setCreating(true);
    setError("");
    setSetupWarning("");
    try {
      await apiRequest("/admin/users", {
        method: "POST",
        token,
        body: newUser,
      });
      setNewUser({ name: "", email: "" });
      onNotice("Account created. A secure setup link was emailed to the user.");
      setLoading(true);
      await loadUsers();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      if ([502, 503].includes(requestError.status)) {
        const email = newUser.email.trim().toLowerCase();
        const params = new URLSearchParams({
          page: "1",
          limit: "20",
          search: email,
        });
        setLoading(true);
        try {
          const result = await apiRequest(`/admin/users?${params}`, { token });
          setUsers(result.users);
          setPagination(result.pagination);
          setSearch(email);
          setQuery(email);
          setSetupWarning(getApiErrorMessage(requestError));
        } catch (refreshError) {
          if (refreshError.status === 401) onSessionExpired();
          setError(getApiErrorMessage(refreshError));
        } finally {
          setLoading(false);
        }
      } else {
        setError(getApiErrorMessage(requestError));
      }
    } finally {
      setCreating(false);
      setLoading(false);
    }
  }

  async function resendSetup(user) {
    setBusyId(user.id);
    setError("");
    try {
      await apiRequest(`/admin/users/${user.id}/setup-email`, {
        method: "POST",
        token,
      });
      onNotice("Account setup email sent.");
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyId("");
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    setQuery(search.trim());
    setSetupWarning("");
    setLoading(true);
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
            Account administration
          </p>
          <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738]">
            Users
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Suspend or restore client access. The primary admin account cannot be changed here.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600"
            onClick={onBack}
            type="button"
          >
            Back to events
          </button>
          <button
            aria-label="Refresh users"
            className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600"
            onClick={() => {
              setLoading(true);
              loadUsers().catch((requestError) => setError(getApiErrorMessage(requestError)))
                .finally(() => setLoading(false));
            }}
            type="button"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      <form className="mb-5 flex flex-col gap-2 sm:flex-row" onSubmit={submitSearch}>
        <input
          aria-label="Search users by name or email"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#6366f1]"
          maxLength={120}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name or email"
          value={search}
        />
        <button className="rounded-xl bg-[#171738] px-5 py-3 text-sm font-black text-white" type="submit">
          Search
        </button>
      </form>

      <form className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-[1fr_1fr_auto]" onSubmit={createUser}>
        <input
          aria-label="New user's name"
          className="min-w-0 rounded-xl border border-slate-200 px-4 py-3 text-sm"
          maxLength={100}
          onChange={(event) => setNewUser((current) => ({ ...current, name: event.target.value }))}
          placeholder="Full name"
          required
          value={newUser.name}
        />
        <input
          aria-label="New user's email"
          autoComplete="email"
          className="min-w-0 rounded-xl border border-slate-200 px-4 py-3 text-sm"
          maxLength={254}
          onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))}
          placeholder="Email address"
          required
          type="email"
          value={newUser.email}
        />
        <button className="rounded-xl bg-[#171738] px-5 py-3 text-sm font-black text-white disabled:opacity-50" disabled={creating} type="submit">
          {creating ? "Creating..." : "Create client account"}
        </button>
      </form>

      {error && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
          <CircleAlert size={17} />
          {error}
        </p>
      )}
      {setupWarning && (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800" role="status">
          {setupWarning} The pending account is listed below so you can resend its setup email.
        </p>
      )}
      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((item) => <div className="h-24 animate-pulse rounded-2xl bg-slate-200" key={item} />)}
        </div>
      ) : users.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <UsersRound className="mx-auto text-[#6366f1]" size={30} />
          <h2 className="mt-4 text-xl font-black text-slate-800">No users found</h2>
        </section>
      ) : (
        <div className="space-y-3">
          {users.map((user) => (
            <article className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5" key={user.id}>
              <div className="flex min-w-0 items-center gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eef2ff] text-[#6366f1]">
                  {user.role === "admin" ? <Shield size={19} /> : <UserRound size={19} />}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-black text-slate-800">{user.name}</h2>
                  <p className="truncate text-sm text-slate-500">{user.email}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {user.role === "admin" ? "Administrator" : "Client"} · Last login: {formatLogin(user.lastLoginAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ${
                  user.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                }`}>
                  {user.status}
                </span>
                {user.role !== "admin" && user.status !== "pending" && (
                  <button
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50"
                    disabled={busyId !== ""}
                    onClick={() => updateStatus(user)}
                    type="button"
                  >
                    {busyId === user.id
                      ? "Saving..."
                      : user.status === "active"
                        ? "Suspend"
                        : user.status === "deleted"
                          ? "Restore"
                          : "Activate"}
                  </button>
                )}
                {user.role !== "admin" && user.status === "pending" && (
                  <button
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50"
                    disabled={busyId !== ""}
                    onClick={() => resendSetup(user)}
                    type="button"
                  >
                    {busyId === user.id ? "Sending..." : "Resend setup"}
                  </button>
                )}
                {user.role !== "admin" && user.status !== "deleted" && (
                  <button
                    className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"
                    disabled={busyId !== ""}
                    onClick={() => removeUser(user)}
                    type="button"
                  >
                    Remove
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4 text-sm font-bold text-slate-500">
          <button
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40"
            disabled={!pagination.hasPreviousPage || loading}
            onClick={() => {
              setLoading(true);
              loadUsers(pagination.page - 1).catch((requestError) => setError(getApiErrorMessage(requestError)))
                .finally(() => setLoading(false));
            }}
            type="button"
          >
            Previous
          </button>
          Page {pagination.page} of {pagination.totalPages}
          <button
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40"
            disabled={!pagination.hasNextPage || loading}
            onClick={() => {
              setLoading(true);
              loadUsers(pagination.page + 1).catch((requestError) => setError(getApiErrorMessage(requestError)))
                .finally(() => setLoading(false));
            }}
            type="button"
          >
            Next
          </button>
        </div>
      )}
    </main>
  );
}
