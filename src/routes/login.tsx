import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatPrice } from "@/lib/data";
import { useSaved } from "@/lib/saved";
import { cn } from "@/lib/utils";
import { AUTH_RETURN_KEY, loginAccount, loginWithGoogle, registerAccount, requestPasswordReset, useSacAuth } from "@/lib/auth";
import { useBookings } from "@/lib/bookings";
import { usePublicEventListings } from "@/lib/event-listings";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Log in — SAC COMMUNITY" },
      { name: "description", content: "Log in to see your tickets, bookings and saved events." },
      { property: "og:title", content: "Log in — SAC COMMUNITY" },
      { property: "og:description", content: "Your tickets, bookings and saved events." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const GOOGLE_LOGO = (
  <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

function GoogleSignInButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-4 flex w-full items-center justify-center gap-[10px] rounded-full border border-[#747775] bg-[#FFFFFF] px-3 py-2.5 text-[14px] font-medium leading-5 text-[#1F1F1F] disabled:opacity-60"
    >
      {GOOGLE_LOGO}
      Continue with Google
    </button>
  );
}

type Tab = "All" | "Purchased" | "Saved";

function Tickets() {
  const [tab, setTab] = useState<Tab>("All");
  const saved = useSaved();
  const bookings = useBookings();
  const submittedEvents = usePublicEventListings();
  const allEvents = submittedEvents;
  const bookingEntries = bookings.flatMap((booking) => {
    const event = allEvents.find((item) => item.slug === booking.eventSlug);
    return event ? [{
      key: booking.id,
      event,
      caption: `Booking ${booking.status} · ${booking.ticketType === "vip" ? "VIP" : "General"} · ${formatPrice(booking.totalPrice)} · ${booking.code}`,
    }] : [];
  });
  const savedEntries = allEvents
    .filter((event) => saved.includes(event.slug))
    .map((event) => ({ key: event.slug, event, caption: "Saved event" }));
  const list = tab === "Purchased"
    ? bookingEntries
    : tab === "Saved"
      ? savedEntries
      : [...bookingEntries, ...savedEntries.filter((savedEvent) => !bookingEntries.some((booking) => booking.event.slug === savedEvent.event.slug))];
  return (
    <section id="tickets" className="mt-6 w-full max-w-md bg-background p-6 text-foreground">
      <h2 className="font-display text-3xl">Tickets</h2>
      <div role="tablist" className="mt-4 flex gap-1 border-b">
        {(["All", "Purchased", "Saved"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cn("relative px-3 py-2.5 text-[12px] font-bold uppercase tracking-[0.16em]", tab === t ? "text-foreground" : "text-muted-foreground")}>
            {t}
            <span className={cn("absolute inset-x-2 -bottom-px h-0.5 bg-primary transition-transform", tab === t ? "scale-x-100" : "scale-x-0")} />
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-3">
        {list.map(({ key, event, caption }) => (
          <li key={key}>
            <Link to="/event/$slug" params={{ slug: event.slug }} className="flex items-center gap-3">
              <span className="relative aspect-[4/5] h-12 shrink-0 overflow-hidden">
                {event.img && <img src={event.img} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{event.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{event.date} · {event.city}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{caption}</span>
              </span>
            </Link>
          </li>
        ))}
        {list.length === 0 && (
          <li className="text-sm text-muted-foreground">
            {tab === "Purchased" ? "No bookings yet." : "Nothing saved yet."}
          </li>
        )}
      </ul>
    </section>
  );
}

function ProfilePage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const finishLogin = useCallback(() => {
    const returnTo = localStorage.getItem(AUTH_RETURN_KEY);
    localStorage.removeItem(AUTH_RETURN_KEY);
    if (returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")) window.location.assign(returnTo);
    else void router.navigate({ to: "/" });
  }, [router]);

  const auth = useSacAuth();
  useEffect(() => {
    if (auth.ready && auth.account) finishLogin();
  }, [auth.ready, auth.account, finishLogin]);

  const handleGoogle = useCallback(async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const signedIn = await loginWithGoogle();
      if (signedIn) finishLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to continue with Google.");
    } finally {
      setBusy(false);
    }
  }, [finishLogin]);

  const forgot = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) { setError("Enter your email first, then choose Forgot password."); return; }
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setNotice("Check your email for a link to choose a new password.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the reset email.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        if (!name.trim()) throw new Error("Please enter your name.");
        const signedIn = await registerAccount({ name: name.trim(), email: email.trim(), password });
        if (!signedIn) {
          setNotice("Check your email to verify your address, then log in.");
          setMode("login");
          return;
        }
      } else {
        await loginAccount(email, password);
      }
      finishLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to continue.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[100svh] flex-col items-center justify-center bg-ink px-5 pb-10 pt-24 text-ink-foreground">
      <form onSubmit={submit} className="w-full max-w-md bg-background p-8 text-foreground">
        <h1 className="font-display text-5xl">{mode === "login" ? "Welcome back" : "Create account"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{mode === "login" ? "Log in to continue." : "Register to list and manage events."}</p>
        {mode === "register" && (
          <input required name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="mt-8 w-full border-b-2 border-foreground bg-transparent py-3 outline-none" />
        )}
        <input required name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={cn("w-full border-b-2 border-foreground bg-transparent py-3 outline-none", mode === "login" ? "mt-8" : "mt-4")} />
        <input
          required
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "register" ? "Password (at least 10 characters)" : "Password"}
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          minLength={mode === "register" ? 10 : undefined}
          className="mt-4 w-full border-b-2 border-foreground bg-transparent py-3 outline-none"
        />
        {notice && <p role="status" className="mt-4 text-sm text-foreground">{notice}</p>}
        {mode === "login" && (
          <button type="button" onClick={() => void forgot()} disabled={busy} className="mt-3 text-xs font-semibold text-muted-foreground underline">
            Forgot password?
          </button>
        )}
        {mode === "register" && (
          <p className="mt-3 text-xs text-muted-foreground">Had an account on the old SAC site? Register with the same email to get your profile, events and tickets back.</p>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-primary">{error}</p>}
        <button type="submit" disabled={busy} className="mt-8 w-full bg-primary py-4 text-[12px] font-bold uppercase tracking-[0.16em] text-primary-foreground disabled:opacity-60">
          {busy ? "Please wait…" : mode === "login" ? "Log in" : "Register"}
        </button>
        {mode === "login" && (
          <>
            <div className="mt-6 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>or</span>
              <span className="h-px flex-1 bg-border" />
            </div>
            <GoogleSignInButton onClick={() => void handleGoogle()} disabled={busy} />
          </>
        )}
        <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }} className="mt-4 w-full text-center text-xs font-semibold text-muted-foreground">
          {mode === "login" ? "New here? Create an account" : "Already have an account? Log in"}
        </button>
      </form>
      <Tickets />
    </div>
  );
}
