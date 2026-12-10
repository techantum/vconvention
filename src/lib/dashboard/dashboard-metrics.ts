export type DashboardPeriod = "today" | "7d" | "30d" | "month";

export type DashboardHotel = {
  id: string;
  name: string;
  code: string;
};

export type DashboardRoom = {
  hotelId: string;
  roomId: string;
  roomNumber: string;
  categoryName: string;
  status: string;
  isActive: boolean;
};

export type DashboardReservation = {
  id: string;
  walkInId: string | null;
  bookingCode: string;
  guestName: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomNumber: string;
  categoryName: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  createdAt: string;
  advanceAmount: number;
  paymentMode: string;
  paymentLabel: string;
  status: string;
  statusLabel: string;
  statusFilterKey: string;
  isPendingPayment: boolean;
};

export type DashboardChannel = {
  id: string;
  hotelId: string;
  channelName: string;
  status: string;
  isSyncEnabled: boolean;
  lastSyncedAt: string | null;
  mappedCategoriesCount: number;
  totalCategoriesCount: number;
};

export type DashboardInspection = {
  hotelId: string;
  overallStatus: string;
  count: number;
};

export type DashboardSnapshot = {
  generatedAt: string;
  hotels: DashboardHotel[];
  rooms: DashboardRoom[];
  reservations: DashboardReservation[];
  paymentHotelIds: string[];
  channels: DashboardChannel[];
  inspections: DashboardInspection[];
};

export function dashboardDateKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDateKey(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;
}

export function dashboardRange(period: DashboardPeriod, now = new Date()) {
  const endDate = dashboardDateKey(now);
  let startDate = endDate;
  if (period === "7d") startDate = shiftDateKey(endDate, -6);
  if (period === "30d") startDate = shiftDateKey(endDate, -29);
  if (period === "month") startDate = `${endDate.slice(0, 7)}-01`;
  return { startDate, endDate };
}

export function calculateDashboardMetrics(
  snapshot: DashboardSnapshot,
  period: DashboardPeriod,
  selectedHotelId: string,
  now = new Date(),
) {
  const { startDate, endDate } = dashboardRange(period, now);
  const selectedHotels = snapshot.hotels.filter(
    (hotel) => selectedHotelId === "all" || hotel.id === selectedHotelId,
  );
  const hotelIds = new Set(selectedHotels.map((hotel) => hotel.id));
  const rooms = snapshot.rooms.filter((room) => room.isActive && hotelIds.has(room.hotelId));
  const reservations = snapshot.reservations.filter((reservation) =>
    hotelIds.has(reservation.hotelId),
  );
  const inPeriod = reservations.filter((reservation) => {
    const created = dashboardDateKey(reservation.createdAt);
    return created >= startDate && created <= endDate;
  });
  const countStatus = (status: string) =>
    rooms.filter((room) => room.status.toLowerCase() === status).length;
  const paymentHotelIds = new Set(snapshot.paymentHotelIds);
  const paymentTotals = { upi: 0, card: 0, cash: 0 };
  for (const reservation of inPeriod) {
    if (
      !reservation.walkInId ||
      !paymentHotelIds.has(reservation.hotelId) ||
      reservation.status === "cancelled" ||
      reservation.paymentMode === "later" ||
      reservation.advanceAmount <= 0
    ) {
      continue;
    }
    if (reservation.paymentMode === "upi") paymentTotals.upi += reservation.advanceAmount;
    if (reservation.paymentMode === "edc" || reservation.paymentMode === "card") {
      paymentTotals.card += reservation.advanceAmount;
    }
    if (reservation.paymentMode === "cash") paymentTotals.cash += reservation.advanceAmount;
  }

  const periodDays = Math.max(
    1,
    Math.round(
      (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000,
    ) + 1,
  );
  const occupancyDays = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDateKey(startDate, Math.round((index * (periodDays - 1)) / 6));
    const occupiedRoomIds = new Set(
      reservations
        .filter(
          (reservation) =>
            reservation.status === "checked_in" &&
            reservation.checkInDate <= date &&
            date < reservation.checkOutDate,
        )
        .map((reservation) => reservation.roomId),
    );
    return {
      date,
      occupied: occupiedRoomIds.size,
      total: rooms.length,
      rate: rooms.length ? Math.round((occupiedRoomIds.size / rooms.length) * 1000) / 10 : 0,
    };
  });

  const sourceCounts = new Map<string, number>();
  for (const reservation of inPeriod) {
    if (reservation.status === "cancelled") continue;
    const source = reservation.sourceLabel || "Other";
    sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);
  }

  const categoryCounts = new Map<
    string,
    {
      total: number;
      available: number;
      occupied: number;
      reserved: number;
      blocked: number;
      cleaning: number;
      maintenance: number;
      otherStatuses: Record<string, number>;
    }
  >();
  for (const room of rooms) {
    const counts = categoryCounts.get(room.categoryName) ?? {
      total: 0,
      available: 0,
      occupied: 0,
      reserved: 0,
      blocked: 0,
      cleaning: 0,
      maintenance: 0,
      otherStatuses: {},
    };
    const statusKey = room.status.toLowerCase();
    counts.total += 1;
    if (statusKey === "available") counts.available += 1;
    else if (statusKey === "occupied") counts.occupied += 1;
    else if (statusKey === "reserved") counts.reserved += 1;
    else if (statusKey === "blocked") counts.blocked += 1;
    else if (statusKey === "cleaning") counts.cleaning += 1;
    else if (statusKey === "maintenance") counts.maintenance += 1;
    else counts.otherStatuses[statusKey] = (counts.otherStatuses[statusKey] ?? 0) + 1;
    categoryCounts.set(room.categoryName, counts);
  }

  const channels = snapshot.channels.filter((channel) => hotelIds.has(channel.hotelId));
  const inspections = snapshot.inspections.filter((inspection) => hotelIds.has(inspection.hotelId));
  const inspectionCount = (statuses: string[]) =>
    inspections.reduce(
      (total, inspection) =>
        total + (statuses.includes(inspection.overallStatus) ? inspection.count : 0),
      0,
    );
  const latestChannel = [...channels].sort(
    (left, right) =>
      (right.lastSyncedAt ? Date.parse(right.lastSyncedAt) : 0) -
      (left.lastSyncedAt ? Date.parse(left.lastSyncedAt) : 0),
  )[0];

  return {
    startDate,
    endDate,
    hotelCount: selectedHotels.length,
    totalRooms: rooms.length,
    availableRooms: countStatus("available"),
    occupiedRooms: countStatus("occupied"),
    bookingsInPeriod: inPeriod.filter((reservation) => reservation.status !== "cancelled").length,
    recordedAdvances: Object.values(paymentTotals).reduce((sum, amount) => sum + amount, 0),
    roomStatuses: {
      available: countStatus("available"),
      occupied: countStatus("occupied"),
      reserved: countStatus("reserved"),
      blocked: countStatus("blocked"),
      cleaning: countStatus("cleaning"),
      maintenance: countStatus("maintenance"),
    },
    occupancyDays,
    bookingSources: [...sourceCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((left, right) => right.count - left.count),
    categories: [...categoryCounts.entries()]
      .map(([name, counts]) => ({ name, ...counts }))
      .sort((left, right) => left.name.localeCompare(right.name)),
    recentReservations: [...reservations]
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
      .slice(0, 10),
    paymentTotals,
    ota: {
      activeCount: channels.filter(
        (channel) =>
          channel.isSyncEnabled && ["connected", "sync_warning"].includes(channel.status),
      ).length,
      lastSyncedAt: latestChannel?.lastSyncedAt ?? null,
      alertsCount: channels.filter(
        (channel) =>
          channel.status === "sync_warning" ||
          channel.status === "disconnected" ||
          (channel.isSyncEnabled &&
            channel.totalCategoriesCount > 0 &&
            channel.mappedCategoriesCount < channel.totalCategoriesCount),
      ).length,
    },
    inspections: {
      pending: inspectionCount(["Pending", "In Progress"]),
      completed: inspectionCount(["Passed", "Approved"]),
      flagged: inspectionCount(["Issues Flagged", "Damaged", "Missing"]),
    },
  };
}
