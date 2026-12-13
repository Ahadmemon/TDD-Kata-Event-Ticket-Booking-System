import { useCallback, useEffect, useState } from "react";
import { Bell, Check, CircleAlert, Inbox, RefreshCw, Trash2 } from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";
import { Button } from "./ui/button";

export default function NotificationsPanel({
  token,
  onSessionExpired,
  onUnreadCount,
}) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const fetchNotifications = useCallback(
    () => apiRequest("/notifications/me", { token }),
    [token],
  );

  const loadNotifications = useCallback(async () => {
    const data = await fetchNotifications();
    setError("");
    setNotifications(data.notifications);
    onUnreadCount(data.unreadCount);
  }, [fetchNotifications, onUnreadCount]);

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((data) => {
        if (!active) return;
        setError("");
        setNotifications(data.notifications);
        onUnreadCount(data.unreadCount);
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
  }, [fetchNotifications, onSessionExpired, onUnreadCount]);

  async function markRead(notificationId) {
    setBusy(notificationId);
    setError("");
    try {
      const result = await apiRequest(`/notifications/${notificationId}/read`, {
        method: "PATCH",
        token,
      });
      setNotifications((current) =>
        current.map((item) =>
          item.id === notificationId ? { ...item, readAt: result.readAt } : item,
        ),
      );
      onUnreadCount((current) => Math.max(0, current - 1));
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  async function markAllRead() {
    setBusy("all");
    setError("");
    try {
      await apiRequest("/notifications/me/read-all", {
        method: "PATCH",
        token,
      });
      setNotifications((current) =>
        current.map((item) =>
          item.readAt ? item : { ...item, readAt: new Date().toISOString() },
        ),
      );
      onUnreadCount(0);
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  async function deleteNotification(notificationId) {
    const notification = notifications.find((item) => item.id === notificationId);
    setBusy(notificationId);
    setError("");
    try {
      await apiRequest(`/notifications/${notificationId}`, {
        method: "DELETE",
        token,
      });
      setNotifications((current) =>
        current.filter((item) => item.id !== notificationId),
      );
      if (!notification?.readAt) {
        onUnreadCount((current) => Math.max(0, current - 1));
      }
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  async function deleteAllNotifications() {
    setBusy("delete-all");
    setError("");
    try {
      await apiRequest("/notifications/me", { method: "DELETE", token });
      setNotifications([]);
      onUnreadCount(0);
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  const unreadCount = notifications.filter((item) => !item.readAt).length;

  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
            Stay in the loop
          </p>
          <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738]">
            Notifications
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {unreadCount} unread
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={busy !== ""}
            onClick={loadNotifications}
            type="button"
          >
            <RefreshCw size={15} />
            Refresh
          </Button>
          <Button
            disabled={busy !== "" || unreadCount === 0}
            onClick={markAllRead}
            type="button"
          >
            <Check size={15} />
            Mark all read
          </Button>
          <Button
            variant="outline"
            className="text-rose-700 hover:text-rose-800"
            disabled={busy !== "" || notifications.length === 0}
            onClick={deleteAllNotifications}
            type="button"
          >
            <Trash2 size={15} />
            Delete all
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
          <CircleAlert size={17} />
          {error}
          <button className="ml-auto font-black underline" onClick={loadNotifications} type="button">
            Retry
          </button>
        </div>
      )}
      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((item) => (
            <div className="h-24 animate-pulse rounded-2xl bg-slate-200" key={item} />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Inbox className="mx-auto text-[#7c3aed]" size={32} />
          <h2 className="mt-4 text-xl font-black text-slate-800">You&apos;re all caught up</h2>
          <p className="mt-2 text-sm text-slate-500">Important event and booking updates will appear here.</p>
        </section>
      ) : (
        <div className="space-y-3">
          {notifications.map((notification) => (
            <article
              className={`flex items-start gap-4 rounded-2xl border p-5 ${
                notification.readAt
                  ? "border-slate-200 bg-white"
                  : "border-[#cfe0c8] bg-[#f4f8ef]"
              }`}
              key={notification.id}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-[#6366f1]">
                <Bell size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-black text-slate-800">{notification.title}</h2>
                  {!notification.readAt && (
                    <span className="rounded-full bg-[#dff0cd] px-2 py-0.5 text-[10px] font-black uppercase text-[#4f46e5]">
                      New
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm leading-6 text-slate-600">{notification.message}</p>
                <p className="mt-2 text-xs font-semibold text-slate-400">
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(notification.createdAt))}
                  {notification.emailStatus === "failed" && (
                    <span className="ml-2 text-rose-600">Email delivery failed</span>
                  )}
                </p>
              </div>
              {!notification.readAt && (
                <button
                  aria-label={`Mark ${notification.title} as read`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-[#171738] disabled:opacity-50"
                  disabled={busy !== ""}
                  onClick={() => markRead(notification.id)}
                  type="button"
                >
                  <Check size={17} />
                </button>
              )}
              <button
                aria-label={`Delete ${notification.title}`}
                className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-rose-700 disabled:opacity-50"
                disabled={busy !== ""}
                onClick={() => deleteNotification(notification.id)}
                type="button"
              >
                <Trash2 size={17} />
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
