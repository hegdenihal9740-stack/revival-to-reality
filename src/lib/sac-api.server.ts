// Server-side port of the original PHP API (auth.php + sac.php). Every handler checks its caller;
// tables are only reachable through the service role here.
import type { SupabaseClient } from "@supabase/supabase-js";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
const fail = (status: number, message: string): never => {
  throw new ApiError(status, message);
};

type Db = SupabaseClient;
type Row = Record<string, any>;
export type ApiUser = { id: string; name: string; email: string; roles: string[]; emailVerified: boolean };

async function db(): Promise<Db> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

function check<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error) {
    console.error("[sac-api]", result.error);
    throw new ApiError(500, "The request could not be completed.");
  }
  return result.data;
}

const UUID = /^[a-f0-9-]{36}$/;
const mediaUrl = (id: string) => `/api/v1/media/${id}`;

async function currentUser(d: Db, request: Request): Promise<ApiUser | null> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const { data, error } = await d.auth.getUser(token);
  if (error || !data.user) return null;
  const user = data.user;
  const emailVerified = !!user.email_confirmed_at;
  if (emailVerified && user.email) {
    await d.rpc("claim_legacy_account", { _auth_user_id: user.id, _email: user.email });
  }
  const profile = check(await d.from("profiles").select("name, email").eq("id", user.id).maybeSingle()) as Row | null;
  const roles = (check(await d.from("user_roles").select("role").eq("user_id", user.id)) as Row[]).map((r) => String(r["role"])).sort();
  return {
    id: user.id,
    name: String(profile?.["name"] || user.user_metadata?.["name"] || user.user_metadata?.["full_name"] || (user.email ?? "").split("@")[0]),
    email: user.email ?? "",
    roles,
    emailVerified,
  };
}

function requireUser(user: ApiUser | null): ApiUser {
  if (!user) fail(401, "Please sign in to continue.");
  return user as ApiUser;
}
function requireRole(user: ApiUser | null, role: string): ApiUser {
  const u = requireUser(user);
  if (!u.roles.includes(role)) fail(403, "You do not have permission to do that.");
  return u;
}

async function audit(d: Db, actor: ApiUser, action: string, targetType: string, targetId: string | null, details: Row) {
  check(await d.from("audit_log").insert({ actor_id: actor.id, actor_email: actor.email, action, target_type: targetType, target_id: targetId, details_json: details }));
}

// ---------- validation (mirrors sac.php) ----------
export function parseTicketPrice(value: string): number | null {
  const v = value.trim();
  if (!/^(?:₹\s*)?[0-9][0-9,]*(?:\.[0-9]{1,2})?$/u.test(v)) return null;
  const normalized = v.replace(/[,₹ ]/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const price = Number(normalized);
  return price >= 1 && price <= 99999999 ? price : null;
}
export function ticketPriceFromValues(values: Row, type: string): number | null {
  const key = type === "vip" ? "vipTicketPrice" : "generalTicketPrice";
  const value = values[key] ?? (type === "general" ? values["ticketPrice"] ?? "" : "");
  return typeof value === "string" && value.trim() !== "" ? parseTicketPrice(value) : null;
}
function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
function validDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, dd] = date.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, dd));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === dd;
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateListing(values: Row, requireComplete: boolean, paid: boolean): Row {
  const limits: Record<string, number> = {
    eventName: 160, domain: 40, eventCategory: 100, eventDate: 40, eventEndDate: 40, startTime: 40, endTime: 40, city: 100, state: 100,
    venue: 200, organizerName: 160, contactEmail: 255, contactPhone: 20, description: 4000,
    ticketPrice: 30, generalTicketPrice: 30, vipTicketPrice: 30, registrationInfo: 1000, registrationLink: 500, locationLink: 500, mode: 20,
  };
  const multi: Record<string, string[]> = {
    audiences: ["All ages", "Students", "Professionals", "Families"],
    sports: ["Athletics", "Football", "Kabaddi", "Cricket"],
    artsMedia: ["Theatre", "Music", "Visual", "Dance"],
    gamingPlatforms: ["PC", "Mobile", "Console"],
    accessibility: ["Wheelchair access", "Sign language"],
    availability: ["Tickets left", "Waitlist"],
  };
  const out: Row = {};
  for (const [key, raw] of Object.entries(values)) {
    const options = multi[key];
    if (options) {
      if (!Array.isArray(raw) || raw.length > options.length) fail(422, "One or more event filters are invalid.");
      for (const o of raw as unknown[]) if (typeof o !== "string" || !options.includes(o)) fail(422, "One or more event filters are invalid.");
      out[key] = [...new Set(raw as string[])];
      continue;
    }
    const limit = limits[key];
    if (limit === undefined || typeof raw !== "string") continue;
    const v = raw.trim();
    if ([...v].length > limit) fail(422, "One or more event fields are too long.");
    out[key] = v;
  }
  if (out["mode"] && !["Offline", "Online", "Hybrid"].includes(out["mode"])) fail(422, "Choose a valid event format.");
  if (out["eventDate"] && !validDate(out["eventDate"])) fail(422, "Enter a valid event date.");
  if (requireComplete) {
    for (const r of ["eventName", "domain", "eventDate", "city", "venue", "organizerName", "contactEmail", "contactPhone", "description"]) {
      if (!out[r]) fail(422, "Complete all required event details before publishing.");
    }
  }
  for (const f of ["generalTicketPrice", "vipTicketPrice", "ticketPrice"]) {
    if (out[f] && parseTicketPrice(out[f]) === null) fail(422, "Enter a valid ticket price.");
  }
  if (paid && requireComplete && ticketPriceFromValues(out, "general") === null) fail(422, "Enter a General ticket price before publishing a paid event.");
  if (out["contactEmail"] && !EMAIL.test(out["contactEmail"])) fail(422, "Enter a valid organizer email address.");
  if (out["contactPhone"] && !/^[0-9+\s-]{7,20}$/.test(out["contactPhone"])) fail(422, "Enter a valid contact phone number.");
  if (out["registrationLink"] && !isHttpUrl(out["registrationLink"])) fail(422, "Enter a valid registration link.");
  if (out["locationLink"] && !isHttpUrl(out["locationLink"])) fail(422, "Enter a valid location link.");
  return out;
}

// ---------- media ----------
function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function storeImage(d: Db, dataUrl: string, purpose: string, owner: string, isPublic: boolean, maxBytes = 400_000) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) fail(415, "Choose a JPEG, PNG, or WebP image.");
  const kind = m![1]!;
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(m![2]!);
  } catch {
    return fail(415, "The image could not be decoded.");
  }
  if (bytes.length < 1 || bytes.length > maxBytes) fail(413, "The image is empty or exceeds the size limit.");
  const sig = Array.from(bytes.slice(0, 12)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const ok = (kind === "jpeg" && sig.startsWith("ffd8ff")) || (kind === "png" && sig.startsWith("89504e47")) || (kind === "webp" && sig.startsWith("52494646") && sig.slice(16, 24) === "57454250");
  if (!ok) fail(415, "The image could not be decoded.");
  const id = crypto.randomUUID();
  const ext = kind === "jpeg" ? "jpg" : kind;
  const storageName = `${owner}/${id}.${ext}`;
  const mime = `image/${kind}`;
  const up = await d.storage.from("media").upload(storageName, bytes, { contentType: mime, upsert: false });
  if (up.error) {
    console.error("[sac-api] upload", up.error);
    fail(500, "Uploaded image could not be stored.");
  }
  check(await d.from("media_files").insert({ id, owner_user_id: owner, purpose, storage_name: storageName, original_name: `${purpose}.${ext}`, mime_type: mime, size_bytes: bytes.length, is_public: isPublic }));
  return { id, url: mediaUrl(id) };
}

export async function serveMedia(request: Request, id: string): Promise<Response> {
  const d = await db();
  if (!UUID.test(id)) return Response.json({ error: "File not found." }, { status: 404 });
  const media = check(await d.from("media_files").select("*").eq("id", id).maybeSingle()) as Row | null;
  if (!media) return Response.json({ error: "File not found." }, { status: 404 });
  if (!media["is_public"]) {
    const user = await currentUser(d, request);
    const allowed = !!user && (user.roles.includes("admin") || user.id === media["owner_user_id"]);
    if (!allowed) return Response.json({ error: "You do not have permission to access this file." }, { status: 403 });
  }
  const file = await d.storage.from("media").download(String(media["storage_name"]));
  if (file.error || !file.data) return Response.json({ error: "File not found." }, { status: 404 });
  return new Response(file.data, {
    headers: {
      "Content-Type": String(media["mime_type"]),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": media["is_public"] ? "public, max-age=3600" : "private, no-store",
    },
  });
}

async function signedPrivateUrl(d: Db, mediaId: string): Promise<string | null> {
  const media = check(await d.from("media_files").select("storage_name").eq("id", mediaId).maybeSingle()) as Row | null;
  if (!media) return null;
  const s = await d.storage.from("media").createSignedUrl(String(media["storage_name"]), 3600);
  return s.data?.signedUrl ?? null;
}

// ---------- events ----------
async function slugExists(d: Db, slug: string): Promise<boolean> {
  const e = check(await d.from("sac_events").select("slug").eq("slug", slug).eq("status", "published").maybeSingle());
  if (e) return true;
  const m = /^submitted-([a-f0-9-]{36})$/.exec(slug);
  if (!m) return false;
  const l = check(await d.from("event_listings").select("status, published_snapshot_json").eq("id", m[1]!).maybeSingle()) as Row | null;
  return !!l && (l["status"] === "published" || (l["published_snapshot_json"] != null && ["draft", "pending_review", "needs_changes"].includes(l["status"])));
}
async function registerReference(d: Db, slug: string) {
  check(await d.from("sac_event_references").upsert({ event_slug: slug }, { onConflict: "event_slug", ignoreDuplicates: true }));
}
function listingRow(row: Row, usePublished = false): Row {
  const snapshot = usePublished && row["published_snapshot_json"] ? (row["published_snapshot_json"] as Row) : null;
  const values: Row = { ...(snapshot ? snapshot["values"] ?? {} : row["values_json"] ?? {}) };
  if (usePublished) delete values["contactPhone"];
  const imageIds: string[] = (snapshot ? snapshot["imageMediaIds"] : row["image_media_ids_json"]) ?? [];
  return {
    id: row["id"],
    values,
    paid: snapshot ? !!snapshot["paid"] : !!row["paid"],
    savedAt: new Date(row["updated_at"]).toISOString(),
    createdAt: new Date(row["created_at"]).toISOString(),
    status: snapshot ? "published" : row["status"],
    hasPublishedVersion: row["status"] === "published" || !!row["published_snapshot_json"],
    reviewNote: usePublished ? "" : row["review_note"] ?? "",
    verifiedOrganizer: !!row["organizer_verified"],
    popularity: Number(row["popularity"] ?? 0),
    imageUrls: imageIds.filter((i) => typeof i === "string" && UUID.test(i)).map(mediaUrl),
  };
}
async function verifiedOwners(d: Db, owners: string[]): Promise<Set<string>> {
  if (!owners.length) return new Set();
  const rows = check(await d.from("user_roles").select("user_id").eq("role", "verified_organizer").in("user_id", [...new Set(owners)])) as Row[];
  return new Set(rows.map((r) => String(r["user_id"])));
}

async function saveListing(d: Db, user: ApiUser, body: Row): Promise<Row> {
  const status = body["status"] ?? "draft";
  if (!["draft", "pending_review", "published"].includes(status)) fail(422, "Event listings can only be saved as a draft, pending review, or published.");
  const paid = body["paid"] === "paid";
  const id: string = typeof body["id"] === "string" && UUID.test(body["id"]) ? body["id"] : crypto.randomUUID();
  const images = body["imageDataUrls"] ?? (body["imageDataUrl"] !== undefined ? [body["imageDataUrl"]] : null);
  if (images !== null && (!Array.isArray(images) || images.length > 6)) fail(422, "Choose no more than 6 event images.");
  const existing = check(await d.from("event_listings").select("*").eq("id", id).eq("owner_user_id", user.id).maybeSingle()) as Row | null;
  const values = validateListing(body["values"] && typeof body["values"] === "object" && !Array.isArray(body["values"]) ? body["values"] : {}, ["pending_review", "published"].includes(status), paid);
  if (status === "pending_review" && (!existing || (!["published", "pending_review", "needs_changes"].includes(existing["status"]) && !existing["published_snapshot_json"]))) {
    fail(409, "Only changes to a published event can be submitted for review.");
  }
  let imageIds: string[] = existing ? existing["image_media_ids_json"] ?? [] : [];
  let snapshot: Row | null = existing?.["published_snapshot_json"] ?? null;
  if (status === "published") snapshot = null;
  else if (existing && existing["status"] === "published" && !snapshot) {
    snapshot = { values: existing["values_json"], paid: !!existing["paid"], imageMediaIds: imageIds };
  }
  if (images !== null) {
    imageIds = [];
    for (const image of images as unknown[]) {
      if (typeof image !== "string") fail(422, "An event image is invalid.");
      const m = /^\/api\/v1\/media\/([a-f0-9-]{36})$/.exec(image as string);
      if (m) {
        const media = check(await d.from("media_files").select("id").eq("id", m[1]!).eq("purpose", "sac-event").eq("is_public", true).maybeSingle()) as Row | null;
        if (!media) fail(422, "An event image is no longer available. Upload it again.");
        imageIds.push(String(media!["id"]));
      } else {
        imageIds.push((await storeImage(d, image as string, "sac-event", user.id, true)).id);
      }
    }
  }
  if (!existing) {
    check(await d.from("user_roles").upsert({ user_id: user.id, role: "organizer" }, { onConflict: "user_id,role", ignoreDuplicates: true }));
    check(await d.from("event_listings").insert({ id, owner_user_id: user.id, status, paid, values_json: values, image_media_ids_json: imageIds }));
  } else {
    check(await d.from("event_listings").update({ status, paid, values_json: values, image_media_ids_json: imageIds, published_snapshot_json: snapshot, review_note: "" }).eq("id", id).eq("owner_user_id", user.id));
  }
  if (status === "published") await registerReference(d, `submitted-${id}`);
  const row = check(await d.from("event_listings").select("*").eq("id", id).single()) as Row;
  return listingRow(row);
}

async function readJson(request: Request): Promise<Row> {
  const text = await request.text();
  if (text.length > 4_000_000) fail(413, "The request is too large.");
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) fail(400, "Send a JSON object.");
    return v as Row;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    return fail(400, "Send valid JSON.");
  }
}

function bookingCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return "SAC-" + Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

// ---------- dispatcher ----------
export async function dispatch(request: Request, method: string, path: string): Promise<Row | null> {
  const d = await db();
  const viewer = await currentUser(d, request);
  let m: RegExpExecArray | null;

  // auth
  if (path === "/auth/me" && method === "GET") {
    return { user: viewer ? { id: viewer.id, name: viewer.name, email: viewer.email, roles: viewer.roles } : null };
  }

  if (!path.startsWith("/sac")) return null;
  path = path.slice(4) || "/";

  if (method === "GET" && path === "/admin/events") {
    requireRole(viewer, "admin");
    const rows = check(await d.from("event_listings").select("*").in("status", ["pending_review", "needs_changes", "published", "cancelled"]).order("updated_at", { ascending: false }).limit(500)) as Row[];
    const order = ["pending_review", "needs_changes", "published", "cancelled"];
    rows.sort((a, b) => order.indexOf(a["status"]) - order.indexOf(b["status"]));
    const owners = rows.map((r) => String(r["owner_user_id"]));
    const verified = await verifiedOwners(d, owners);
    const profiles = owners.length ? (check(await d.from("profiles").select("id, name, email").in("id", [...new Set(owners)])) as Row[]) : [];
    const byId = new Map(profiles.map((p) => [String(p["id"]), p]));
    return {
      items: rows.map((r) => ({
        ...listingRow({ ...r, organizer_verified: verified.has(String(r["owner_user_id"])) }),
        ownerName: byId.get(String(r["owner_user_id"]))?.["name"] ?? "",
        ownerEmail: byId.get(String(r["owner_user_id"]))?.["email"] ?? "",
      })),
    };
  }

  if ((m = /^\/admin\/events\/([a-f0-9-]{36})\/organizer-verification$/.exec(path)) && method === "POST") {
    const user = requireRole(viewer, "admin");
    const body = await readJson(request);
    if (typeof body["verified"] !== "boolean") fail(422, "Choose whether the organizer should be verified.");
    const listing = check(await d.from("event_listings").select("owner_user_id, values_json").eq("id", m[1]!).maybeSingle()) as Row | null;
    if (!listing) return fail(404, "Event listing not found.");
    if (body["verified"]) check(await d.from("user_roles").upsert({ user_id: listing["owner_user_id"], role: "verified_organizer" }, { onConflict: "user_id,role", ignoreDuplicates: true }));
    else check(await d.from("user_roles").delete().eq("user_id", listing["owner_user_id"]).eq("role", "verified_organizer"));
    await audit(d, user, body["verified"] ? "sac.organizer.verified" : "sac.organizer.verification_revoked", "user", listing["owner_user_id"], { eventListingId: m[1], eventName: listing["values_json"]?.["eventName"] ?? "Untitled event" });
    return { ok: true, verifiedOrganizer: body["verified"] };
  }

  if ((m = /^\/admin\/events\/([a-f0-9-]{36})\/status$/.exec(path)) && method === "POST") {
    const user = requireRole(viewer, "admin");
    const body = await readJson(request);
    const status = body["status"] ?? "";
    if (!["published", "needs_changes", "cancelled"].includes(status)) fail(422, "Choose a valid moderation status.");
    const reviewNote = String(body["reviewNote"] ?? "").trim();
    if (reviewNote.length > 1000 || (status === "needs_changes" && reviewNote === "")) fail(422, "Add a review note of no more than 1000 characters when requesting changes.");
    const listing = check(await d.from("event_listings").select("status, values_json").eq("id", m[1]!).maybeSingle()) as Row | null;
    if (!listing) return fail(404, "Event listing not found.");
    if (listing["status"] === "draft") fail(409, "Draft event listings cannot be moderated.");
    if (status === "published" && !["pending_review", "needs_changes"].includes(listing["status"])) fail(409, "Only events awaiting review or changes can be published.");
    const update: Row = { status, review_note: status === "needs_changes" ? reviewNote : "" };
    if (status === "published" || status === "cancelled") update["published_snapshot_json"] = null;
    check(await d.from("event_listings").update(update).eq("id", m[1]!));
    if (status === "published") await registerReference(d, `submitted-${m[1]}`);
    await audit(d, user, `sac.event.${status}`, "event_listing", m[1]!, { eventName: listing["values_json"]?.["eventName"] ?? "Untitled event", from: listing["status"], to: status, reviewNote: status === "needs_changes" ? reviewNote : "" });
    return { ok: true, status };
  }

  if (method === "GET" && path === "/events") {
    const rows = check(await d.from("event_listings").select("*").or("status.eq.published,and(published_snapshot_json.not.is.null,status.in.(draft,pending_review,needs_changes))").order("updated_at", { ascending: false }).limit(200)) as Row[];
    const verified = await verifiedOwners(d, rows.map((r) => String(r["owner_user_id"])));
    const slugs = rows.map((r) => `submitted-${r["id"]}`);
    const saves = slugs.length ? (check(await d.from("sac_saved_events").select("event_slug").in("event_slug", slugs)) as Row[]) : [];
    const counts = new Map<string, number>();
    for (const s of saves) counts.set(String(s["event_slug"]), (counts.get(String(s["event_slug"])) ?? 0) + 1);
    return { items: rows.map((r) => listingRow({ ...r, organizer_verified: verified.has(String(r["owner_user_id"])), popularity: counts.get(`submitted-${r["id"]}`) ?? 0 }, true)) };
  }

  if ((m = /^\/events\/([a-z0-9-]{1,120})\/likes$/.exec(path))) {
    const slug = m[1]!;
    if (!(await slugExists(d, slug))) fail(404, "Event not found.");
    const countLikes = async () => (await d.from("sac_event_likes").select("*", { count: "exact", head: true }).eq("event_slug", slug)).count ?? 0;
    if (method === "GET") {
      let liked = false;
      if (viewer) liked = !!check(await d.from("sac_event_likes").select("user_id").eq("user_id", viewer.id).eq("event_slug", slug).maybeSingle());
      return { count: await countLikes(), liked };
    }
    if (method === "PUT" || method === "DELETE") {
      const user = requireUser(viewer);
      await registerReference(d, slug);
      if (method === "PUT") check(await d.from("sac_event_likes").upsert({ user_id: user.id, event_slug: slug }, { onConflict: "user_id,event_slug", ignoreDuplicates: true }));
      else check(await d.from("sac_event_likes").delete().eq("user_id", user.id).eq("event_slug", slug));
      return { count: await countLikes(), liked: method === "PUT" };
    }
  }

  if (method === "GET" && path === "/events/mine") {
    const user = requireUser(viewer);
    const rows = check(await d.from("event_listings").select("*").eq("owner_user_id", user.id).order("updated_at", { ascending: false }).limit(200)) as Row[];
    return { items: rows.map((r) => listingRow(r)) };
  }

  if (method === "GET" && path === "/events/analytics") {
    const user = requireUser(viewer);
    const rows = check(await d.from("event_listings").select("id, status, values_json").eq("owner_user_id", user.id).order("updated_at", { ascending: false }).limit(200)) as Row[];
    const slugs = rows.map((r) => `submitted-${r["id"]}`);
    const bookings = slugs.length ? (check(await d.from("sac_bookings").select("event_slug, status, quantity").in("event_slug", slugs)) as Row[]) : [];
    return {
      items: rows.map((r) => {
        const b = bookings.filter((x) => x["event_slug"] === `submitted-${r["id"]}`);
        const active = b.filter((x) => x["status"] !== "cancelled");
        return {
          id: r["id"],
          eventName: r["values_json"]?.["eventName"] ?? "Untitled event",
          status: r["status"],
          registrations: active.length,
          tickets: active.reduce((s, x) => s + Number(x["quantity"]), 0),
          pending: b.filter((x) => x["status"] === "pending").length,
          confirmed: b.filter((x) => x["status"] === "confirmed").length,
          cancelled: b.filter((x) => x["status"] === "cancelled").length,
        };
      }),
    };
  }

  if (method === "POST" && path === "/events") {
    return { item: await saveListing(d, requireUser(viewer), await readJson(request)) };
  }

  if ((m = /^\/events\/([a-f0-9-]{36})$/.exec(path)) && method === "DELETE") {
    const user = requireUser(viewer);
    const found = check(await d.from("event_listings").select("id").eq("id", m[1]!).eq("owner_user_id", user.id).maybeSingle());
    if (!found) fail(404, "Event listing not found.");
    const slug = `submitted-${m[1]}`;
    const { count } = await d.from("sac_bookings").select("*", { count: "exact", head: true }).eq("event_slug", slug);
    if ((count ?? 0) > 0) fail(409, "This event has booking history and cannot be deleted. Cancel it instead to preserve its records.");
    check(await d.from("sac_saved_events").delete().eq("event_slug", slug));
    check(await d.from("sac_event_likes").delete().eq("event_slug", slug));
    check(await d.from("sac_event_references").delete().eq("event_slug", slug));
    check(await d.from("event_listings").delete().eq("id", m[1]!).eq("owner_user_id", user.id));
    return { ok: true };
  }

  if ((m = /^\/events\/([a-f0-9-]{36})\/status$/.exec(path)) && method === "POST") {
    const user = requireUser(viewer);
    const body = await readJson(request);
    if (body["status"] !== "cancelled") fail(422, "This status change is not allowed.");
    const rows = check(await d.from("event_listings").update({ status: "cancelled" }).eq("id", m[1]!).eq("owner_user_id", user.id).select("id")) as Row[];
    if (!rows.length) fail(404, "Event listing not found.");
    return { ok: true };
  }

  if (method === "POST" && path === "/events/duplicate") {
    const user = requireUser(viewer);
    const body = await readJson(request);
    const sourceId = typeof body["id"] === "string" && UUID.test(body["id"]) ? body["id"] : "";
    if (!sourceId) return fail(404, "Event listing not found.");
    const source = check(await d.from("event_listings").select("*").eq("id", sourceId).eq("owner_user_id", user.id).maybeSingle()) as Row | null;
    if (!source) return fail(404, "Event listing not found.");
    const row = check(await d.from("event_listings").insert({ owner_user_id: user.id, status: "draft", paid: source["paid"], values_json: source["values_json"], image_media_ids_json: source["image_media_ids_json"] }).select("*").single()) as Row;
    return { item: listingRow(row) };
  }

  if (method === "GET" && path === "/saved") {
    const user = requireUser(viewer);
    const rows = check(await d.from("sac_saved_events").select("event_slug").eq("user_id", user.id).order("created_at", { ascending: false })) as Row[];
    return { items: rows.map((r) => r["event_slug"]) };
  }

  if ((m = /^\/saved\/([a-z0-9-]{1,120})$/.exec(path))) {
    const user = requireUser(viewer);
    if (method === "PUT") {
      if (!(await slugExists(d, m[1]!))) fail(404, "Event not found.");
      await registerReference(d, m[1]!);
      check(await d.from("sac_saved_events").upsert({ user_id: user.id, event_slug: m[1]! }, { onConflict: "user_id,event_slug", ignoreDuplicates: true }));
      return { ok: true };
    }
    if (method === "DELETE") {
      check(await d.from("sac_saved_events").delete().eq("user_id", user.id).eq("event_slug", m[1]!));
      return { ok: true };
    }
  }

  if (method === "GET" && path === "/follows") {
    const user = requireUser(viewer);
    const rows = check(await d.from("sac_follows").select("target_handle").eq("user_id", user.id).order("created_at", { ascending: false })) as Row[];
    return { items: rows.map((r) => r["target_handle"]) };
  }

  if ((m = /^\/follows\/([a-zA-Z0-9._-]{1,120})$/.exec(path))) {
    const user = requireUser(viewer);
    if (m[1] === "you") fail(422, "You cannot follow your own profile.");
    const handle = m[1]!.toLowerCase();
    if (method === "PUT") {
      check(await d.from("sac_follows").upsert({ user_id: user.id, target_handle: handle }, { onConflict: "user_id,target_handle", ignoreDuplicates: true }));
      return { ok: true };
    }
    if (method === "DELETE") {
      check(await d.from("sac_follows").delete().eq("user_id", user.id).eq("target_handle", handle));
      return { ok: true };
    }
  }

  if (method === "GET" && path === "/profile") {
    const user = requireUser(viewer);
    const row = check(await d.from("community_profiles").select("username, profile_json").eq("user_id", user.id).maybeSingle()) as Row | null;
    return { profile: row ? { ...row["profile_json"], username: row["username"] } : null };
  }

  if (method === "GET" && path === "/profiles") {
    const rows = check(await d.from("community_profiles").select("username, profile_json").order("username").limit(200)) as Row[];
    return { items: rows.map((r) => ({ ...r["profile_json"], username: r["username"] })) };
  }

  if (method === "PUT" && path === "/profile") {
    const user = requireUser(viewer);
    const body = await readJson(request);
    const name = String(body["name"] ?? "").trim();
    const type = String(body["type"] ?? "");
    const domain = String(body["domain"] ?? "").trim();
    if (!name || name.length > 80 || !domain || domain.length > 40 || !["Athlete", "Artist / Performer", "Gamer", "Club / Team", "College", "Organizer", "Other"].includes(type)) {
      fail(422, "Name, profile type, and domain are required.");
    }
    const existing = check(await d.from("community_profiles").select("photo_media_id").eq("user_id", user.id).maybeSingle()) as Row | null;
    let photoId: string | null = existing?.["photo_media_id"] ?? null;
    const photo = body["photo"];
    if (typeof photo === "string" && photo.startsWith("data:image/")) {
      const stored = await storeImage(d, photo, "community-profile", user.id, true, 600_000);
      photoId = stored.id;
      body["photo"] = stored.url;
    } else if (photo !== null && photo !== undefined && typeof photo !== "string") {
      fail(422, "The profile photo is invalid.");
    } else if (!photo) photoId = null;
    body["name"] = name;
    body["city"] = String(body["city"] ?? "").trim().slice(0, 60);
    body["about"] = String(body["about"] ?? "").trim().slice(0, 1000);
    body["extra"] = body["extra"] && typeof body["extra"] === "object" && !Array.isArray(body["extra"]) ? body["extra"] : {};
    body["achievements"] = Array.isArray(body["achievements"]) ? body["achievements"].slice(0, 30) : [];
    body["eventSlugs"] = Array.isArray(body["eventSlugs"]) ? body["eventSlugs"].slice(0, 50) : [];
    const account = check(await d.from("account_profiles").select("username").eq("user_id", user.id).maybeSingle()) as Row | null;
    const username = String(body["username"] ?? account?.["username"] ?? "member").toLowerCase();
    if (!/^[a-z0-9._-]{1,40}$/.test(username)) fail(422, "Choose a valid profile username.");
    body["username"] = username;
    const res = await d.from("community_profiles").upsert({ user_id: user.id, username, profile_json: body, photo_media_id: photoId }, { onConflict: "user_id" });
    if (res.error?.code === "23505") fail(409, "That community profile username is already taken.");
    check(res);
    return { profile: body };
  }

  if ((m = /^\/profile\/([a-z0-9._-]{1,40})$/i.exec(path)) && method === "GET") {
    const row = check(await d.from("community_profiles").select("profile_json").eq("username", m[1]!.toLowerCase()).maybeSingle()) as Row | null;
    return { profile: row ? row["profile_json"] : null };
  }

  if (method === "GET" && path === "/account-profile") {
    const user = requireUser(viewer);
    const p = (check(await d.from("account_profiles").select("username, bio, location, photo_media_id").eq("user_id", user.id).maybeSingle()) as Row | null) ?? { username: "", bio: "", location: "", photo_media_id: null };
    return { profile: { username: p["username"], fullName: user.name, bio: p["bio"], location: p["location"], photo: p["photo_media_id"] ? await signedPrivateUrl(d, p["photo_media_id"]) : null } };
  }

  if (method === "PUT" && path === "/account-profile") {
    const user = requireUser(viewer);
    const body = await readJson(request);
    const name = String(body["fullName"] ?? user.name).trim();
    const username = String(body["username"] ?? "").trim().toLowerCase();
    if (!name || name.length > 120 || !/^[a-z0-9._-]{1,40}$/.test(username)) fail(422, "Enter a display name and valid username.");
    const current = check(await d.from("account_profiles").select("photo_media_id").eq("user_id", user.id).maybeSingle()) as Row | null;
    let photoId: string | null = current?.["photo_media_id"] ?? null;
    if ("photo" in body) {
      const photo = body["photo"];
      if (typeof photo === "string" && photo.startsWith("data:image/")) photoId = (await storeImage(d, photo, "account-profile", user.id, false, 600_000)).id;
      else if (photo === null) photoId = null;
      else if (typeof photo !== "string") fail(422, "The selected profile photo is invalid.");
      // any other string is the photo URL the app was given earlier: keep the current photo
    }
    const bio = String(body["bio"] ?? "").trim().slice(0, 500);
    const location = String(body["location"] ?? "").trim().slice(0, 100);
    const res = await d.from("account_profiles").upsert({ user_id: user.id, username, bio, location, photo_media_id: photoId }, { onConflict: "user_id" });
    if (res.error?.code === "23505") fail(409, "That username is already in use.");
    check(res);
    check(await d.from("profiles").update({ name }).eq("id", user.id));
    return {
      user: { id: user.id, name, email: user.email },
      profile: { username, fullName: name, bio, location, photo: photoId ? await signedPrivateUrl(d, photoId) : null },
    };
  }

  if (method === "GET" && path === "/bookings") {
    const user = requireUser(viewer);
    const rows = check(await d.from("sac_bookings").select("id, booking_code, event_slug, ticket_type, quantity, unit_price, total_price, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false })) as Row[];
    const slugs = rows.map((r) => String(r["event_slug"]));
    const events = slugs.length ? (check(await d.from("sac_events").select("slug, name").in("slug", slugs)) as Row[]) : [];
    const listingIds = slugs.flatMap((s) => (s.startsWith("submitted-") ? [s.slice(10)] : [])).filter((s) => UUID.test(s));
    const listings = listingIds.length ? (check(await d.from("event_listings").select("id, values_json").in("id", listingIds)) as Row[]) : [];
    return {
      items: rows.map((r) => ({
        ...r,
        unit_price: String(r["unit_price"]),
        total_price: String(r["total_price"]),
        event_name: events.find((e) => e["slug"] === r["event_slug"])?.["name"] ?? JSON.stringify(listings.find((l) => `submitted-${l["id"]}` === r["event_slug"])?.["values_json"] ?? null),
      })),
    };
  }

  if (method === "POST" && path === "/bookings") {
    const user = requireUser(viewer);
    const body = await readJson(request);
    const slug = typeof body["eventSlug"] === "string" ? body["eventSlug"] : "";
    const ticketType = body["ticketType"] ?? "general";
    const quantity = Number(body["quantity"] ?? 1);
    if (!/^[a-z0-9-]{1,120}$/.test(slug) || !["general", "vip"].includes(ticketType) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      fail(422, "Choose a valid event and quantity.");
    }
    let unitPrice: number | null = null;
    const ev = check(await d.from("sac_events").select("price").eq("slug", slug).eq("status", "published").maybeSingle()) as Row | null;
    const sm = /^submitted-([a-f0-9-]{36})$/.exec(slug);
    if (ev) {
      if (ticketType !== "general") fail(422, "VIP tickets are not available for this event.");
      unitPrice = Number(ev["price"]);
    } else if (sm) {
      const row = check(await d.from("event_listings").select("status, values_json, paid, published_snapshot_json").eq("id", sm[1]!).maybeSingle()) as Row | null;
      if (!row || !(row["status"] === "published" || (row["published_snapshot_json"] && ["draft", "pending_review", "needs_changes"].includes(row["status"])))) {
        fail(404, "This event is not available for booking.");
      }
      const snap = row!["published_snapshot_json"] as Row | null;
      const fields = snap ? snap["values"] ?? {} : row!["values_json"] ?? {};
      const isPaid = snap ? !!snap["paid"] : !!row!["paid"];
      if (!isPaid && ticketType !== "general") fail(422, "VIP tickets are not available for this event.");
      unitPrice = isPaid ? ticketPriceFromValues(fields, ticketType) : 0;
      if (unitPrice === null) fail(422, "This ticket type is not available for this event.");
    } else {
      fail(404, "This event is not available for booking.");
    }
    const total = (unitPrice as number) * quantity;
    if (total > 99999999.99) fail(422, "The total ticket amount exceeds the supported limit.");
    await registerReference(d, slug);
    const code = bookingCode();
    const row = check(await d.from("sac_bookings").insert({ booking_code: code, user_id: user.id, event_slug: slug, ticket_type: ticketType, quantity, unit_price: unitPrice, total_price: total }).select("id").single()) as Row;
    return { booking: { id: row["id"], code, eventSlug: slug, ticketType, quantity, unitPrice, totalPrice: total, status: "pending" } };
  }

  if ((m = /^\/bookings\/([a-f0-9-]{36})\/cancel$/.exec(path)) && method === "POST") {
    const user = requireUser(viewer);
    const rows = check(await d.from("sac_bookings").update({ status: "cancelled" }).eq("id", m[1]!).eq("user_id", user.id).eq("status", "pending").select("id")) as Row[];
    if (!rows.length) fail(404, "Booking not found or can no longer be cancelled.");
    return { ok: true };
  }

  return null;
}
