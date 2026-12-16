"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { dashboardDateKey } from "@/lib/dashboard/dashboard-metrics";
import type { ReportsSnapshot } from "@/server/services/reports-service";
import {
  DateRangeInputs,
  REPORT_INR,
  REPORT_NUMBER,
  REPORT_SELECT_CLASS,
  ReportHeader,
  ReportKpiCard,
  ReportPermissionDenied,
  ReportTableCard,
  diffDaysInclusive,
  downloadReportCsv,
  resolveReportDateRange,
  shiftDateKey,
  type ReportPeriod,
} from "./report-ui";

export type LiveReportKind =
  | "reservations"
  | "occupancy"
  | "revenue"
  | "ota"
  | "inspections";

const REPORT_TITLES: Record<LiveReportKind, string> = {
  reservations: "Reservation Reports",
  occupancy: "Occupancy Reports",
  revenue: "Revenue Reports",
  ota: "OTA Reports",
  inspections: "Inspection Reports",
};

const PERIOD_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "This Month" },
  { value: "custom", label: "Custom Range" },
];

function isWalkInReservation(r: { sourceKey: string; walkInId?: string | null }): boolean {
  return r.sourceKey === "walk-in" || r.sourceKey === "walk_in" || Boolean(r.walkInId);
}

function isDirectOrWalkInReservation(r: { sourceKey: string; walkInId?: string | null }): boolean {
  return isWalkInReservation(r) || r.sourceKey === "direct";
}

function normalizeChannelKey(name: string): string {
  return name.trim().toLowerCase();
}

function normalizeOtaStatus(status: string): "confirmed" | "checked_in" | "checked_out" | "cancelled" {
  const s = status.trim().toLowerCase();
  if (s === "cancelled") return "cancelled";
  if (s === "checked_in") return "checked_in";
  if (s === "checked_out") return "checked_out";
  return "confirmed";
}

function formatOtaStatusLabel(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "new") return "New";
  if (s === "modified") return "Modified";
  if (s === "allocated") return "Allocated";
  if (s === "checked_in") return "Checked In";
  if (s === "checked_out") return "Checked Out";
  if (s === "cancelled") return "Cancelled";
  return "Confirmed";
}

function isInspectionPassed(status: string, exceptionApproved: boolean): boolean {
  const s = status.toLowerCase();
  return (
    s.includes("approv") ||
    s.includes("pass") ||
    s.includes("verif") ||
    s.includes("complet") ||
    exceptionApproved
  );
}

function isInspectionPending(status: string): boolean {
  const s = status.toLowerCase();
  return s.includes("pend") || s.includes("progress");
}

function isInspectionFlagged(status: string): boolean {
  const s = status.toLowerCase();
  return s.includes("fail") || s.includes("flag") || s.includes("issue");
}

function formatTurnaround(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${minutes} mins`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function LiveReportClient({
  kind,
  snapshot,
}: {
  kind: LiveReportKind;
  snapshot: ReportsSnapshot;
}) {
  const today = useMemo(() => dashboardDateKey(new Date()), []);
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [customStart, setCustomStart] = useState<string>(() => shiftDateKey(today, -29));
  const [customEnd, setCustomEnd] = useState<string>(today);
  const [hotelId, setHotelId] = useState<string>(
    () => pickDefaultVConventionHotelId(snapshot.hotels) || "all",
  );

  // Specific secondary filters
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [floorFilter, setFloorFilter] = useState<string>("all");
  const [revenueTypeFilter, setRevenueTypeFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [managerFilter, setManagerFilter] = useState<string>("all");
  const [outcomeFilter, setOutcomeFilter] = useState<string>("all");
  const [showDetails, setShowDetails] = useState<boolean>(false);

  const dateRange = useMemo(
    () => resolveReportDateRange(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  const propertyLabel = useMemo(() => {
    if (hotelId === "all") {
      return snapshot.hotels.length === 1 ? snapshot.hotels[0].name : "All Hotels";
    }
    return snapshot.hotels.find((h) => h.id === hotelId)?.name ?? "Selected Hotel";
  }, [hotelId, snapshot.hotels]);

  const hotelScopedRooms = useMemo(
    () =>
      snapshot.rooms.filter(
        (r) => r.isActive && (hotelId === "all" || r.hotelId === hotelId),
      ),
    [snapshot.rooms, hotelId],
  );

  const hotelScopedReservations = useMemo(
    () =>
      snapshot.reservations.filter((r) => {
        if (hotelId !== "all" && r.hotelId !== hotelId) return false;
        const created = dashboardDateKey(r.createdAt);
        return created >= dateRange.startDate && created <= dateRange.endDate;
      }),
    [snapshot.reservations, hotelId, dateRange.startDate, dateRange.endDate],
  );

  // Filter option lists
  const categoryOptions = useMemo(() => {
    const names = new Set<string>();
    for (const r of hotelScopedRooms) names.add(r.categoryName);
    for (const res of hotelScopedReservations) names.add(res.categoryName);
    return Array.from(names).sort();
  }, [hotelScopedRooms, hotelScopedReservations]);

  const sourceOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const res of snapshot.reservations) {
      map.set(res.sourceKey, res.sourceLabel);
    }
    return Array.from(map.entries());
  }, [snapshot.reservations]);

  const floorOptions = useMemo(() => {
    const floors = new Set<string>();
    for (const r of hotelScopedRooms) floors.add(r.floor);
    return Array.from(floors).sort();
  }, [hotelScopedRooms]);

  const channelOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const c of snapshot.channels) {
      if (hotelId === "all" || c.hotelId === hotelId) {
        const key = normalizeChannelKey(c.channelName);
        if (key && !byKey.has(key)) byKey.set(key, c.channelName.trim());
      }
    }
    for (const ota of snapshot.otaReservations) {
      if (hotelId === "all" || ota.hotelId === hotelId) {
        const key = normalizeChannelKey(ota.channelName);
        if (key && !byKey.has(key)) byKey.set(key, ota.channelName.trim());
      }
    }
    for (const r of hotelScopedReservations) {
      if (!isDirectOrWalkInReservation(r)) {
        const key = normalizeChannelKey(r.sourceLabel);
        if (key && !byKey.has(key)) byKey.set(key, r.sourceLabel.trim());
      }
    }
    return Array.from(byKey.values()).sort();
  }, [snapshot.channels, snapshot.otaReservations, hotelId, hotelScopedReservations]);

  const floorCategoryOptions = useMemo(() => {
    const combos = new Set<string>();
    for (const i of snapshot.inspections) {
      if (hotelId === "all" || i.hotelId === hotelId) {
        combos.add(`${i.floor} • ${i.categoryName}`);
      }
    }
    return Array.from(combos).sort();
  }, [snapshot.inspections, hotelId]);

  const managerOptions = useMemo(() => {
    const managers = new Set<string>();
    for (const i of snapshot.inspections) {
      if (hotelId === "all" || i.hotelId === hotelId) {
        managers.add(i.serviceManagerName);
      }
    }
    return Array.from(managers).sort();
  }, [snapshot.inspections, hotelId]);

  // 1. Reservation Reports Data
  const reservationData = useMemo(() => {
    const filtered = hotelScopedReservations.filter((r) => {
      if (categoryFilter !== "all" && r.categoryName !== categoryFilter) return false;
      if (sourceFilter !== "all" && r.sourceKey !== sourceFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      return true;
    });

    const total = filtered.length;
    const directWalkIns = filtered.filter(isDirectOrWalkInReservation).length;
    const cancelled = filtered.filter((r) => r.status === "cancelled").length;
    const directShare = total > 0 ? Math.round((directWalkIns / total) * 100) : 0;
    const cancellationRate = total > 0 ? ((cancelled / total) * 100).toFixed(1) : "0.0";

    const byCategory = new Map<
      string,
      { confirmed: number; walkIns: number; cancelled: number; leadDaysSum: number; count: number }
    >();
    for (const cat of categoryOptions) {
      if (categoryFilter === "all" || cat === categoryFilter) {
        byCategory.set(cat, { confirmed: 0, walkIns: 0, cancelled: 0, leadDaysSum: 0, count: 0 });
      }
    }
    for (const r of filtered) {
      const entry = byCategory.get(r.categoryName) ?? {
        confirmed: 0,
        walkIns: 0,
        cancelled: 0,
        leadDaysSum: 0,
        count: 0,
      };
      if (r.status === "cancelled") {
        entry.cancelled += 1;
      } else {
        entry.confirmed += 1;
      }
      if (isWalkInReservation(r)) {
        entry.walkIns += 1;
      }
      const createdDay = dashboardDateKey(r.createdAt);
      const leadMs = Date.parse(`${r.checkInDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${createdDay}T00:00:00Z`);
      const leadDays = Math.max(0, leadMs / 86400000);
      entry.leadDaysSum += Number.isFinite(leadDays) ? leadDays : 0;
      entry.count += 1;
      byCategory.set(r.categoryName, entry);
    }

    const rows = Array.from(byCategory.entries()).map(([cat, stats]) => [
      cat,
      REPORT_NUMBER.format(stats.confirmed),
      REPORT_NUMBER.format(stats.walkIns),
      REPORT_NUMBER.format(stats.cancelled),
      `${(stats.count > 0 ? stats.leadDaysSum / stats.count : 0).toFixed(1)} days`,
    ]);

    return { filtered, total, directShare, cancellationRate, rows };
  }, [hotelScopedReservations, categoryFilter, sourceFilter, statusFilter, categoryOptions]);

  // 2. Occupancy Reports Data
  const occupancyData = useMemo(() => {
    const filteredRooms = hotelScopedRooms.filter((r) => {
      if (categoryFilter !== "all" && r.categoryName !== categoryFilter) return false;
      if (floorFilter !== "all" && r.floor !== floorFilter) return false;
      return true;
    });
    const roomIds = new Set(filteredRooms.map((r) => r.id));

    // Active reservations overlapping the selected half-open night range [startDate, endDate + 1d)
    const rangeEndExclusive = shiftDateKey(dateRange.endDate, 1);
    const overlapping = snapshot.reservations.filter((r) => {
      if (r.status === "cancelled") return false;
      if (!roomIds.has(r.roomId)) return false;
      const checkIn = r.checkInDate.slice(0, 10);
      const rawCheckOut = r.checkOutDate.slice(0, 10);
      const effectiveCheckOut =
        rawCheckOut > checkIn ? rawCheckOut : shiftDateKey(checkIn, 1);
      return checkIn < rangeEndExclusive && effectiveCheckOut > dateRange.startDate;
    });

    const roomsByCategory = new Map<string, number>();
    for (const room of filteredRooms) {
      roomsByCategory.set(room.categoryName, (roomsByCategory.get(room.categoryName) ?? 0) + 1);
    }

    const soldByCategory = new Map<string, { nights: number; stayCount: number }>();
    for (const res of overlapping) {
      const checkIn = res.checkInDate.slice(0, 10);
      const rawCheckOut = res.checkOutDate.slice(0, 10);
      const effectiveCheckOut =
        rawCheckOut > checkIn ? rawCheckOut : shiftDateKey(checkIn, 1);
      const overlapStart = checkIn > dateRange.startDate ? checkIn : dateRange.startDate;
      const overlapEnd =
        effectiveCheckOut < rangeEndExclusive ? effectiveCheckOut : rangeEndExclusive;
      const nightsInRange = diffDaysInclusive(overlapStart, overlapEnd);
      const fullStayNights = diffDaysInclusive(checkIn, effectiveCheckOut);
      const cur = soldByCategory.get(res.categoryName) ?? { nights: 0, stayCount: 0 };
      cur.nights += nightsInRange;
      cur.stayCount += fullStayNights;
      soldByCategory.set(res.categoryName, cur);
    }

    const totalByCategoryCount = new Map<string, number>();
    for (const res of overlapping) {
      totalByCategoryCount.set(
        res.categoryName,
        (totalByCategoryCount.get(res.categoryName) ?? 0) + 1,
      );
    }

    const rows = Array.from(roomsByCategory.entries()).map(([cat, roomCount]) => {
      const availNights = roomCount * dateRange.daysCount;
      const sold = soldByCategory.get(cat)?.nights ?? 0;
      const occPct = availNights > 0 ? Math.min(100, (sold / availNights) * 100) : 0;
      const bookingCount = totalByCategoryCount.get(cat) ?? 0;
      const alos = bookingCount > 0 ? (soldByCategory.get(cat)?.stayCount ?? 0) / bookingCount : 0;
      return [
        `${cat} (${roomCount})`,
        REPORT_NUMBER.format(availNights),
        REPORT_NUMBER.format(sold),
        `${occPct.toFixed(1)}%`,
        `${alos.toFixed(1)} nights`,
      ];
    });

    return { totalRooms: filteredRooms.length, overlapping, rows };
  }, [hotelScopedRooms, snapshot.reservations, categoryFilter, floorFilter, dateRange]);

  // 3. Revenue Reports Data
  const revenueData = useMemo(() => {
    const filteredRooms = hotelScopedRooms.filter(
      (r) => categoryFilter === "all" || r.categoryName === categoryFilter,
    );
    const rangeEndExclusive = shiftDateKey(dateRange.endDate, 1);
    const activeReservations = snapshot.reservations.filter((r) => {
      if (r.status === "cancelled") return false;
      if (hotelId !== "all" && r.hotelId !== hotelId) return false;
      if (categoryFilter !== "all" && r.categoryName !== categoryFilter) return false;
      if (sourceFilter !== "all" && r.sourceKey !== sourceFilter) return false;
      const checkIn = r.checkInDate.slice(0, 10);
      const rawCheckOut = r.checkOutDate.slice(0, 10);
      const effectiveCheckOut =
        rawCheckOut > checkIn ? rawCheckOut : shiftDateKey(checkIn, 1);
      return checkIn < rangeEndExclusive && effectiveCheckOut > dateRange.startDate;
    });

    const catStats = new Map<
      string,
      { roomCount: number; roomRevenue: number; incidentals: number; soldNights: number }
    >();
    for (const r of filteredRooms) {
      const cur = catStats.get(r.categoryName) ?? {
        roomCount: 0,
        roomRevenue: 0,
        incidentals: 0,
        soldNights: 0,
      };
      cur.roomCount += 1;
      catStats.set(r.categoryName, cur);
    }

    for (const res of activeReservations) {
      const checkIn = res.checkInDate.slice(0, 10);
      const rawCheckOut = res.checkOutDate.slice(0, 10);
      const effectiveCheckOut =
        rawCheckOut > checkIn ? rawCheckOut : shiftDateKey(checkIn, 1);
      const fullStayNights = diffDaysInclusive(checkIn, effectiveCheckOut);
      const overlapStart = checkIn > dateRange.startDate ? checkIn : dateRange.startDate;
      const overlapEnd =
        effectiveCheckOut < rangeEndExclusive ? effectiveCheckOut : rangeEndExclusive;
      const nightsInRange = diffDaysInclusive(overlapStart, overlapEnd);
      const overlapRatio = Math.min(1, nightsInRange / Math.max(1, fullStayNights));

      const cur = catStats.get(res.categoryName) ?? {
        roomCount: 1,
        roomRevenue: 0,
        incidentals: 0,
        soldNights: 0,
      };
      const realRoomCharges =
        res.roomChargesTotal > 0
          ? res.roomChargesTotal
          : Math.max(0, res.totalPayable - res.miscChargesTotal);
      const roomRevenueInRange = Math.round(realRoomCharges * overlapRatio);
      const miscRevenue = Math.round(Math.max(0, res.miscChargesTotal));

      if (revenueTypeFilter !== "incidentals") {
        cur.roomRevenue += roomRevenueInRange;
      }
      if (revenueTypeFilter !== "room") {
        cur.incidentals += miscRevenue;
      }
      cur.soldNights += nightsInRange;
      catStats.set(res.categoryName, cur);
    }

    let totalRevenue = 0;
    let totalRoomRevenue = 0;
    let totalSoldNights = 0;
    let totalAvailNights = 0;

    const rows = Array.from(catStats.entries()).map(([cat, s]) => {
      const availNights = Math.max(1, s.roomCount * dateRange.daysCount);
      const catTotal = s.roomRevenue + s.incidentals;
      const metricBase = revenueTypeFilter === "incidentals" ? s.incidentals : s.roomRevenue;
      const adr = s.soldNights > 0 ? Math.round(metricBase / s.soldNights) : 0;
      const revpar = Math.round(metricBase / availNights);
      totalRevenue += catTotal;
      totalRoomRevenue += s.roomRevenue;
      totalSoldNights += s.soldNights;
      totalAvailNights += availNights;
      return [
        cat,
        REPORT_INR.format(s.roomRevenue),
        REPORT_INR.format(s.incidentals),
        REPORT_INR.format(adr),
        REPORT_INR.format(revpar),
      ];
    });

    const kpiBase = revenueTypeFilter === "incidentals" ? totalRevenue : totalRoomRevenue;
    const blendedAdr = totalSoldNights > 0 ? Math.round(kpiBase / totalSoldNights) : 0;
    const revpar = totalAvailNights > 0 ? Math.round(kpiBase / totalAvailNights) : 0;

    return { totalRevenue, blendedAdr, revpar, activeReservations, rows };
  }, [
    hotelScopedRooms,
    snapshot.reservations,
    hotelId,
    categoryFilter,
    sourceFilter,
    revenueTypeFilter,
    dateRange.startDate,
    dateRange.endDate,
    dateRange.daysCount,
  ]);

  // 4. OTA Reports Data (merges real ota_reservations with any manually allocated OTA bookings)
  const otaData = useMemo(() => {
    const allocById = new Map(
      snapshot.reservations
        .filter((r) => Boolean(r.allocationId))
        .map((r) => [r.allocationId!, r] as const),
    );
    const seenAllocIds = new Set<string>();
    const seenBookingCodes = new Set<string>();
    const selectedChannelKey =
      channelFilter === "all" ? null : normalizeChannelKey(channelFilter);

    type MergedOtaBooking = {
      id: string;
      bookingCode: string;
      channelKey: string;
      channelLabel: string;
      guestName: string;
      roomLabel: string;
      checkInDate: string;
      grossAmount: number;
      commissionAmount: number;
      netAmount: number;
      normalizedStatus: "confirmed" | "checked_in" | "checked_out" | "cancelled";
      statusLabel: string;
    };

    const merged: MergedOtaBooking[] = [];

    for (const ota of snapshot.otaReservations) {
      if (hotelId !== "all" && ota.hotelId !== hotelId) continue;
      const created = dashboardDateKey(ota.createdAt);
      if (created < dateRange.startDate || created > dateRange.endDate) continue;

      if (ota.allocationId) seenAllocIds.add(ota.allocationId);
      seenBookingCodes.add(ota.bookingCode.trim().toLowerCase());

      const linkedAlloc = ota.allocationId ? allocById.get(ota.allocationId) : undefined;
      const channelKey = normalizeChannelKey(ota.channelName);
      const effectiveStatus = linkedAlloc ? linkedAlloc.status : normalizeOtaStatus(ota.status);
      if (selectedChannelKey && channelKey !== selectedChannelKey) continue;
      if (statusFilter !== "all" && effectiveStatus !== statusFilter) continue;

      merged.push({
        id: ota.id,
        bookingCode: ota.bookingCode,
        channelKey,
        channelLabel: ota.channelName.trim(),
        guestName: ota.guestName,
        roomLabel: linkedAlloc
          ? `${linkedAlloc.roomNumber} · ${linkedAlloc.categoryName}`
          : ota.roomSummary,
        checkInDate: ota.checkInDate,
        grossAmount: ota.grossAmount,
        commissionAmount: ota.commissionAmount,
        netAmount: ota.netAmount,
        normalizedStatus: effectiveStatus,
        statusLabel: linkedAlloc ? linkedAlloc.statusLabel : formatOtaStatusLabel(ota.status),
      });
    }

    for (const r of hotelScopedReservations) {
      if (isDirectOrWalkInReservation(r)) continue;
      if (r.allocationId && seenAllocIds.has(r.allocationId)) continue;
      if (seenBookingCodes.has(r.bookingCode.trim().toLowerCase())) continue;

      const channelKey = normalizeChannelKey(r.sourceLabel);
      if (selectedChannelKey && channelKey !== selectedChannelKey) continue;
      if (statusFilter !== "all" && r.status !== statusFilter) continue;

      merged.push({
        id: r.id,
        bookingCode: r.bookingCode,
        channelKey,
        channelLabel: r.sourceLabel.trim(),
        guestName: r.guestName,
        roomLabel: `${r.roomNumber} · ${r.categoryName}`,
        checkInDate: r.checkInDate,
        grossAmount: r.totalPayable,
        commissionAmount: 0,
        netAmount: r.totalPayable,
        normalizedStatus: r.status,
        statusLabel: r.statusLabel,
      });
    }

    const channelMap = new Map<
      string,
      {
        label: string;
        bookings: number;
        cancelled: number;
        gross: number;
        commission: number;
        net: number;
      }
    >();

    for (const ch of snapshot.channels) {
      if (hotelId !== "all" && ch.hotelId !== hotelId) continue;
      const key = normalizeChannelKey(ch.channelName);
      if (selectedChannelKey && key !== selectedChannelKey) continue;
      if (!channelMap.has(key)) {
        channelMap.set(key, {
          label: ch.channelName.trim(),
          bookings: 0,
          cancelled: 0,
          gross: 0,
          commission: 0,
          net: 0,
        });
      }
    }

    for (const res of merged) {
      const cur = channelMap.get(res.channelKey) ?? {
        label: res.channelLabel,
        bookings: 0,
        cancelled: 0,
        gross: 0,
        commission: 0,
        net: 0,
      };
      if (res.normalizedStatus === "cancelled") {
        cur.cancelled += 1;
      } else {
        cur.bookings += 1;
        cur.gross += res.grossAmount;
        cur.commission += res.commissionAmount;
        cur.net += res.netAmount;
      }
      channelMap.set(res.channelKey, cur);
    }

    const rows = Array.from(channelMap.values()).map((s) => [
      s.label,
      REPORT_NUMBER.format(s.bookings),
      REPORT_NUMBER.format(s.cancelled),
      REPORT_INR.format(Math.round(s.gross)),
      REPORT_INR.format(Math.round(s.commission)),
      REPORT_INR.format(Math.round(s.net)),
    ]);

    return { otaReservations: merged, rows };
  }, [
    snapshot.otaReservations,
    snapshot.reservations,
    snapshot.channels,
    hotelScopedReservations,
    hotelId,
    dateRange.startDate,
    dateRange.endDate,
    channelFilter,
    statusFilter,
  ]);

  // 5. Inspection Reports Data
  const inspectionData = useMemo(() => {
    const filtered = snapshot.inspections.filter((i) => {
      if (hotelId !== "all" && i.hotelId !== hotelId) return false;
      const created = dashboardDateKey(i.createdAt);
      if (created < dateRange.startDate || created > dateRange.endDate) return false;
      const fc = `${i.floor} • ${i.categoryName}`;
      if (floorFilter !== "all" && fc !== floorFilter) return false;
      if (managerFilter !== "all" && i.serviceManagerName !== managerFilter) return false;
      if (outcomeFilter === "passed" && !isInspectionPassed(i.overallStatus, i.exceptionApproved)) {
        return false;
      }
      if (outcomeFilter === "pending" && !isInspectionPending(i.overallStatus)) {
        return false;
      }
      if (outcomeFilter === "flagged" && !isInspectionFlagged(i.overallStatus)) {
        return false;
      }
      return true;
    });

    const grouped = new Map<
      string,
      {
        manager: string;
        total: number;
        passed: number;
        verifiedItems: number;
        issueItems: number;
        turnaroundSum: number;
        turnaroundCount: number;
      }
    >();

    for (const item of filtered) {
      const key = `${item.floor} • ${item.categoryName}|||${item.serviceManagerName}`;
      const cur = grouped.get(key) ?? {
        manager: item.serviceManagerName,
        total: 0,
        passed: 0,
        verifiedItems: 0,
        issueItems: 0,
        turnaroundSum: 0,
        turnaroundCount: 0,
      };
      cur.total += 1;
      if (isInspectionPassed(item.overallStatus, item.exceptionApproved)) {
        cur.passed += 1;
      }
      cur.verifiedItems += item.verifiedItems;
      cur.issueItems += item.damagedItems + item.missingItems;
      if (item.turnaroundMinutes !== null) {
        cur.turnaroundSum += item.turnaroundMinutes;
        cur.turnaroundCount += 1;
      }
      grouped.set(key, cur);
    }

    const rows = Array.from(grouped.entries()).map(([key, g]) => {
      const [floorCat] = key.split("|||");
      const avgTurn =
        g.turnaroundCount > 0 ? Math.round(g.turnaroundSum / g.turnaroundCount) : null;
      const passRate = g.total > 0 ? ((g.passed / g.total) * 100).toFixed(1) : "0.0";
      return [
        floorCat,
        g.manager,
        REPORT_NUMBER.format(g.total),
        `${REPORT_NUMBER.format(g.verifiedItems)} verified · ${REPORT_NUMBER.format(g.issueItems)} issues`,
        formatTurnaround(avgTurn),
        `${passRate}%`,
      ];
    });

    return { filtered, rows };
  }, [snapshot.inspections, hotelId, dateRange, floorFilter, managerFilter, outcomeFilter]);

  if (!snapshot.authorized) {
    return <ReportPermissionDenied title={REPORT_TITLES[kind]} />;
  }

  const hotelSelect = (
    <Select
      aria-label="Filter by hotel"
      value={hotelId}
      onChange={(e) => setHotelId(e.target.value)}
      className={REPORT_SELECT_CLASS}
    >
      <option value="all">All Hotels</option>
      {snapshot.hotels.map((h) => (
        <option key={h.id} value={h.id}>
          {h.name}
        </option>
      ))}
    </Select>
  );

  const periodSelect = (
    <>
      <Select
        aria-label="Filter by date range"
        value={period}
        onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
        className={REPORT_SELECT_CLASS}
      >
        {PERIOD_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
      {period === "custom" ? (
        <DateRangeInputs
          startDate={customStart}
          endDate={customEnd}
          onStartChange={setCustomStart}
          onEndChange={setCustomEnd}
        />
      ) : null}
    </>
  );

  function handleExport() {
    const suffix = `${dateRange.startDate}_to_${dateRange.endDate}`;
    if (kind === "reservations") {
      downloadReportCsv(
        `reservation-report-${suffix}.csv`,
        ["Room Category", "Confirmed", "Walk-Ins", "Cancelled", "Avg Lead Time"],
        reservationData.rows,
      );
    } else if (kind === "occupancy") {
      downloadReportCsv(
        `occupancy-report-${suffix}.csv`,
        ["Category", "Available Room Nights", "Sold Room Nights", "Occupancy %", "ALOS"],
        occupancyData.rows,
      );
    } else if (kind === "revenue") {
      downloadReportCsv(
        `revenue-report-${suffix}.csv`,
        ["Category", "Room Revenue", "Incidentals", "ADR", "RevPAR"],
        revenueData.rows,
      );
    } else if (kind === "ota") {
      downloadReportCsv(
        `ota-report-${suffix}.csv`,
        ["Channel Partner", "Bookings", "Cancelled", "Gross Revenue", "Commission", "Net Payout"],
        otaData.rows,
      );
    } else {
      downloadReportCsv(
        `inspection-report-${suffix}.csv`,
        [
          "Floor & Category",
          "Service Manager",
          "Inspections",
          "Items (Verified / Issues)",
          "Avg Turnaround",
          "Pass Rate",
        ],
        inspectionData.rows,
      );
    }
  }

  return (
    <main className="min-h-screen bg-surface px-gutter-lg py-gutter-xl sm:px-gutter-2xl">
      <div className="mx-auto flex max-w-6xl flex-col gap-gutter-xl">
        {kind === "reservations" && (
          <>
            <ReportHeader
              title="Reservation Reports"
              subtitle={`Booking volume, channel source mix, and cancellation metrics for ${propertyLabel}.`}
              onExport={handleExport}
            />
            <div className="grid gap-gutter-lg sm:grid-cols-3">
              <ReportKpiCard
                label={`Total Bookings (${dateRange.label})`}
                value={REPORT_NUMBER.format(reservationData.total)}
              />
              <ReportKpiCard
                label="Direct & Walk-In Share"
                value={`${reservationData.directShare}%`}
                highlight
              />
              <ReportKpiCard
                label="Cancellation Rate"
                value={`${reservationData.cancellationRate}%`}
              />
            </div>
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Categories</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by source"
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Sources</option>
                    {sourceOptions.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Statuses</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="checked_in">Checked In</option>
                    <option value="checked_out">Checked Out</option>
                    <option value="cancelled">Cancelled</option>
                  </Select>
                </>
              }
              columns={["Room Category", "Confirmed", "Walk-Ins", "Cancelled", "Avg Lead Time"]}
              rows={reservationData.rows}
              emptyText="No reservations found for the selected filters."
              footer={
                <div className="flex items-center justify-between">
                  <span className="text-xs text-on-surface-muted">
                    Showing {reservationData.filtered.length} matching booking records
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="cursor-pointer"
                  >
                    {showDetails ? "Hide Detailed Bookings" : "View Detailed Bookings"}
                  </Button>
                </div>
              }
            />
            {showDetails ? (
              <ReportTableCard
                filters={<span className="text-sm font-medium text-on-surface">Detailed Reservation Records</span>}
                columns={["Booking ID", "Guest", "Hotel", "Room", "Source", "Check-in", "Status"]}
                rows={reservationData.filtered.map((r) => [
                  r.bookingCode,
                  r.guestName,
                  r.hotelName,
                  `${r.roomNumber} · ${r.categoryName}`,
                  r.sourceLabel,
                  r.checkInDate,
                  r.statusLabel,
                ])}
                emptyText="No matching reservations."
              />
            ) : null}
          </>
        )}

        {kind === "occupancy" && (
          <>
            <ReportHeader
              title="Occupancy Reports"
              subtitle={`Room-night utilisation and Average Length of Stay (ALOS) across ${propertyLabel}'s ${REPORT_NUMBER.format(occupancyData.totalRooms)} rooms.`}
              onExport={handleExport}
            />
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Categories</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by floor"
                    value={floorFilter}
                    onChange={(e) => setFloorFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Floors</option>
                    {floorOptions.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </Select>
                </>
              }
              columns={["Category", "Available Room Nights", "Sold Room Nights", "Occupancy %", "ALOS"]}
              rows={occupancyData.rows}
              highlightColumnIndex={3}
              emptyText="No active rooms found for the selected filters."
              footer={
                <div className="flex items-center justify-between">
                  <span className="text-xs text-on-surface-muted">
                    {occupancyData.overlapping.length} active stay(s) overlapping {dateRange.startDate} to{" "}
                    {dateRange.endDate}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="cursor-pointer"
                  >
                    {showDetails ? "Hide Room Details" : "View Room Details"}
                  </Button>
                </div>
              }
            />
            {showDetails ? (
              <ReportTableCard
                filters={<span className="text-sm font-medium text-on-surface">Room Inventory Status</span>}
                columns={["Room", "Floor", "Category", "Rate", "Current Status"]}
                rows={hotelScopedRooms
                  .filter(
                    (r) =>
                      (categoryFilter === "all" || r.categoryName === categoryFilter) &&
                      (floorFilter === "all" || r.floor === floorFilter),
                  )
                  .map((r) => [
                    r.roomNumber,
                    r.floor,
                    r.categoryName,
                    REPORT_INR.format(r.nightlyRate),
                    r.status,
                  ])}
                emptyText="No rooms match the current filters."
              />
            ) : null}
          </>
        )}

        {kind === "revenue" && (
          <>
            <ReportHeader
              title="Revenue Reports"
              subtitle={`ADR, RevPAR, and category-wise room & incidental revenue performance at ${propertyLabel}.`}
              onExport={handleExport}
            />
            <div className="grid gap-gutter-lg sm:grid-cols-3">
              <ReportKpiCard
                label={`Total Revenue (${dateRange.label})`}
                value={REPORT_INR.format(revenueData.totalRevenue)}
              />
              <ReportKpiCard
                label="Blended ADR"
                value={REPORT_INR.format(revenueData.blendedAdr)}
                highlight
              />
              <ReportKpiCard label="RevPAR" value={REPORT_INR.format(revenueData.revpar)} />
            </div>
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Categories</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by source"
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Sources</option>
                    {sourceOptions.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by revenue type"
                    value={revenueTypeFilter}
                    onChange={(e) => setRevenueTypeFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Revenue Types</option>
                    <option value="room">Room Revenue Only</option>
                    <option value="incidentals">Taxes & Incidentals Only</option>
                  </Select>
                </>
              }
              columns={["Category", "Room Revenue", "Incidentals", "ADR", "RevPAR"]}
              rows={revenueData.rows}
              highlightLastColumn
              emptyText="No revenue data found for the selected filters."
              footer={
                <div className="flex items-center justify-between">
                  <span className="text-xs text-on-surface-muted">
                    {revenueData.activeReservations.length} revenue-generating booking(s)
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="cursor-pointer"
                  >
                    {showDetails ? "Hide Booking Breakdown" : "View Booking Breakdown"}
                  </Button>
                </div>
              }
            />
            {showDetails ? (
              <ReportTableCard
                filters={<span className="text-sm font-medium text-on-surface">Booking Revenue Breakdown</span>}
                columns={["Booking ID", "Guest", "Category", "Total Payable", "Advance Paid", "Balance Due"]}
                rows={revenueData.activeReservations.map((r) => [
                  r.bookingCode,
                  r.guestName,
                  r.categoryName,
                  REPORT_INR.format(r.totalPayable),
                  REPORT_INR.format(r.advanceAmount),
                  REPORT_INR.format(r.dueAmount),
                ])}
                emptyText="No active bookings in range."
              />
            ) : null}
          </>
        )}

        {kind === "ota" && (
          <>
            <ReportHeader
              title="OTA Reports"
              subtitle={`Channel-wise booking volume, commission deductions, and net payouts for ${propertyLabel}.`}
              onExport={handleExport}
            />
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by channel"
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Channels</option>
                    {channelOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Statuses</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="checked_in">Checked In</option>
                    <option value="checked_out">Checked Out</option>
                    <option value="cancelled">Cancelled</option>
                  </Select>
                </>
              }
              columns={["Channel Partner", "Bookings", "Cancelled", "Gross Revenue", "Commission", "Net Payout"]}
              rows={otaData.rows}
              highlightLastColumn
              emptyText="No OTA channels or bookings found for the selected filters."
              footer={
                <div className="flex items-center justify-between">
                  <span className="text-xs text-on-surface-muted">
                    {otaData.otaReservations.length} OTA booking(s) in range
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="cursor-pointer"
                  >
                    {showDetails ? "Hide Channel Details" : "View Channel Details"}
                  </Button>
                </div>
              }
            />
            {showDetails ? (
              <ReportTableCard
                filters={<span className="text-sm font-medium text-on-surface">OTA Channel Sync & Bookings</span>}
                columns={["Booking ID", "Channel", "Guest", "Room", "Check-in", "Gross", "Status"]}
                rows={otaData.otaReservations.map((r) => [
                  r.bookingCode,
                  r.channelLabel,
                  r.guestName,
                  r.roomLabel,
                  r.checkInDate,
                  REPORT_INR.format(Math.round(r.grossAmount)),
                  r.statusLabel,
                ])}
                emptyText="No OTA bookings found."
              />
            ) : null}
          </>
        )}

        {kind === "inspections" && (
          <>
            <ReportHeader
              title="Inspection Reports"
              subtitle="Room turnaround times, audit pass rates, and maintenance incident logs by floor."
              onExport={handleExport}
            />
            <ReportTableCard
              filters={
                <>
                  {periodSelect}
                  {hotelSelect}
                  <Select
                    aria-label="Filter by floor and category"
                    value={floorFilter}
                    onChange={(e) => setFloorFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Floors &amp; Categories</option>
                    {floorCategoryOptions.map((fc) => (
                      <option key={fc} value={fc}>
                        {fc}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by manager"
                    value={managerFilter}
                    onChange={(e) => setManagerFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Managers</option>
                    {managerOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter by outcome"
                    value={outcomeFilter}
                    onChange={(e) => setOutcomeFilter(e.target.value)}
                    className={REPORT_SELECT_CLASS}
                  >
                    <option value="all">All Outcomes</option>
                    <option value="passed">Passed / Verified</option>
                    <option value="pending">Pending</option>
                    <option value="flagged">Failed / Flagged</option>
                  </Select>
                </>
              }
              columns={[
                "Floor & Category",
                "Service Manager",
                `Inspections (${dateRange.label})`,
                "Items (Verified / Issues)",
                "Avg Turnaround",
                "Pass Rate",
              ]}
              rows={inspectionData.rows}
              highlightLastColumn
              emptyText="No room inspections recorded for the selected filters."
              footer={
                <div className="flex items-center justify-between">
                  <span className="text-xs text-on-surface-muted">
                    {inspectionData.filtered.length} inspection record(s)
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowDetails((prev) => !prev)}
                    className="cursor-pointer"
                  >
                    {showDetails ? "Hide Detailed Logs" : "View Detailed Logs"}
                  </Button>
                </div>
              }
            />
            {showDetails ? (
              <ReportTableCard
                filters={<span className="text-sm font-medium text-on-surface">Inspection Audit Logs</span>}
                columns={["Room", "Floor & Category", "Inspector", "Items", "Turnaround", "Outcome"]}
                rows={inspectionData.filtered.map((i) => [
                  i.roomNumber,
                  `${i.floor} • ${i.categoryName}`,
                  i.serviceManagerName,
                  `${i.verifiedItems}/${i.totalItems} verified${
                    i.damagedItems + i.missingItems > 0
                      ? ` · ${i.damagedItems} dmg, ${i.missingItems} miss`
                      : ""
                  }`,
                  formatTurnaround(i.turnaroundMinutes),
                  i.overallStatus,
                ])}
                emptyText="No inspection logs."
              />
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
