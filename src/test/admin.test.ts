import { describe, expect, it } from "vitest";
import { hasAdminAccess } from "@/lib/admin";

describe("admin panel access", () => {
  it("allows accounts with the admin role", () => {
    expect(hasAdminAccess({ roles: ["member", "admin"] })).toBe(true);
  });
  it("denies members and organizers without the admin role", () => {
    expect(hasAdminAccess({ roles: ["member", "organizer", "verified_organizer"] })).toBe(false);
  });
  it("denies signed-out visitors", () => {
    expect(hasAdminAccess(null)).toBe(false);
  });
});