import { useCallback, useEffect, useState } from "react";
import { MessageSquareText, Star } from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";

export default function ReviewPanel({ eventId, token, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchReviews = useCallback(
    () =>
      Promise.all([
        apiRequest(`/events/${eventId}/reviews`),
        apiRequest(`/events/${eventId}/reviews/me`, { token }),
      ]),
    [eventId, token],
  );

  const loadReviews = useCallback(async () => {
    const [result, ownReview] = await fetchReviews();
    setData(result);
    if (ownReview.review) {
      setRating(String(ownReview.review.rating));
      setComment(ownReview.review.comment);
    }
  }, [fetchReviews]);

  useEffect(() => {
    let active = true;
    fetchReviews()
      .then(([result, ownReview]) => {
        if (!active) return;
        setData(result);
        if (ownReview.review) {
          setRating(String(ownReview.review.rating));
          setComment(ownReview.review.comment);
        }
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
  }, [fetchReviews, onSessionExpired]);

  async function submitReview(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/events/${eventId}/reviews/me`, {
        method: "PUT",
        token,
        body: { rating: Number(rating), comment },
      });
      await loadReviews();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e0e7ff] bg-[#f8fafc] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-black text-slate-800">
            <MessageSquareText className="text-[#6366f1]" size={17} />
            Event reviews
          </h3>
          {!loading && data && (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-600">
              <Star className="fill-amber-400 text-amber-400" size={15} />
              {data.summary.averageRating.toFixed(1)} · {data.summary.total}{" "}
              {data.summary.total === 1 ? "review" : "reviews"}
            </p>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <div className="mt-4 h-16 animate-pulse rounded-xl bg-slate-200" />
      ) : (
        <>
          {data?.reviews?.length > 0 && (
            <ul className="mt-4 space-y-3">
              {data.reviews.map((review) => (
                <li className="rounded-xl border border-slate-200 bg-white p-3" key={review.id}>
                  <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        className={
                          index < review.rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300"
                        }
                        key={index}
                        size={13}
                      />
                    ))}
                  </div>
                  {review.comment && (
                    <p className="mt-2 text-sm leading-6 text-slate-600">{review.comment}</p>
                  )}
                  <time className="mt-2 block text-[11px] font-semibold text-slate-400" dateTime={review.createdAt}>
                    {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(review.createdAt))}
                  </time>
                </li>
              ))}
            </ul>
          )}
          <form className="mt-4 grid gap-3 sm:grid-cols-[150px_1fr_auto]" onSubmit={submitReview}>
            <label className="text-xs font-bold text-slate-500">
              Your rating
              <select
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700"
                onChange={(event) => setRating(event.target.value)}
                value={rating}
              >
                {[5, 4, 3, 2, 1].map((score) => (
                  <option key={score} value={score}>
                    {score} {score === 1 ? "star" : "stars"}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-500">
              Your feedback
              <textarea
                className="mt-1.5 min-h-11 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700"
                maxLength={2000}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Share what you thought (optional)"
                value={comment}
              />
            </label>
            <button
              className="self-end rounded-lg bg-[#171738] px-4 py-2.5 text-xs font-black text-white disabled:opacity-50"
              disabled={busy}
              type="submit"
            >
              {busy ? "Saving..." : "Save review"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
