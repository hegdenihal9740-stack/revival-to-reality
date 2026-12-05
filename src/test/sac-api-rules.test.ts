import { describe, expect, it } from "vitest";
import { parseTicketPrice, ticketPriceFromValues, validateListing } from "@/lib/sac-api.server";

describe("ticket prices", () => {
  it("accepts rupee amounts with commas", () => {
    expect(parseTicketPrice("₹ 1,499")).toBe(1499);
  });
  it("rejects zero and malformed prices", () => {
    expect(parseTicketPrice("0")).toBeNull();
    expect(parseTicketPrice("12.345")).toBeNull();
  });
  it("falls back to ticketPrice for General but not VIP", () => {
    expect(ticketPriceFromValues({ ticketPrice: "250" }, "general")).toBe(250);
    expect(ticketPriceFromValues({ ticketPrice: "250" }, "vip")).toBeNull();
  });
});

describe("event listing validation", () => {
  const complete = {
    eventName: "Run", domain: "Sports", eventDate: "2026-12-20", city: "Pune", venue: "Track",
    organizerName: "SAC", contactEmail: "a@b.co", contactPhone: "9876543210", description: "Fun",
  };
  it("requires all details before publishing", () => {
    expect(() => validateListing({ eventName: "Run" }, true, false)).toThrow("Complete all required event details before publishing.");
  });
  it("requires a General price for a paid event being published", () => {
    expect(() => validateListing(complete, true, true)).toThrow("Enter a General ticket price before publishing a paid event.");
  });
  it("rejects an impossible date", () => {
    expect(() => validateListing({ ...complete, eventDate: "2026-02-30" }, false, false)).toThrow("Enter a valid event date.");
  });
});
