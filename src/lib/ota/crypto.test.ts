import { describe, expect, it } from "vitest";
import { verifyWebhookSecret } from "@/lib/ota/crypto";
import { findCatalogChannel, OTA_CHANNEL_CATALOG } from "@/lib/ota/types";
import { parseBookingRevisionData } from "@/server/integrations/channex/client";

describe("OTA crypto & Channex parser", () => {
  it("verifies webhook secrets using constant-time comparison", () => {
    expect(verifyWebhookSecret("my-secret-token", "my-secret-token")).toBe(true);
    expect(verifyWebhookSecret("wrong-token", "my-secret-token")).toBe(false);
    expect(verifyWebhookSecret(null, "my-secret-token")).toBe(false);
  });

  it("exposes Indian and global OTAs in the channel catalog", () => {
    expect(OTA_CHANNEL_CATALOG.length).toBeGreaterThanOrEqual(6);
    expect(findCatalogChannel("MMT")?.name).toBe("MakeMyTrip");
    expect(findCatalogChannel("BDC")?.name).toBe("Booking.com");
    expect(findCatalogChannel("GOI")?.name).toBe("Goibibo");
  });

  it("parses a Channex booking revision payload cleanly", () => {
    const parsed = parseBookingRevisionData("rev-1001", {
      attributes: {
        booking_id: "bkg-99881",
        property_id: "prop-123",
        ota_name: "MakeMyTrip",
        status: "new",
        arrival_date: "2026-12-20",
        departure_date: "2026-12-22",
        currency: "INR",
        amount: "9600.00",
        payment_collect: "ota",
        customer: {
          name: "Aarav",
          surname: "Sharma",
          mail: "aarav@example.com",
          phone: "+919876543210",
        },
        rooms: [
          {
            room_type_id: "chx-rt-deluxe",
            occupancy: { adults: 2, children: 1 },
          },
        ],
      },
    });

    expect(parsed.bookingId).toBe("bkg-99881");
    expect(parsed.channelName).toBe("MakeMyTrip");
    expect(parsed.guestName).toBe("Aarav Sharma");
    expect(parsed.externalRoomTypeId).toBe("chx-rt-deluxe");
    expect(parsed.checkInDate).toBe("2026-12-20");
    expect(parsed.checkOutDate).toBe("2026-12-22");
    expect(parsed.grossAmount).toBe(9600);
    expect(parsed.paymentCollectionType).toBe("ota_prepaid");
  });
});
