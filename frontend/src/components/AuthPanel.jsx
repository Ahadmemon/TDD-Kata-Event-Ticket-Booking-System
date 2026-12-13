import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarHeart,
  Eye,
  EyeOff,
  Sparkles,
} from "lucide-react";

export default function AuthPanel({
  onSubmit,
  onBack,
  onOpenLegal,
  busy,
  error,
  accountSetupToken,
}) {
  const [mode, setMode] = useState(accountSetupToken ? "setup" : "login");
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [consent, setConsent] = useState({
    termsAccepted: false,
    privacyAccepted: false,
  });
  const isRegister = mode === "register";
  const isSetup = mode === "setup";

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSubmit(mode, {
      ...form,
      ...consent,
      ...(isSetup ? { token: accountSetupToken } : {}),
    });
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-77px)] w-full max-w-7xl place-items-center px-5 py-10 sm:px-8">
      <section className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_35px_90px_-55px_rgba(30,27,75,0.22)] lg:grid-cols-[0.95fr_1.05fr]">
        <div className="relative hidden min-h-[590px] flex-col justify-between overflow-hidden bg-[#171738] p-10 text-white lg:flex">
          <div className="absolute -right-20 -top-20 size-80 rounded-full border border-white/10" />
          <div className="absolute -right-5 -top-5 size-52 rounded-full border border-white/10" />
          <div className="absolute -bottom-28 -left-20 size-80 rounded-full bg-[#fbbf24]/10 blur-2xl" />
          <div className="relative">
            <button
              className="inline-flex items-center gap-2 text-sm font-semibold text-white/75 transition hover:text-white"
              onClick={onBack}
              type="button"
            >
              <ArrowLeft size={16} />
              Back to discovery
            </button>
          </div>
          <div className="relative max-w-sm">
            <span className="mb-6 grid size-14 place-items-center rounded-2xl bg-[#fbbf24] text-[#171738]">
              <CalendarHeart size={26} />
            </span>
            <p className="mb-4 text-xs font-black uppercase tracking-[0.22em] text-[#fbbf24]">
              Make room for a good time
            </p>
            <h1 className="text-5xl font-black leading-[1.05] tracking-[-0.06em]">
              The best stories start with a ticket.
            </h1>
            <p className="mt-6 text-base leading-7 text-white/70">
              Discover the people, places and experiences you&apos;ll be talking about
              long after the lights go down.
            </p>
          </div>
          <div className="relative flex items-center gap-2 text-sm font-semibold text-white/65">
            <Sparkles size={16} className="text-[#fbbf24]" />
            Your next favorite memory is out there.
          </div>
        </div>

        <div className="p-7 sm:p-11 lg:p-14">
          <button
            className="mb-8 inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-[#171738] lg:hidden"
            onClick={onBack}
            type="button"
          >
            <ArrowLeft size={16} />
            Back to events
          </button>
          <div className="mb-9">
            <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
              {isSetup ? "One secure step" : isRegister ? "Join the crowd" : "Welcome back"}
            </p>
            <h2 className="text-3xl font-black tracking-[-0.05em] text-slate-900 sm:text-4xl">
              {isSetup ? "Finish setting up your account" : isRegister ? "Create your account" : "Sign in to Gatherly"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              {isSetup
                ? "Choose a password and accept our policies to activate your account."
                : isRegister
                ? "Save your spot at the moments that matter."
                : "Your next great night is just around the corner."}
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            {isRegister && (
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Full name
                </span>
                <input
                  autoComplete="name"
                  className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/10"
                  maxLength={100}
                  name="name"
                  onChange={updateField}
                  placeholder="Your name"
                  required
                  value={form.name}
                />
              </label>
            )}
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Email address
              </span>
              <input
                autoComplete="email"
                className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/10"
                name="email"
                onChange={updateField}
                placeholder="you@example.com"
                required
                type="email"
                value={form.email}
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Password
              </span>
              <span className="relative block">
                <input
                  autoComplete={isRegister || isSetup ? "new-password" : "current-password"}
                  className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3.5 pr-12 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/10"
                  minLength={isRegister || isSetup ? 8 : undefined}
                  name="password"
                  onChange={updateField}
                  placeholder={isSetup ? "Choose a password" : "At least 8 characters"}
                  required
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:text-slate-700"
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>

            {(isRegister || isSetup) && (
              <fieldset className="space-y-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-4">
                <legend className="px-1 text-sm font-bold text-slate-700">
                  Legal consent
                </legend>
                <label className="flex items-start gap-3 text-sm leading-6 text-slate-600">
                  <input
                    checked={consent.termsAccepted}
                    className="mt-1 accent-[#4f46e5]"
                    onChange={(event) =>
                      setConsent((current) => ({
                        ...current,
                        termsAccepted: event.target.checked,
                      }))
                    }
                    required
                    type="checkbox"
                  />
                  <span>
                    I accept the{" "}
                    <button
                      className="font-bold text-[#4f46e5] underline"
                      onClick={() => onOpenLegal?.("terms")}
                      type="button"
                    >
                      Terms and Conditions
                    </button>
                    .
                  </span>
                </label>
                <label className="flex items-start gap-3 text-sm leading-6 text-slate-600">
                  <input
                    checked={consent.privacyAccepted}
                    className="mt-1 accent-[#4f46e5]"
                    onChange={(event) =>
                      setConsent((current) => ({
                        ...current,
                        privacyAccepted: event.target.checked,
                      }))
                    }
                    required
                    type="checkbox"
                  />
                  <span>
                    I have read the{" "}
                    <button
                      className="font-bold text-[#4f46e5] underline"
                      onClick={() => onOpenLegal?.("privacy")}
                      type="button"
                    >
                      Privacy Policy
                    </button>
                    .
                  </span>
                </label>
              </fieldset>
            )}

            {error && (
              <p
                className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#171738] px-5 py-4 text-sm font-black text-white shadow-lg shadow-[#171738]/15 transition hover:-translate-y-0.5 hover:bg-[#3836a8] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy
                ? "One moment..."
                : isRegister
                  ? "Create account"
                  : isSetup
                    ? "Complete account setup"
                    : "Sign in"}
              {!busy && (
                <ArrowRight
                  className="transition-transform group-hover:translate-x-1"
                  size={17}
                />
              )}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-slate-500">
            {isSetup ? "This setup link can only be used once." : isRegister ? "Already have an account?" : "New to Gatherly?"}{" "}
            {!isSetup && <button
              className="font-black text-[#4f46e5] hover:underline"
              onClick={() => setMode(isRegister ? "login" : "register")}
              type="button"
            >
              {isRegister ? "Sign in" : "Create account"}
            </button>}
          </p>
        </div>
      </section>
    </main>
  );
}
