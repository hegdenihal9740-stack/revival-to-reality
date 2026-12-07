import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import type { EventListingDraft, EventListingValues } from "@/lib/event-listings";

export type AdminEvent = {
  id: string;
  values: EventListingValues;
  status: EventListingDraft["status"];
  paid: boolean;
  imageUrls?: string[];
  ownerName: string;
  ownerEmail: string;
  verifiedOrganizer: boolean;
  reviewNote?: string;
};

export function hasAdminAccess(account: { roles: string[] } | null): boolean {
  return account?.roles.includes("admin") ?? false;
}

export const adminEventsQuery = queryOptions({
  queryKey: ["admin", "events"],
  queryFn: () => apiRequest<{ items: AdminEvent[] }>("/sac/admin/events"),
  staleTime: 0,
});

export function moderateEvent(id: string, status: "published" | "needs_changes" | "cancelled", reviewNote: string) {
  return apiRequest(`/sac/admin/events/${id}/status`, { method: "POST", body: { status, reviewNote } });
}

export function verifyOrganizer(id: string, verified: boolean) {
  return apiRequest(`/sac/admin/events/${id}/organizer-verification`, { method: "POST", body: { verified } });
}