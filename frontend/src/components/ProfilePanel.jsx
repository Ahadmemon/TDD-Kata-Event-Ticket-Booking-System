import { useCallback, useEffect, useState } from "react";
import {
  CircleAlert,
  ImagePlus,
  KeyRound,
  LoaderCircle,
  Trash2,
  UserRound,
} from "lucide-react";
import { ApiError, apiRequest, getApiErrorMessage } from "../api";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/10";

export default function ProfilePanel({
  token,
  onNotice,
  onSessionExpired,
  onProfileChange,
}) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "" });
  const [email, setEmail] = useState("");
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
  });

  const loadProfile = useCallback(async () => {
    const data = await apiRequest("/profile/me", { token });
    setProfile(data.profile);
    setForm({ name: data.profile.name, phone: data.profile.phone || "" });
    setEmail(data.profile.email);
    onProfileChange(data.profile);
  }, [onProfileChange, token]);

  useEffect(() => {
    let active = true;
    apiRequest("/profile/me", { token })
      .then((data) => {
        if (!active) return;
        setProfile(data.profile);
        setForm({ name: data.profile.name, phone: data.profile.phone || "" });
        setEmail(data.profile.email);
        onProfileChange(data.profile);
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
  }, [onProfileChange, onSessionExpired, token]);

  async function runAction(action, successMessage) {
    setBusy("action");
    setError("");
    try {
      const result = await action();
      if (result?.profile) {
        setProfile(result.profile);
        onProfileChange(result.profile);
      }
      onNotice(successMessage);
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  function saveProfile(event) {
    event.preventDefault();
    return runAction(async () => {
      const result = await apiRequest("/profile/me", {
        method: "PATCH",
        token,
        body: form,
      });
      return result;
    }, "Profile updated.");
  }

  function requestEmailChange(event) {
    event.preventDefault();
    return runAction(
      () =>
        apiRequest("/profile/me/email", {
          method: "POST",
          token,
          body: { email },
        }),
      "Check the new email address for a verification link.",
    );
  }

  function changePassword(event) {
    event.preventDefault();
    return runAction(
      () =>
        apiRequest("/profile/me/password", {
          method: "PATCH",
          token,
          body: passwords,
        }).then((result) => {
          setPasswords({ currentPassword: "", newPassword: "" });
          window.setTimeout(onSessionExpired, 700);
          return result;
        }),
      "Password changed. Your session will end shortly.",
    );
  }

  async function uploadAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5_000_000) {
      setError("Profile images must be 5 MB or smaller.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    setBusy("avatar");
    setError("");
    try {
      const signature = await apiRequest("/profile/me/avatar/upload-signature", {
        method: "POST",
        token,
      });
      const upload = new FormData();
      upload.append("file", file);
      upload.append("api_key", signature.apiKey);
      upload.append("timestamp", String(signature.timestamp));
      upload.append("signature", signature.signature);
      upload.append("folder", signature.folder);
      upload.append("public_id", signature.publicId.split("/").at(-1));
      upload.append("allowed_formats", signature.allowedFormats.join(","));
      upload.append("max_file_size", String(signature.maxFileSize));
      const response = await fetch(signature.uploadUrl, {
        method: "POST",
        body: upload,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new ApiError(
          payload.error?.message || "Image upload failed.",
          response.status,
        );
      }
      const result = await apiRequest("/profile/me/avatar", {
        method: "PUT",
        token,
        body: {
          publicId: payload.public_id,
          secureUrl: payload.secure_url,
        },
      });
      setProfile(result.profile);
      onProfileChange(result.profile);
      onNotice("Profile image updated.");
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusy("");
    }
  }

  function updatePreferences(key, value) {
    return runAction(async () => {
      const result = await apiRequest("/profile/me/notification-preferences", {
        method: "PATCH",
        token,
        body: { [key]: value },
      });
      return result;
    }, "Notification preference updated.");
  }

  function requestDeletion() {
    return runAction(
      () =>
        apiRequest("/profile/me/deletion-request", {
          method: "POST",
          token,
        }),
      "Account deletion request recorded.",
    ).then(loadProfile);
  }

  function cancelDeletion() {
    return runAction(
      () =>
        apiRequest("/profile/me/deletion-request", {
          method: "DELETE",
          token,
        }),
      "Account deletion request cancelled.",
    ).then(loadProfile);
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8" aria-busy="true">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
        <div className="mt-8 h-64 animate-pulse rounded-3xl bg-slate-200" />
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <p className="rounded-xl bg-rose-50 p-4 text-sm font-bold text-rose-700" role="alert">
          {error || "Profile could not be loaded."}
        </p>
        <button className="mt-4 text-sm font-bold underline" onClick={loadProfile} type="button">
          Try again
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
        Your account
      </p>
      <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738]">
        Profile settings
      </h1>
      {error && (
        <p className="mt-6 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
          <CircleAlert size={17} />
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-5">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-5">
            {profile.avatarUrl ? (
              <img
                alt={`${profile.name}'s profile`}
                className="size-20 rounded-2xl object-cover"
                src={profile.avatarUrl}
              />
            ) : (
              <span className="grid size-20 place-items-center rounded-2xl bg-[#eef2ff] text-[#6366f1]">
                <UserRound size={32} />
              </span>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#171738] px-4 py-3 text-sm font-bold text-white">
                {busy === "avatar" ? <LoaderCircle className="animate-spin" size={16} /> : <ImagePlus size={16} />}
                Change image
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={busy !== ""}
                  onChange={uploadAvatar}
                  type="file"
                />
              </label>
              {profile.avatarUrl && (
                <button
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-3 text-sm font-bold text-rose-700"
                  disabled={busy !== ""}
                  onClick={() =>
                    runAction(
                      () =>
                        apiRequest("/profile/me/avatar", {
                          method: "DELETE",
                          token,
                        }),
                      "Profile image removed.",
                    )
                  }
                  type="button"
                >
                  <Trash2 size={15} />
                  Remove
                </button>
              )}
            </div>
          </div>
          <form className="mt-7 grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
            <label className="text-sm font-bold text-slate-700">
              Name
              <input
                className={`${fieldClass} mt-2`}
                maxLength={100}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                required
                value={form.name}
              />
            </label>
            <label className="text-sm font-bold text-slate-700">
              Mobile number
              <input
                className={`${fieldClass} mt-2`}
                onChange={(event) =>
                  setForm((current) => ({ ...current, phone: event.target.value }))
                }
                placeholder="+1 202 555 0144"
                value={form.phone}
              />
            </label>
            <button
              className="rounded-xl bg-[#171738] px-4 py-3 text-sm font-black text-white disabled:opacity-50 sm:col-span-2 sm:justify-self-start"
              disabled={busy !== ""}
              type="submit"
            >
              Save profile
            </button>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-black text-slate-800">Email address</h2>
          <p className="mt-1 text-sm text-slate-500">
            {profile.emailVerified ? "Verified" : "Not verified"} · A change takes effect after verification.
          </p>
          <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={requestEmailChange}>
            <input
              className={fieldClass}
              autoComplete="email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
            <button className="shrink-0 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 disabled:opacity-50" disabled={busy !== ""} type="submit">
              Send verification
            </button>
          </form>
          {profile.pendingEmail && (
            <p className="mt-3 text-sm font-semibold text-amber-700">
              Pending verification: {profile.pendingEmail}
            </p>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
            <KeyRound size={18} />
            Change password
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {profile.passwordResetsRemaining} password {profile.passwordResetsRemaining === 1 ? "change" : "changes"} remaining.
          </p>
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={changePassword}>
            <input
              className={fieldClass}
              autoComplete="current-password"
              onChange={(event) =>
                setPasswords((current) => ({
                  ...current,
                  currentPassword: event.target.value,
                }))
              }
              placeholder="Current password"
              required
              type="password"
              value={passwords.currentPassword}
            />
            <input
              className={fieldClass}
              autoComplete="new-password"
              minLength={8}
              onChange={(event) =>
                setPasswords((current) => ({
                  ...current,
                  newPassword: event.target.value,
                }))
              }
              placeholder="New password (at least 8 characters)"
              required
              type="password"
              value={passwords.newPassword}
            />
            <button className="rounded-xl bg-[#171738] px-4 py-3 text-sm font-black text-white disabled:opacity-50 sm:col-span-2 sm:justify-self-start" disabled={busy !== "" || profile.passwordResetsRemaining === 0} type="submit">
              Update password
            </button>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-black text-slate-800">Notifications</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ["email", "Email updates"],
              ["inApp", "In-app notifications"],
              ["eventReminders", "Event reminders"],
            ].map(([key, label]) => (
              <label className="flex items-center gap-3 rounded-xl bg-slate-50 p-4 text-sm font-semibold text-slate-700" key={key}>
                <input
                  checked={profile.notificationPreferences?.[key] !== false}
                  disabled={busy !== ""}
                  onChange={(event) => updatePreferences(key, event.target.checked)}
                  type="checkbox"
                />
                {label}
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-rose-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-black text-rose-800">Account deletion</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Request that support review your account deletion. This records a request; it does not immediately erase bookings required for event operations.
          </p>
          {profile.deletionRequestedAt ? (
            <button className="mt-4 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700" onClick={cancelDeletion} type="button">
              Cancel deletion request
            </button>
          ) : (
            <button className="mt-4 rounded-xl border border-rose-200 px-4 py-3 text-sm font-bold text-rose-700" onClick={requestDeletion} type="button">
              Request account deletion
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
