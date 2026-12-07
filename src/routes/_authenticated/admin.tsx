import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BadgeCheck, Check, CircleSlash, ClipboardList, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequest } from "@/lib/api";
import type { SacAccount } from "@/lib/auth";
import { adminEventsQuery, hasAdminAccess, moderateEvent, verifyOrganizer, type AdminEvent } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [
    { title: "Admin panel — SAC COMMUNITY" },
    { name: "description", content: "Review SAC Community event submissions and verify organizers." },
    { property: "og:title", content: "Admin panel — SAC COMMUNITY" },
    { property: "og:description", content: "SAC Community event moderation and organizer verification." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  beforeLoad: async () => {
    const { user } = await apiRequest<{ user: SacAccount | null }>("/auth/me");
    if (!hasAdminAccess(user)) throw new Error("This page is available to SAC administrators only.");
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(adminEventsQuery),
  component: AdminPanel,
  errorComponent: ({ error, reset }) => <section className="mx-auto min-h-[60vh] max-w-xl px-6 pb-16 pt-32 text-center"><ShieldCheck className="mx-auto mb-5 h-10 w-10 text-primary" /><h1 className="font-display text-4xl tracking-normal">Admin access</h1><p className="my-6 text-muted-foreground">{error instanceof Error ? error.message : "Could not open the admin panel."}</p><div className="flex justify-center gap-3"><Button asChild variant="outline"><Link to="/my-sac">My account</Link></Button><Button onClick={reset}>Try again</Button></div></section>,
});

const statuses = ["pending_review", "needs_changes", "published", "cancelled"] as const;
const labels = { draft: "Draft", pending_review: "Pending review", needs_changes: "Needs changes", published: "Published", cancelled: "Cancelled" };

function AdminPanel() {
  const { data, isFetching } = useSuspenseQuery(adminEventsQuery);
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("pending_review");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminEvent | null>(null);
  const [action, setAction] = useState<"published" | "needs_changes" | "cancelled" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const items = data.items.filter(item => (filter === "all" || item.status === filter) && `${item.values.eventName ?? ""} ${item.ownerName} ${item.ownerEmail} ${item.values.city ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const refresh = () => queryClient.invalidateQueries({ queryKey: adminEventsQuery.queryKey });

  async function submit() {
    if (!selected || !action) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await moderateEvent(selected.id, action, note.trim());
      await refresh();
      setNotice(`${selected.values.eventName ?? "Event"}: ${labels[action]}.`);
      setSelected(null); setAction(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update this event."); }
    finally { setBusy(false); }
  }

  async function verification(item: AdminEvent, verified: boolean) {
    setBusy(true); setError(""); setNotice("");
    try { await verifyOrganizer(item.id, verified); await refresh(); setNotice(verified ? "Organizer verified." : "Organizer verification removed."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update verification."); }
    finally { setBusy(false); }
  }

  function open(item: AdminEvent, next: typeof action) { setSelected(item); setAction(next); setNote(item.reviewNote ?? ""); setError(""); }

  return <section className="mx-auto min-h-screen max-w-[1280px] px-4 pb-20 pt-24 md:px-8">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-7">
      <div><p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase text-primary"><ShieldCheck className="h-4 w-4" />SAC Community / Administration</p><h1 className="font-display text-5xl tracking-normal">Admin panel</h1></div>
      <Button variant="outline" onClick={() => void refresh()} disabled={isFetching} aria-label="Refresh events"><RefreshCw className={isFetching ? "animate-spin" : ""} />Refresh</Button>
    </div>
    <div className="grid grid-cols-2 gap-4 border-b py-7 md:grid-cols-4">
      {[{ label: "Pending reviews", value: data.items.filter(i => i.status === "pending_review").length }, { label: "Published events", value: data.items.filter(i => i.status === "published").length }, { label: "Needs changes", value: data.items.filter(i => i.status === "needs_changes").length }, { label: "Organizers", value: new Set(data.items.map(i => i.ownerEmail)).size }].map(metric => <div key={metric.label}><p className="text-sm text-muted-foreground">{metric.label}</p><p className="mt-2 font-display text-4xl tracking-normal">{metric.value}</p></div>)}
    </div>
    <div className="my-7 flex flex-wrap items-center justify-between gap-4"><h2 className="flex items-center gap-2 text-lg font-bold"><ClipboardList className="h-5 w-5 text-primary" />Event submissions</h2><div className="relative w-full sm:w-72"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search submissions" placeholder="Search events or organizers" value={search} onChange={e => setSearch(e.target.value)} className="pl-9" /></div></div>
    <Tabs value={filter} onValueChange={setFilter}><TabsList className="mb-6 flex h-auto flex-wrap justify-start gap-1 bg-transparent p-0">{[...statuses, "all" as const].map(status => <TabsTrigger key={status} value={status} className="border px-3 py-2 data-[state=active]:bg-ink data-[state=active]:text-ink-foreground">{status === "all" ? "All events" : labels[status]}</TabsTrigger>)}</TabsList></Tabs>
    {notice && <p role="status" className="mb-5 border-l-2 border-primary bg-muted p-3 text-sm">{notice}</p>}
    {error && !selected && <p role="alert" className="mb-5 text-sm text-destructive">{error}</p>}
    <div className="divide-y border-y">
      {items.map(item => <article key={item.id} className="grid gap-5 py-6 md:grid-cols-[100px_minmax(0,1fr)_auto]">
        {item.imageUrls?.[0] ? <img src={item.imageUrls[0]} alt={item.values.eventName ?? "Event banner"} className="aspect-[3/4] w-24 rounded-sm object-cover" /> : <div className="grid aspect-[3/4] w-24 place-items-center bg-muted"><ClipboardList className="h-8 w-8 text-muted-foreground" /></div>}
        <div className="min-w-0"><p className="mb-2 text-xs font-bold uppercase text-primary">{labels[item.status]} · {item.values.domain}</p><h3 className="break-words text-xl font-bold">{item.values.eventName ?? "Untitled event"}</h3><p className="mt-2 text-sm text-muted-foreground">{item.values.eventDate} · {item.values.city} · {item.values.venue}</p><p className="mt-2 break-words text-sm">{item.ownerName || item.values.organizerName} <span className="text-muted-foreground">· {item.ownerEmail}</span></p><p className="mt-2 text-sm">{item.paid ? `General: ₹${item.values.generalTicketPrice ?? item.values.ticketPrice ?? "—"}${item.values.vipTicketPrice ? ` · VIP: ₹${item.values.vipTicketPrice}` : ""}` : "Free entry"}</p>{item.reviewNote && <p className="mt-3 border-l-2 pl-3 text-sm text-muted-foreground">{item.reviewNote}</p>}</div>
        <div className="flex flex-col items-start gap-3 md:items-end"><Button variant="outline" size="sm" onClick={() => open(item, null)}>Review details</Button><label className="flex items-center gap-2 text-sm"><BadgeCheck className="h-4 w-4 text-primary" />Verified organizer<Switch aria-label={`Verify organizer for ${item.values.eventName}`} checked={item.verifiedOrganizer} disabled={busy} onCheckedChange={verified => void verification(item, verified)} /></label><div className="flex flex-wrap gap-2">{(item.status === "pending_review" || item.status === "needs_changes") && <Button size="sm" disabled={busy} onClick={() => open(item, "published")}><Check />Publish</Button>}{item.status !== "cancelled" && <><Button size="sm" variant="outline" disabled={busy} onClick={() => open(item, "needs_changes")}>Request changes</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => open(item, "cancelled")}><CircleSlash />Cancel</Button></>}</div></div>
      </article>)}
      {!items.length && <div className="py-20 text-center"><ClipboardList className="mx-auto mb-4 h-9 w-9 text-muted-foreground" /><p className="font-semibold">No {filter === "all" ? "matching events" : labels[filter as keyof typeof labels]?.toLowerCase()} submissions</p></div>}
    </div>
    <Dialog open={!!selected} onOpenChange={value => { if (!value && !busy) { setSelected(null); setAction(null); } }}><DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto"><DialogTitle>{action ? labels[action] : "Event details"}</DialogTitle><DialogDescription>{selected?.values.eventName}</DialogDescription>{selected && <><div className="flex flex-wrap gap-3">{selected.imageUrls?.map(url => <img key={url} src={url} alt="Event banner" className="h-40 w-28 object-cover" />)}</div><p className="whitespace-pre-wrap break-words text-sm">{selected.values.description}</p><dl className="grid grid-cols-2 gap-3 text-sm">{["organizerName", "contactEmail", "contactPhone", "eventDate", "startTime", "city", "venue", "registrationInfo"].map(key => <div key={key} className="min-w-0"><dt className="text-muted-foreground">{key.replace(/([A-Z])/g, " $1")}</dt><dd className="break-words">{selected.values[key] || "—"}</dd></div>)}</dl></>}{action === "needs_changes" && <label className="space-y-2 text-sm font-semibold">Review note<Textarea aria-label="Review note" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="Changes needed before publishing" /><span className="text-xs font-normal text-muted-foreground">{note.length}/1000</span></label>}{action === "cancelled" && <p className="text-sm">This event will no longer appear in public listings.</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{action && <Button onClick={() => void submit()} disabled={busy || (action === "needs_changes" && !note.trim())}>{busy ? "Saving…" : action === "published" ? "Confirm publish" : action === "cancelled" ? "Confirm cancellation" : "Send changes"}</Button>}</DialogContent></Dialog>
  </section>;
}