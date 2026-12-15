"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { BrandingTheme } from "@/lib/branding/theme";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  addDaysIso,
  computeRoomAvailabilityState,
  staysOverlap,
  type AllocationWindow,
  type BlockWindow,
  type RoomStatus,
} from "@/lib/rooms/rules";
import {
  formatInr,
  formatIstDate,
  formatIstDateTime,
  todayIsoDateIst,
} from "@/lib/utils/indian-format";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

type CategoryOption = {
  id: string;
  name: string;
  code: string;
  baseRate: string | number;
  totalRooms: number;
};

type AvailabilityRoom = {
  id: string;
  categoryId: string;
  status?: RoomStatus;
  availabilityState?: "available" | "reserved" | "occupied" | "blocked" | "cleaning" | "maintenance";
  state?: "available" | "reserved" | "occupied" | "blocked" | "cleaning" | "maintenance";
  isActive?: boolean;
  overlappingAllocations?: AllocationWindow[];
  overlappingBlocks?: BlockWindow[];
};

type DailyAvailabilityPoint = {
  date: string;
  available: number;
  occupied: number;
  blocked: number;
  cleaning: number;
  unassignedOta: number;
};

type OtaConnection = {
  id: string;
  hotelId: string;
  channelName: string;
  isSyncEnabled: boolean;
  status: string;
  lastSyncedAt: string | null;
};

type OtaMapping = {
  id: string;
  channelConnectionId: string;
  roomCategoryId: string;
  isActive: boolean;
};

type OtaSyncLog = {
  id: string;
  affectedCategoryId: string | null;
  triggerEvent: string;
  status: "success" | "failed" | "conflict" | "pending";
  payload?: Record<string, unknown>;
  createdAt: string;
};

type OtaReservationItem = {
  id: string;
  roomCategoryId: string | null;
  allocationId: string | null;
  checkInDate: string;
  checkOutDate: string;
  bookingStatus: "new" | "modified" | "cancelled";
};

type StopSellStatus = "open" | "low" | "stopped";

function deriveStopSell(opts: {
  isMultiDay: boolean;
  available: number;
  maxDailyAvailable: number;
  openNights: number;
  totalNights: number;
  totalAvailableRoomNights: number;
  totalCapacityRoomNights: number;
  physicalPool: number;
  manualStopSell: boolean;
}): {
  key: StopSellStatus;
  label: string;
  className: string;
} {
  if (opts.manualStopSell) {
    return {
      key: "stopped",
      label: "Stop-Sell",
      className: "bg-error-container text-on-error-container",
    };
  }
  if (opts.maxDailyAvailable <= 0) {
    return {
      key: "stopped",
      label: "Sold Out",
      className: "bg-error-container text-on-error-container",
    };
  }
  if (opts.isMultiDay && opts.openNights < opts.totalNights) {
    return {
      key: "low",
      label: `${opts.openNights}/${opts.totalNights} Open`,
      className: "bg-warning-container text-on-warning-container",
    };
  }
  const isLow = opts.isMultiDay
    ? opts.totalCapacityRoomNights > 0 &&
      opts.totalAvailableRoomNights < opts.totalCapacityRoomNights &&
      opts.totalAvailableRoomNights / opts.totalCapacityRoomNights <= 0.35
    : opts.physicalPool > 0 &&
      opts.available < opts.physicalPool &&
      (opts.available <= 1 || opts.available / opts.physicalPool <= 0.35);
  if (isLow) {
    return {
      key: "low",
      label: "Low",
      className: "bg-warning-container text-on-warning-container",
    };
  }
  return {
    key: "open",
    label: "Open",
    className: "bg-success-container text-on-success-container",
  };
}

function buildDateRange(start: string, end: string, maxDays = 60): string[] {
  const dates: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < maxDays) {
    dates.push(cursor);
    cursor = addDaysIso(cursor, 1);
    guard += 1;
  }
  return dates.length > 0 ? dates : [start];
}

function formatShortDayIst(iso: string): string {
  const dt = new Date(`${iso}T00:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

function formatCompactIstTime(iso: string | null): string {
  if (!iso) return "Never";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
  return `${time} IST`;
}

export function AvailabilitySyncClient({
  branding,
  userInitials,
}: {
  branding: BrandingTheme;
  userInitials: string;
}) {
  const todayIst = useMemo(() => todayIsoDateIst(), []);

  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<string>("");
  const [horizonMode, setHorizonMode] = useState<"1" | "7" | "30" | "custom">("1");
  const [customStartDate, setCustomStartDate] = useState<string>(todayIst);
  const [customEndDate, setCustomEndDate] = useState<string>(() => addDaysIso(todayIst, 7));
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [stopSellFilter, setStopSellFilter] = useState<string>("all");

  const hasActiveFilters =
    horizonMode !== "1" || categoryFilter !== "all" || stopSellFilter !== "all";

  function handleResetFilters() {
    setHorizonMode("1");
    setCustomStartDate(todayIst);
    setCustomEndDate(addDaysIso(todayIst, 7));
    setCategoryFilter("all");
    setStopSellFilter("all");
  }

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [rooms, setRooms] = useState<AvailabilityRoom[]>([]);
  const [connections, setConnections] = useState<OtaConnection[]>([]);
  const [mappings, setMappings] = useState<OtaMapping[]>([]);
  const [logs, setLogs] = useState<OtaSyncLog[]>([]);
  const [otaReservations, setOtaReservations] = useState<OtaReservationItem[]>([]);

  // Per-category OTA Cap inputs (empty string = use full central availability)
  const [otaCaps, setOtaCaps] = useState<Record<string, string>>({});
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Record<string, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [pushingAll, setPushingAll] = useState(false);
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [autoPushEnabled, setAutoPushEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = window.localStorage.getItem("vconvention_ota_autosync_5m");
    return saved === null ? true : saved === "true";
  });
  const autoPushBusyRef = useRef(false);
  const capTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const windowStart = horizonMode === "custom" ? customStartDate : todayIst;
  const windowEnd =
    horizonMode === "custom"
      ? customEndDate >= customStartDate
        ? customEndDate
        : customStartDate
      : addDaysIso(todayIst, Number(horizonMode) - 1);
  // room-availability API expects exclusive endDate > startDate
  const queryEndExclusive = addDaysIso(windowEnd, 1);

  const loadHotelAvailability = useCallback(
    async (hotelId: string, start: string, endExclusive: string) => {
      if (!hotelId) return;
      setLoading(true);
      try {
        const [catRes, availRes, connRes, mapRes, logRes, resvRes] = await Promise.all([
          fetch(`/api/room-categories?hotelId=${encodeURIComponent(hotelId)}&status=active`, {
            credentials: "same-origin",
          }),
          fetch(
            `/api/room-availability?hotelId=${encodeURIComponent(hotelId)}&startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(endExclusive)}`,
            { credentials: "same-origin" },
          ),
          fetch(`/api/ota/connections?hotelId=${encodeURIComponent(hotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota/mappings?hotelId=${encodeURIComponent(hotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota-sync?hotelId=${encodeURIComponent(hotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota/reservations?hotelId=${encodeURIComponent(hotelId)}`, {
            credentials: "same-origin",
          }),
        ]);

        const [catJson, availJson, connJson, mapJson, logJson, resvJson] = await Promise.all([
          catRes.json(),
          availRes.json(),
          connRes.json(),
          mapRes.json(),
          logRes.json(),
          resvRes.json(),
        ]);

        setCategories(catJson.ok ? (catJson.data.categories ?? []) : []);
        setRooms(availJson.ok ? (availJson.data.rooms ?? []) : []);
        setConnections(connJson.ok ? (connJson.data.connections ?? []) : []);
        setMappings(mapJson.ok ? (mapJson.data.mappings ?? []) : []);
        setLogs(logJson.ok ? (logJson.data.logs ?? []) : []);
        setOtaReservations(resvJson.ok ? (resvJson.data.reservations ?? []) : []);
      } catch {
        setBanner({ type: "error", text: "Failed to load availability synchronisation data." });
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const res = await fetch("/api/hotels?status=active", { credentials: "same-origin" });
      const json = await res.json();
      if (!active) return;
      if (res.ok && json.ok && Array.isArray(json.data?.hotels) && json.data.hotels.length > 0) {
        const list = json.data.hotels as HotelOption[];
        setHotels(list);
        setSelectedHotelId(list[0].id);
      } else {
        setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedHotelId) return;
    let active = true;
    async function load() {
      try {
        const [catRes, availRes, connRes, mapRes, logRes, resvRes] = await Promise.all([
          fetch(`/api/room-categories?hotelId=${encodeURIComponent(selectedHotelId)}&status=active`, {
            credentials: "same-origin",
          }),
          fetch(
            `/api/room-availability?hotelId=${encodeURIComponent(selectedHotelId)}&startDate=${encodeURIComponent(windowStart)}&endDate=${encodeURIComponent(queryEndExclusive)}`,
            { credentials: "same-origin" },
          ),
          fetch(`/api/ota/connections?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota/mappings?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota-sync?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota/reservations?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
        ]);
        const [catJson, availJson, connJson, mapJson, logJson, resvJson] = await Promise.all([
          catRes.json(),
          availRes.json(),
          connRes.json(),
          mapRes.json(),
          logRes.json(),
          resvRes.json(),
        ]);
        if (!active) return;
        setCategories(catJson.ok ? (catJson.data.categories ?? []) : []);
        setRooms(availJson.ok ? (availJson.data.rooms ?? []) : []);
        setConnections(connJson.ok ? (connJson.data.connections ?? []) : []);
        setMappings(mapJson.ok ? (mapJson.data.mappings ?? []) : []);
        setLogs(logJson.ok ? (logJson.data.logs ?? []) : []);
        setOtaReservations(resvJson.ok ? (resvJson.data.reservations ?? []) : []);
      } catch {
        if (active) {
          setBanner({ type: "error", text: "Failed to load availability synchronisation data." });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [selectedHotelId, windowStart, queryEndExclusive]);

  const activeConnectionIds = useMemo(
    () =>
      new Set(
        connections
          .filter((c) => c.isSyncEnabled && c.status !== "disabled")
          .map((c) => c.id),
      ),
    [connections],
  );
  const hasActiveConnections = activeConnectionIds.size > 0;

  // Clean up any pending OTA cap debounce timers on unmount
  useEffect(() => {
    const timers = capTimersRef.current;
    return () => {
      for (const timer of Object.values(timers)) {
        clearTimeout(timer);
      }
    };
  }, []);

  // Automatic background availability push every 5 minutes when Auto-Push is enabled
  useEffect(() => {
    if (!autoPushEnabled || !selectedHotelId || !hasActiveConnections) return;

    const timer = window.setInterval(async () => {
      if (document.visibilityState !== "visible" || autoPushBusyRef.current) return;
      autoPushBusyRef.current = true;
      try {
        const daysAhead = horizonMode === "custom" ? 30 : Math.max(Number(horizonMode), 14);
        const res = await fetch("/api/ota/auto-sync", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: selectedHotelId,
            daysAhead,
            includeRates: false,
            pullBookings: false,
          }),
        });
        if (res.ok) {
          await loadHotelAvailability(selectedHotelId, windowStart, queryEndExclusive);
        }
      } catch {
        // Silent retry on next 5m cycle
      } finally {
        autoPushBusyRef.current = false;
      }
    }, 5 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, [
    autoPushEnabled,
    selectedHotelId,
    hasActiveConnections,
    horizonMode,
    windowStart,
    queryEndExclusive,
    loadHotelAvailability,
  ]);

  function handleToggleAutoPush() {
    const next = !autoPushEnabled;
    setAutoPushEnabled(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("vconvention_ota_autosync_5m", String(next));
    }
  }

  const latestGlobalSync = useMemo(() => {
    const times = [
      ...connections.map((c) => c.lastSyncedAt).filter((v): v is string => Boolean(v)),
      ...logs.filter((l) => l.status === "success").map((l) => l.createdAt),
    ].sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return times[0] ?? null;
  }, [connections, logs]);

  const windowDates = useMemo(
    () => buildDateRange(windowStart, windowEnd, 60),
    [windowStart, windowEnd],
  );
  const isMultiDay = windowDates.length > 1;

  const matrixRows = useMemo(() => {
    return categories.map((cat) => {
      const catRooms = rooms.filter((r) => r.categoryId === cat.id);
      const catUnassignedOta = otaReservations.filter(
        (res) =>
          res.roomCategoryId === cat.id &&
          !res.allocationId &&
          res.bookingStatus !== "cancelled",
      );
      const physicalPool = catRooms.length || cat.totalRooms;

      const daily: DailyAvailabilityPoint[] = windowDates.map((date) => {
        const nextDate = addDaysIso(date, 1);
        let roomLevelAvailable = 0;
        let occupied = 0;
        let blocked = 0;
        let cleaning = 0;

        for (const r of catRooms) {
          const state =
            r.status !== undefined
              ? computeRoomAvailabilityState(
                  { id: r.id, status: r.status, isActive: r.isActive !== false },
                  date,
                  nextDate,
                  r.overlappingAllocations ?? [],
                  r.overlappingBlocks ?? [],
                  todayIst,
                )
              : (r.availabilityState ?? r.state ?? "available");

          if (state === "available") roomLevelAvailable += 1;
          else if (state === "occupied" || state === "reserved") occupied += 1;
          else if (state === "blocked" || state === "maintenance") blocked += 1;
          else if (state === "cleaning") cleaning += 1;
        }

        const unassignedOta = catUnassignedOta.filter((res) =>
          staysOverlap(res.checkInDate, res.checkOutDate, date, nextDate),
        ).length;

        return {
          date,
          available: Math.max(0, roomLevelAvailable - unassignedOta),
          occupied,
          blocked,
          cleaning,
          unassignedOta,
        };
      });

      const firstDay = daily[0] ?? {
        date: windowStart,
        available: 0,
        occupied: 0,
        blocked: 0,
        cleaning: 0,
        unassignedOta: 0,
      };
      const totalNights = daily.length;
      const openNights = daily.filter((d) => d.available > 0).length;
      const minDailyAvailable = Math.min(...daily.map((d) => d.available));
      const maxDailyAvailable = Math.max(...daily.map((d) => d.available));
      const totalAvailableRoomNights = daily.reduce((sum, d) => sum + d.available, 0);
      const totalCapacityRoomNights = physicalPool * totalNights;

      const available = isMultiDay ? maxDailyAvailable : firstDay.available;
      const occupiedOrReserved = firstDay.occupied;
      const blocked = firstDay.blocked;
      const cleaning = firstDay.cleaning;
      const unassignedOtaHolds = firstDay.unassignedOta;

      const mappedConnections = new Set(
        mappings
          .filter(
            (m) =>
              m.roomCategoryId === cat.id &&
              m.isActive &&
              activeConnectionIds.has(m.channelConnectionId),
          )
          .map((m) => m.channelConnectionId),
      ).size;

      // Check most recent category-specific log for manual stop-sell / cap state
      const latestCatSpecificLog = logs.find((l) => l.affectedCategoryId === cat.id);
      const manualStopSell = Boolean(
        latestCatSpecificLog?.payload &&
          latestCatSpecificLog.payload.stopSell === true &&
          latestCatSpecificLog.status === "success",
      );
      const lastCapValue =
        latestCatSpecificLog?.payload && typeof latestCatSpecificLog.payload.otaCap === "number"
          ? latestCatSpecificLog.payload.otaCap
          : null;

      const lastSyncAt = latestCatSpecificLog?.createdAt ?? latestGlobalSync;
      const stopSell = deriveStopSell({
        isMultiDay,
        available: firstDay.available,
        maxDailyAvailable,
        openNights,
        totalNights,
        totalAvailableRoomNights,
        totalCapacityRoomNights,
        physicalPool,
        manualStopSell,
      });

      return {
        category: cat,
        physicalPool,
        available,
        minDailyAvailable,
        maxDailyAvailable,
        openNights,
        totalNights,
        totalAvailableRoomNights,
        totalCapacityRoomNights,
        daily,
        occupiedOrReserved,
        blocked,
        cleaning,
        unassignedOtaHolds,
        mappedConnections,
        manualStopSell,
        lastCapValue,
        stopSell,
        lastSyncAt,
      };
    });
  }, [
    categories,
    rooms,
    otaReservations,
    windowDates,
    windowStart,
    isMultiDay,
    todayIst,
    mappings,
    activeConnectionIds,
    logs,
    latestGlobalSync,
  ]);

  const filteredRows = useMemo(() => {
    return matrixRows.filter((row) => {
      if (categoryFilter !== "all" && row.category.id !== categoryFilter) return false;
      if (stopSellFilter !== "all" && row.stopSell.key !== stopSellFilter) return false;
      return true;
    });
  }, [matrixRows, categoryFilter, stopSellFilter]);

  const totalPhysical = matrixRows.reduce((sum, r) => sum + r.physicalPool, 0);
  const totalAvailable = matrixRows.reduce((sum, r) => sum + r.available, 0);
  const totalAvailableRoomNights = matrixRows.reduce(
    (sum, r) => sum + r.totalAvailableRoomNights,
    0,
  );
  const totalCapacityRoomNights = matrixRows.reduce(
    (sum, r) => sum + r.totalCapacityRoomNights,
    0,
  );
  const lowOrStoppedCount = matrixRows.filter(
    (r) => r.stopSell.key === "low" || r.stopSell.key === "stopped",
  ).length;

  async function handlePushAllAvailability() {
    if (!selectedHotelId) return;
    setPushingAll(true);
    setBanner(null);
    try {
      const daysAhead = horizonMode === "custom" ? 30 : Math.max(Number(horizonMode), 14);
      const res = await fetch("/api/ota/auto-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: selectedHotelId,
          daysAhead,
          includeRates: false,
          pullBookings: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Availability push failed." });
        return;
      }
      setBanner({
        type: "success",
        text: `Pushed live availability (${daysAhead}d horizon) to ${json.data.syncedCount} active channel(s).`,
      });
      await loadHotelAvailability(selectedHotelId, windowStart, queryEndExclusive);
    } finally {
      setPushingAll(false);
    }
  }

  async function handleCategoryAction(
    categoryId: string,
    categoryName: string,
    options: { stopSell: boolean; overrideCapRaw?: string },
  ) {
    if (!selectedHotelId) return;
    setBusyCategoryId(categoryId);
    setBanner(null);
    try {
      const rawCap = (
        options.overrideCapRaw !== undefined ? options.overrideCapRaw : (otaCaps[categoryId] ?? "")
      ).trim();
      const parsedCap =
        !options.stopSell && rawCap !== "" && Number.isFinite(Number(rawCap))
          ? Math.max(0, Math.floor(Number(rawCap)))
          : null;

      const res = await fetch("/api/ota/availability-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: selectedHotelId,
          roomCategoryId: categoryId,
          startDate: windowStart,
          endDate: windowEnd,
          stopSell: options.stopSell,
          otaCap: parsedCap,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Availability action failed." });
        return;
      }

      const modeLabel = json.data.mode === "live" ? "Channex Live" : "Simulated";
      setBanner({
        type: "success",
        text: options.stopSell
          ? `Stop-Sell activated for ${categoryName} (${formatIstDate(windowStart)} – ${formatIstDate(windowEnd)}) on ${json.data.pushedChannels} channel(s) [${modeLabel}].`
          : parsedCap !== null
            ? `Auto-pushed OTA Cap (${parsedCap} room max) for ${categoryName} (${formatIstDate(windowStart)} – ${formatIstDate(windowEnd)}) [${modeLabel}].`
            : `Auto-pushed full central availability for ${categoryName} (${formatIstDate(windowStart)} – ${formatIstDate(windowEnd)}) [${modeLabel}].`,
      });
      await loadHotelAvailability(selectedHotelId, windowStart, queryEndExclusive);
    } catch {
      setBanner({ type: "error", text: "Network error while pushing availability." });
    } finally {
      setBusyCategoryId(null);
    }
  }

  function handleOtaCapChange(
    categoryId: string,
    categoryName: string,
    nextValue: string,
    mappedConnections: number,
  ) {
    setOtaCaps((prev) => ({
      ...prev,
      [categoryId]: nextValue,
    }));

    if (capTimersRef.current[categoryId]) {
      clearTimeout(capTimersRef.current[categoryId]);
    }
    if (mappedConnections === 0) return;

    capTimersRef.current[categoryId] = setTimeout(() => {
      delete capTimersRef.current[categoryId];
      void handleCategoryAction(categoryId, categoryName, {
        stopSell: false,
        overrideCapRaw: nextValue,
      });
    }, 700);
  }

  return (
    <DashboardShell
      branding={branding}
      activeHref="/dashboard/availability-sync"
      userInitials={userInitials}
    >
      <div className="mx-auto w-full max-w-7xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
              Availability Synchronisation
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Control central room availability, OTA allocation caps, and instant Stop-Sell across
              connected Channex channels ({formatIstDate(todayIst)} IST).
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap shrink-0 items-center gap-3">
            <Select
              aria-label="Select Hotel"
              value={selectedHotelId}
              disabled={hotels.length === 0}
              onChange={(e) => {
                setCategoryFilter("all");
                setSelectedHotelId(e.target.value);
              }}
              className="w-44 max-w-[180px] truncate text-sm"
            >
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>

            <button
              type="button"
              role="switch"
              aria-checked={autoPushEnabled}
              onClick={handleToggleAutoPush}
              title="Automatically push live availability to Channex every 5 minutes and on every OTA Cap change"
              className="cursor-pointer inline-flex items-center gap-2 h-10 px-3 rounded-control border border-border bg-surface-card hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
            >
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                  autoPushEnabled ? "bg-primary" : "bg-border"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
                    autoPushEnabled ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </span>
              <span className="text-sm font-medium text-on-surface">Auto-Push (5m)</span>
            </button>

            <button
              type="button"
              disabled={pushingAll || activeConnectionIds.size === 0}
              onClick={() => void handlePushAllAvailability()}
              className="inline-flex h-10 shrink-0 cursor-pointer whitespace-nowrap items-center gap-2 rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pushingAll ? "Syncing..." : "Sync Now"}
            </button>
          </div>
        </div>

        {banner ? (
          <div
            className={`flex items-center justify-between rounded-card border px-4 py-3 text-sm ${
              banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="ml-4 text-xs font-medium underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Physical Inventory Pool
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {totalPhysical}
            </p>
            <p className="mt-1 text-xs text-on-surface-muted">
              Across {categories.length} room categor{categories.length === 1 ? "y" : "ies"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Available ({isMultiDay ? `${windowDates.length} Nights` : "Today IST"})
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {isMultiDay ? (
                <>
                  {totalAvailableRoomNights}
                  <span className="ml-1 text-sm font-normal text-on-surface-muted">
                    / {totalCapacityRoomNights} rm-nights
                  </span>
                </>
              ) : (
                totalAvailable
              )}
            </p>
            <p className="mt-1 text-xs text-on-success-container">
              {isMultiDay
                ? `${formatIstDate(windowStart)} – ${formatIstDate(windowEnd)}`
                : "Central inventory authoritative"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Active OTA Channels
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {activeConnectionIds.size}
            </p>
            <p className="mt-1 truncate text-xs text-on-surface-muted">
              {latestGlobalSync ? `Last sync: ${formatIstDateTime(latestGlobalSync)}` : "Not synced yet"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Low / Stop-Sell Alerts
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {lowOrStoppedCount}
            </p>
            <p
              className={`mt-1 text-xs ${
                lowOrStoppedCount > 0 ? "text-on-warning-container" : "text-on-success-container"
              }`}
            >
              {lowOrStoppedCount > 0
                ? "Categories stopped or at ≤2 rooms"
                : "Healthy availability across categories"}
            </p>
          </div>
        </div>

        {/* Allocation Matrix Table */}
        <section
          aria-label="Inventory Allocation Matrix"
          className="rounded-card border border-border bg-surface-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label="Filter by Date Horizon"
                value={horizonMode}
                onChange={(e) => setHorizonMode(e.target.value as "1" | "7" | "30" | "custom")}
                className="text-sm"
              >
                <option value="1">Today ({formatIstDate(todayIst)})</option>
                <option value="7">Next 7 Days</option>
                <option value="30">Next 30 Days</option>
                <option value="custom">Custom Date Range</option>
              </Select>

              {horizonMode === "custom" ? (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    aria-label="Start Date"
                    value={customStartDate}
                    min={todayIst}
                    onChange={(e) => {
                      setCustomStartDate(e.target.value);
                      if (e.target.value > customEndDate) setCustomEndDate(e.target.value);
                    }}
                    className="h-10 rounded-control border border-border bg-surface px-2.5 text-sm text-on-surface"
                  />
                  <span className="text-xs text-on-surface-muted">to</span>
                  <input
                    type="date"
                    aria-label="End Date"
                    value={customEndDate}
                    min={customStartDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="h-10 rounded-control border border-border bg-surface px-2.5 text-sm text-on-surface"
                  />
                </div>
              ) : null}

              <Select
                aria-label="Filter by Room Category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="text-sm"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by Stop-Sell Status"
                value={stopSellFilter}
                onChange={(e) => setStopSellFilter(e.target.value)}
                className="text-sm"
              >
                <option value="all">All Stop-Sell Statuses</option>
                <option value="open">Open</option>
                <option value="low">Low Threshold</option>
                <option value="stopped">Stopped</option>
              </Select>

              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={!hasActiveFilters}
                onClick={handleResetFilters}
              >
                Reset Filters
              </Button>
            </div>

            <Link
              href="/dashboard/sync-monitor"
              className="text-xs font-medium text-primary hover:underline"
            >
              View Full Sync Monitor →
            </Link>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              Loading room availability matrix...
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              No room categories match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface text-[11px] uppercase text-on-surface-muted">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-3">Room Category</th>
                    <th className="whitespace-nowrap px-3 py-3">Pool</th>
                    <th className="whitespace-nowrap px-3 py-3">Avail.</th>
                    <th className="whitespace-nowrap px-3 py-3">OTA Cap</th>
                    <th className="whitespace-nowrap px-3 py-3">Mapped</th>
                    <th className="whitespace-nowrap px-3 py-3">Status</th>
                    <th className="whitespace-nowrap px-3 py-3">Synced (IST)</th>
                    <th className="whitespace-nowrap px-3 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredRows.map((row) => {
                    const isBusy = busyCategoryId === row.category.id;
                    const isExpanded = Boolean(expandedCategoryIds[row.category.id]);
                    const capValue =
                      otaCaps[row.category.id] !== undefined
                        ? otaCaps[row.category.id]
                        : row.lastCapValue !== null
                          ? String(row.lastCapValue)
                          : "";

                    return (
                      <Fragment key={row.category.id}>
                        <tr className="hover:bg-surface/60">
                          <td className="px-3 py-3">
                            <p className="font-medium text-on-surface">{row.category.name}</p>
                            <p className="text-xs text-on-surface-muted">
                              {row.category.code} • {formatInr(row.category.baseRate)}
                            </p>
                            {isMultiDay ? (
                              <div className="mt-1.5 flex items-center gap-2">
                                <div
                                  className="flex items-center gap-0.5"
                                  aria-label={`Daily availability strip for ${row.category.name}`}
                                >
                                  {row.daily.map((d) => {
                                    const reservedTotal =
                                      d.occupied + d.unassignedOta + d.blocked + d.cleaning;
                                    const barColor =
                                      d.available <= 0
                                        ? "bg-rose-500"
                                        : d.available < row.physicalPool
                                          ? "bg-amber-400"
                                          : "bg-emerald-500";
                                    return (
                                      <span
                                        key={d.date}
                                        title={`${formatShortDayIst(d.date)}: ${d.available}/${row.physicalPool} free${reservedTotal > 0 ? ` · ${reservedTotal} reserved/held` : ""}`}
                                        className={`inline-block h-2.5 rounded-[2px] ${
                                          row.daily.length > 14 ? "w-1" : "w-2"
                                        } ${barColor}`}
                                      />
                                    );
                                  })}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCategoryIds((prev) => ({
                                      ...prev,
                                      [row.category.id]: !prev[row.category.id],
                                    }))
                                  }
                                  className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                                >
                                  {isExpanded ? "Hide dates ▲" : "Dates ▾"}
                                </button>
                              </div>
                            ) : null}
                          </td>
                          <td
                            className="whitespace-nowrap px-3 py-3 tabular-nums text-on-surface-muted"
                            title={
                              isMultiDay
                                ? `${row.physicalPool} physical rooms · ${row.totalCapacityRoomNights} total room-nights across ${row.totalNights} days`
                                : `${row.occupiedOrReserved} occupied/reserved · ${row.blocked} blocked/maintenance${row.cleaning > 0 ? ` · ${row.cleaning} cleaning` : ""}${row.unassignedOtaHolds > 0 ? ` · ${row.unassignedOtaHolds} unassigned OTA hold(s)` : ""}`
                            }
                          >
                            <span className="font-medium text-on-surface">{row.physicalPool}</span>
                            {isMultiDay ? (
                              <span className="ml-1 text-[11px]">
                                ({row.openNights}/{row.totalNights}d free)
                              </span>
                            ) : (
                              <span className="ml-1 text-[11px]">
                                ({row.occupiedOrReserved}o/{row.blocked}b
                                {row.cleaning > 0 ? `/${row.cleaning}c` : ""}
                                {row.unassignedOtaHolds > 0 ? `/${row.unassignedOtaHolds}u` : ""})
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 tabular-nums text-on-surface">
                            {isMultiDay ? (
                              <div>
                                <span className="font-semibold">
                                  {row.minDailyAvailable === row.maxDailyAvailable
                                    ? row.maxDailyAvailable
                                    : `${row.minDailyAvailable}–${row.maxDailyAvailable}`}
                                </span>
                                <span className="ml-0.5 text-[11px] text-on-surface-muted">/night</span>
                                <p className="text-[11px] text-on-surface-muted">
                                  {row.totalAvailableRoomNights}/{row.totalCapacityRoomNights} rn
                                </p>
                              </div>
                            ) : (
                              <span className="font-semibold">{row.available}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              aria-label={`OTA cap for ${row.category.name}`}
                              title="Changes auto-push to Channex immediately"
                              value={capValue}
                              placeholder={String(row.available)}
                              onKeyDown={(e) => {
                                if (
                                  e.ctrlKey ||
                                  e.metaKey ||
                                  e.altKey ||
                                  e.key.length > 1
                                ) {
                                  return;
                                }
                                if (!/^[0-9]$/.test(e.key)) {
                                  e.preventDefault();
                                }
                              }}
                              onChange={(e) => {
                                const digitsOnly = e.target.value.replace(/\D/g, "");
                                handleOtaCapChange(
                                  row.category.id,
                                  row.category.name,
                                  digitsOnly,
                                  row.mappedConnections,
                                );
                              }}
                              className="h-8 w-16 rounded-control border border-border bg-surface px-2 text-xs tabular-nums text-on-surface placeholder:text-on-surface-muted"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-on-surface">
                            {row.mappedConnections > 0 ? (
                              <span className="inline-flex rounded-full bg-primary-container px-2 py-0.5 text-xs font-medium text-primary">
                                {row.mappedConnections} active
                              </span>
                            ) : (
                              <Link
                                href="/dashboard/room-rate-mapping"
                                className="text-xs font-medium text-amber-700 hover:underline"
                              >
                                Not mapped
                              </Link>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${row.stopSell.className}`}
                            >
                              {row.stopSell.label}
                            </span>
                          </td>
                          <td
                            title={row.lastSyncAt ? formatIstDateTime(row.lastSyncAt) : "Never"}
                            className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-on-surface-muted"
                          >
                            {formatCompactIstTime(row.lastSyncAt)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              {isBusy ? (
                                <span className="text-[11px] font-medium text-primary">
                                  Auto-syncing...
                                </span>
                              ) : null}
                              <button
                                type="button"
                                disabled={isBusy || row.mappedConnections === 0}
                                onClick={() =>
                                  void handleCategoryAction(row.category.id, row.category.name, {
                                    stopSell: !row.manualStopSell,
                                  })
                                }
                                className={`h-8 cursor-pointer rounded-control px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                  row.manualStopSell
                                    ? "bg-success-container text-on-success-container hover:opacity-90"
                                    : "border border-rose-200 text-rose-700 hover:bg-rose-50"
                                }`}
                              >
                                {row.manualStopSell ? "Re-Open" : "Stop-Sell"}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isMultiDay && isExpanded ? (
                          <tr className="bg-surface/40">
                            <td colSpan={8} className="px-4 py-3">
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-muted">
                                <span className="font-medium text-on-surface">
                                  Day-by-Day Schedule — {row.category.name} ({row.totalNights} nights)
                                </span>
                                <div className="flex items-center gap-3">
                                  <span className="inline-flex items-center gap-1">
                                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                    Free
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                                    Partial
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                                    Sold Out / Reserved
                                  </span>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10">
                                {row.daily.map((d) => {
                                  const reservedCount = d.occupied + d.unassignedOta;
                                  const blockedCount = d.blocked + d.cleaning;
                                  const tone =
                                    d.available <= 0
                                      ? "border-rose-200 bg-rose-50 text-rose-800"
                                      : d.available < row.physicalPool
                                        ? "border-amber-200 bg-amber-50 text-amber-900"
                                        : "border-emerald-200 bg-emerald-50 text-emerald-900";
                                  return (
                                    <div
                                      key={d.date}
                                      title={`${formatIstDate(d.date)} · ${d.available} free · ${reservedCount} reserved · ${blockedCount} blocked/cleaning`}
                                      className={`rounded-control border px-2 py-1.5 text-[11px] tabular-nums ${tone}`}
                                    >
                                      <p className="font-semibold">{formatShortDayIst(d.date)}</p>
                                      <p className="mt-0.5 text-[10px]">
                                        {d.available <= 0
                                          ? reservedCount > 0
                                            ? `Reserved (${reservedCount})`
                                            : "Blocked"
                                          : `${d.available}/${row.physicalPool} free`}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
