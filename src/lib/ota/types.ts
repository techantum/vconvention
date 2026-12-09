export type OtaChannelStatus = "connected" | "sync_warning" | "disconnected" | "disabled";
export type OtaMappingStatus = "mapped" | "review_rate" | "unmapped" | "disabled";
export type OtaReservationStatus = "new" | "modified" | "cancelled";
export type OtaPaymentCollectionType = "ota_prepaid" | "pay_at_hotel";

export type OtaChannelCatalogItem = {
  code: string;
  name: string;
  shortBadge: string;
  badgeTone: "primary" | "info" | "warning" | "success";
  defaultCommission: number;
  propertyIdLabel: string;
  propertyIdPlaceholder: string;
  channexChannelCode: string;
};

export const OTA_CHANNEL_CATALOG: readonly OtaChannelCatalogItem[] = [
  {
    code: "CHX",
    name: "Channex (All Connected OTAs)",
    shortBadge: "C",
    badgeTone: "primary",
    defaultCommission: 15,
    propertyIdLabel: "Property ID",
    propertyIdPlaceholder: "Auto-created Channex UUID",
    channexChannelCode: "CHX",
  },
  {
    code: "BDC",
    name: "Booking.com",
    shortBadge: "B",
    badgeTone: "primary",
    defaultCommission: 15,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "BDC-90418",
    channexChannelCode: "BDC",
  },
  {
    code: "MMT",
    name: "MakeMyTrip",
    shortBadge: "M",
    badgeTone: "info",
    defaultCommission: 18,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "MMT-44109",
    channexChannelCode: "MMT",
  },
  {
    code: "GOI",
    name: "Goibibo",
    shortBadge: "G",
    badgeTone: "warning",
    defaultCommission: 18,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "GOI-21980",
    channexChannelCode: "MMT",
  },
  {
    code: "AGO",
    name: "Agoda",
    shortBadge: "A",
    badgeTone: "success",
    defaultCommission: 16.5,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "AGD-77210",
    channexChannelCode: "AGO",
  },
  {
    code: "EXP",
    name: "Expedia",
    shortBadge: "E",
    badgeTone: "primary",
    defaultCommission: 15,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "EXP-55012",
    channexChannelCode: "EXP",
  },
  {
    code: "ABB",
    name: "Airbnb",
    shortBadge: "Ab",
    badgeTone: "info",
    defaultCommission: 14,
    propertyIdLabel: "Listing Group",
    propertyIdPlaceholder: "AB-1042",
    channexChannelCode: "ABB",
  },
  {
    code: "YAT",
    name: "Yatra",
    shortBadge: "Y",
    badgeTone: "warning",
    defaultCommission: 17,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "YAT-30118",
    channexChannelCode: "YAT",
  },
  {
    code: "EAS",
    name: "EaseMyTrip",
    shortBadge: "EM",
    badgeTone: "success",
    defaultCommission: 15,
    propertyIdLabel: "Hotel ID",
    propertyIdPlaceholder: "EAS-60214",
    channexChannelCode: "EAS",
  },
] as const;

export function findCatalogChannel(code: string): OtaChannelCatalogItem | undefined {
  return OTA_CHANNEL_CATALOG.find((item) => item.code.toUpperCase() === code.toUpperCase());
}

export type AvailabilityUpdateItem = {
  propertyId: string;
  roomTypeId: string;
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD (inclusive for Channex)
  availability: number;
};

export type RateRestrictionUpdateItem = {
  propertyId: string;
  ratePlanId: string;
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD (inclusive for Channex)
  rate?: string; // decimal string e.g. "4500.00" (optional for restriction-only updates like stop_sell)
  stopSell?: boolean;
};

export type OtaPushResult = {
  ok: boolean;
  mode: "live" | "simulated";
  httpStatus: number;
  message: string;
  pushedCount: number;
  rawResponse?: unknown;
};

export type OtaExternalListing = {
  externalRoomTypeId: string;
  externalRoomTypeName: string;
  externalRatePlanId: string;
  externalRatePlanName: string;
};

export type OtaConnectionTestResult = {
  ok: boolean;
  mode: "live" | "simulated";
  message: string;
  propertyTitle?: string;
};

export type OtaBookingRevisionPayload = {
  revisionId: string;
  bookingId: string;
  propertyId: string;
  channelName: string;
  status: OtaReservationStatus;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  externalRoomTypeId: string | null;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  currency: string;
  grossAmount: number;
  paymentCollectionType: OtaPaymentCollectionType;
  raw: Record<string, unknown>;
};

export interface OtaProviderAdapter {
  readonly providerName: string;
  testConnection(input: {
    propertyId: string;
    apiKey?: string | null;
  }): Promise<OtaConnectionTestResult>;
  pushAvailability(input: {
    updates: AvailabilityUpdateItem[];
    apiKey?: string | null;
  }): Promise<OtaPushResult>;
  pushRates(input: {
    updates: RateRestrictionUpdateItem[];
    apiKey?: string | null;
  }): Promise<OtaPushResult>;
  fetchExternalListings(input: {
    propertyId: string;
    apiKey?: string | null;
  }): Promise<{ mode: "live" | "simulated"; listings: OtaExternalListing[] }>;
  fetchBookingRevision(input: {
    revisionId: string;
    apiKey?: string | null;
  }): Promise<OtaBookingRevisionPayload | null>;
  acknowledgeBookingRevision(input: {
    revisionId: string;
    apiKey?: string | null;
  }): Promise<{ ok: boolean; mode: "live" | "simulated" }>;
}
