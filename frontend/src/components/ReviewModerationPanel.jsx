import { useCallback, useEffect, useState } from "react";
import { CircleAlert, MessageSquareText, RefreshCw, Star } from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";

export default function ReviewModerationPanel({
  token,
  onSessionExpired,
  onNotice,
}) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const fetchReviews = useCallback(
    () =>
      Promise.all([
        apiRequest("/admin/reviews?status=published&limit=50", { token }),
        apiRequest("/admin/reviews?status=hidden&limit=50", { token }),
      ]),
    [token],
  );

  const reload = useCallback(async () => {
    const [published, hidden] = await fetchReviews();
    setError("");
    setReviews([...published.reviews, ...hidden.reviews]);
  }, [fetchReviews]);

  useEffect(() => {
    let active = true;
    fetchReviews()
      .then(([published, hidden]) => {
        if (!active) return;
        setError("");
        setReviews([...published.reviews, ...hidden.reviews]);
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
  }, [fetchReviews, onSessionExpired]);

  async function moderate(review, status) {
    setBusy(review.id);
    setError("");
    try {
      await apiRequest(`/admin/reviews/${review.id}/moderation`, {
        method: "PATCH",
        token,
        body: { status },
      });
      onNotice(`Review ${status}.`);
      await reload();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
          <MessageSquareText className="text-[#6366f1]" size={19} />
          Review moderation
        </h2>
        <button
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600"
          onClick={reload}
          type="button"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>
      {error && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
          <CircleAlert size={16} />
          {error}
        </p>
      )}
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" aria-busy="true" />
      ) : reviews.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No reviews to moderate.</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <article className="rounded-2xl border border-slate-200 p-4" key={review.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1 text-sm font-black text-slate-800">
                    <Star className="fill-amber-400 text-amber-400" size={15} />
                    {review.rating}/5
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] uppercase text-slate-500">
                      {review.status}
                    </span>
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {review.comment || "No written feedback."}
                  </p>
                  <p className="mt-2 text-[11px] font-semibold text-slate-400">
                    Event {review.eventId} · User {review.userId}
                  </p>
                </div>
                <button
                  className={`rounded-lg px-3 py-2 text-xs font-black disabled:opacity-50 ${
                    review.status === "published"
                      ? "border border-rose-200 text-rose-700"
                      : "bg-emerald-700 text-white"
                  }`}
                  disabled={busy !== ""}
                  onClick={() =>
                    moderate(
                      review,
                      review.status === "published" ? "hidden" : "published",
                    )
                  }
                  type="button"
                >
                  {review.status === "published" ? "Hide review" : "Restore review"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
