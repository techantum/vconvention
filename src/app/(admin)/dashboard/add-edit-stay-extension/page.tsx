"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Select } from "@/components/ui/select";

type HotelOptionDto = {
  id: string;
  name: string;
  code: string;
  checkOutTime: string;
};

type CategoryOptionDto = {
  id: string;
  hotelId: string;
  name: string;
  baseRate: number;
};

type CheckedInStayOptionDto = {
  bookingKind: "walk_in" | "allocation";
  bookingId: string;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  checkInDate: string;
  currentCheckoutDate: string;
  currentCheckoutTime24: string;
  currentCheckoutTime12: string;
  applicableNightlyRate: number;
};

type FreeExtensionRoomDto = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: string;
  isSameRoom: boolean;
  label: string;
};

type PreviewResultDto = {
  extraNights: number;
  nightlyRate: number;
  additionalTariff: number;
  additionalGst: number;
  additionalCharges: number;
  sameRoomAvailable: boolean;
  sameRoomConflictReason: string | null;
  availableRooms: FreeExtensionRoomDto[];
  availabilityKey: "same-room" | "transfer" | "unavailable";
  availabilityLabel: string;
};

type StayExtensionDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  walkInBookingId: string | null;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  originalRoomId: string;
  originalRoomNumber: string;
  assignedRoomId: string;
  assignedRoomNumber: string;
  previousCheckoutDate: string;
  previousCheckoutTime: string;
  requestedCheckoutDate: string;
  requestedCheckoutTime: string;
  extraNights: number;
  nightlyRate: number;
  additionalTariff: number;
  additionalGst: number;
  additionalCharges: number;
  availabilityKey: "same-room" | "transfer" | "unavailable";
  availabilityLabel: string;
  availabilityTone: "success" | "warning" | "error";
  status: "pending" | "confirmed" | "rejected";
  statusLabel: string;
  statusTone: "warning" | "success" | "error";
  remarks: string | null;
  rejectionReason: string | null;
  requestedByName: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  createdAt: string;
};

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: Array<{ message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status, body?.error?.code);
  }
  return body.data;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatDateShort(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime12(time24: string): string {
  const [hRaw, mRaw] = time24.split(":");
  const h24 = Number(hRaw);
  const mins = (mRaw ?? "00").slice(0, 2).padStart(2, "0");
  if (!Number.isFinite(h24)) return time24;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${meridiem}`;
}

function formatDateTimeDisplay(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function historyStatusBadgeClass(status: "pending" | "confirmed" | "rejected"): string {
  if (status === "confirmed") {
    return "inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
  }
  if (status === "rejected") {
    return "inline-flex items-center px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm";
  }
  return "inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
}

function addOneDay(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

type FieldErrorKey =
  | "hotelId"
  | "categoryId"
  | "bookingId"
  | "requestedCheckoutDate"
  | "requestedCheckoutTime"
  | "assignedRoomId";

function fieldBorderClass(hasError: boolean): string {
  return hasError
    ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
    : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20";
}

function renderFieldError(message?: string, id?: string) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      data-design-text-token="supporting-sm"
      className="font-supporting text-supporting-sm text-on-error-container"
    >
      {message}
    </p>
  );
}

function StayExtensionFormInner({
  queryId,
  queryHotelId,
  initialEditRequested,
  isHistoryMode,
}: {
  queryId: string;
  queryHotelId: string;
  initialEditRequested: boolean;
  isHistoryMode: boolean;
}) {
  const router = useRouter();

  const [isEditMode, setIsEditMode] = useState(initialEditRequested);
  const [editingId, setEditingId] = useState<string | null>(queryId || null);
  const [editingExtension, setEditingExtension] = useState<StayExtensionDto | null>(null);
  const [historyItems, setHistoryItems] = useState<StayExtensionDto[]>([]);
  const [historyLoading, setHistoryLoading] = useState(isHistoryMode);
  const [hasActiveStay, setHasActiveStay] = useState(true);

  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [categories, setCategories] = useState<CategoryOptionDto[]>([]);
  const [checkedInStays, setCheckedInStays] = useState<CheckedInStayOptionDto[]>([]);

  const [hotelId, setHotelId] = useState(queryHotelId);
  const [categoryId, setCategoryId] = useState("");
  const [selectedBookingKey, setSelectedBookingKey] = useState("");
  const [requestedCheckoutDate, setRequestedCheckoutDate] = useState("");
  const [requestedCheckoutTime, setRequestedCheckoutTime] = useState("11:00");
  const [assignedRoomId, setAssignedRoomId] = useState("");
  const [remarks, setRemarks] = useState("");

  const [rawPreview, setPreview] = useState<PreviewResultDto | null>(null);
  const [rawPreviewLoading, setPreviewLoading] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldErrorKey, string>>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const clearFieldError = useCallback((key: FieldErrorKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  useEffect(() => {
    document.title = `${
      isHistoryMode
        ? "Stay Extension History"
        : isEditMode
          ? "Edit Stay Extension"
          : "Add Stay Extension"
    } — VCONVENTION Super Admin`;
  }, [isEditMode, isHistoryMode]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (notifRef.current && target && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && target && !profileRef.current.contains(target)) setProfileOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSidebarOpen(false);
        if (rejectModalOpen && !isSaving) setRejectModalOpen(false);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [rejectModalOpen, isSaving]);

  useEffect(() => {
    let active = true;

    async function load() {
      if (isHistoryMode && queryId) {
        try {
          const detail = await apiJson<{
            extension: StayExtensionDto;
            bookingHistory: StayExtensionDto[];
            activeStay: CheckedInStayOptionDto | null;
          }>(`/api/stay-extensions/${encodeURIComponent(queryId)}`);
          if (!active) return;
          setEditingExtension(detail.extension);
          setHistoryItems(
            detail.bookingHistory && detail.bookingHistory.length > 0
              ? detail.bookingHistory
              : [detail.extension],
          );
        } finally {
          if (active) setHistoryLoading(false);
        }
        return;
      }

      const ws = await apiJson<{
        hotels: HotelOptionDto[];
        categories: CategoryOptionDto[];
        checkedInStays: CheckedInStayOptionDto[];
      }>("/api/stay-extensions");

      if (!active) return;
      setHotels(ws.hotels ?? []);
      setCategories(ws.categories ?? []);
      setCheckedInStays(ws.checkedInStays ?? []);

      if (initialEditRequested && queryId) {
        const detail = await apiJson<{
          extension: StayExtensionDto;
          bookingHistory: StayExtensionDto[];
          activeStay: CheckedInStayOptionDto | null;
        }>(`/api/stay-extensions/${encodeURIComponent(queryId)}`);
        if (!active) return;

        const ext = detail.extension;
        setIsEditMode(true);
        setEditingId(ext.id);
        setEditingExtension(ext);
        setHasActiveStay(Boolean(detail.activeStay));
        setHotelId(ext.hotelId);
        setCategoryId(ext.categoryId);
        if (detail.activeStay) {
          setSelectedBookingKey(`${detail.activeStay.bookingKind}:${detail.activeStay.bookingId}`);
        }
        setRequestedCheckoutDate(ext.requestedCheckoutDate);
        setRequestedCheckoutTime(ext.requestedCheckoutTime || "11:00");
        setAssignedRoomId(ext.assignedRoomId);
        setRemarks(ext.remarks ?? "");
      } else if (!initialEditRequested && queryHotelId && ws.hotels.some((h) => h.id === queryHotelId)) {
        setHotelId(queryHotelId);
      }
    }

    void load().catch((err: unknown) => {
      if (!active) return;
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load stay extension workspace.");
    });

    return () => {
      active = false;
    };
  }, [initialEditRequested, isHistoryMode, queryHotelId, queryId, router]);

  const hotelCategories = useMemo(() => {
    if (!hotelId) return [];
    return categories.filter((c) => c.hotelId === hotelId);
  }, [categories, hotelId]);

  const categoryCheckedInStays = useMemo(() => {
    return checkedInStays.filter(
      (stay) =>
        (!hotelId || stay.hotelId === hotelId) && (!categoryId || stay.categoryId === categoryId),
    );
  }, [checkedInStays, hotelId, categoryId]);

  const selectedStay = useMemo(() => {
    if (!selectedBookingKey) return null;
    const [kind, id] = selectedBookingKey.split(":");
    return checkedInStays.find((s) => s.bookingKind === kind && s.bookingId === id) ?? null;
  }, [checkedInStays, selectedBookingKey]);

  const isLockedRecord =
    isEditMode &&
    editingExtension !== null &&
    (editingExtension.status === "rejected" || !hasActiveStay);

  const baselineCheckoutDate =
    isEditMode && editingExtension
      ? editingExtension.previousCheckoutDate
      : selectedStay?.currentCheckoutDate ?? "";
  const baselineCheckoutTime24 =
    isEditMode && editingExtension
      ? editingExtension.previousCheckoutTime
      : selectedStay?.currentCheckoutTime24 ?? "11:00";

  const preview =
    isLockedRecord || !selectedStay || !requestedCheckoutDate || !requestedCheckoutTime
      ? null
      : rawPreview;
  const previewLoading = Boolean(
    !isLockedRecord &&
      selectedStay &&
      requestedCheckoutDate &&
      requestedCheckoutTime &&
      rawPreviewLoading,
  );

  useEffect(() => {
    if (
      isHistoryMode ||
      isLockedRecord ||
      !selectedStay ||
      !requestedCheckoutDate ||
      !requestedCheckoutTime
    ) {
      return;
    }

    let cancelled = false;
    const params = new URLSearchParams({
      preview: "true",
      bookingKind: selectedStay.bookingKind,
      bookingId: selectedStay.bookingId,
      requestedCheckoutDate,
      requestedCheckoutTime,
      ...(isEditMode && editingId ? { extensionId: editingId } : {}),
    });

    async function fetchPreview() {
      await Promise.resolve();
      if (cancelled) return;
      setPreviewLoading(true);
      try {
        const data = await apiJson<PreviewResultDto>(`/api/stay-extensions?${params.toString()}`);
        if (cancelled) return;
        setPreview(data);
        setErrorBanner(null);
        setAssignedRoomId((prev) => {
          if (prev && data.availableRooms.some((r) => r.id === prev)) {
            return prev;
          }
          return data.availableRooms[0]?.id ?? "";
        });
      } catch (err: unknown) {
        if (cancelled) return;
        setPreview(null);
        setAssignedRoomId("");
        if (err instanceof ApiRequestError) {
          setErrorBanner(err.message);
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }

    void fetchPreview();

    return () => {
      cancelled = true;
    };
  }, [
    isHistoryMode,
    isLockedRecord,
    isEditMode,
    editingId,
    selectedStay,
    requestedCheckoutDate,
    requestedCheckoutTime,
  ]);

  function validateBeforeSubmit(): boolean {
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {};
    if (!hotelId) nextErrors.hotelId = "Please select a hotel / organization.";
    if (!categoryId) nextErrors.categoryId = "Please select a room category.";
    if (!selectedStay) nextErrors.bookingId = "Please select a checked-in room & guest stay.";
    if (!requestedCheckoutDate) {
      nextErrors.requestedCheckoutDate = "Requested checkout date is required.";
    } else if (baselineCheckoutDate && requestedCheckoutDate < baselineCheckoutDate) {
      nextErrors.requestedCheckoutDate =
        "Requested checkout date cannot be earlier than current checkout date.";
    }
    if (!requestedCheckoutTime) {
      nextErrors.requestedCheckoutTime = "Requested checkout time is required.";
    } else if (
      baselineCheckoutDate &&
      requestedCheckoutDate === baselineCheckoutDate &&
      requestedCheckoutTime <= baselineCheckoutTime24
    ) {
      nextErrors.requestedCheckoutTime =
        "Requested checkout time must be later than current checkout time.";
    }
    if (!assignedRoomId) {
      nextErrors.assignedRoomId =
        preview && preview.availableRooms.length === 0
          ? "No unreserved rooms are available for the requested dates."
          : "Please select an available room for the extension.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return false;
    }
    setFieldErrors({});
    return true;
  }

  async function submitCreateOrAction(immediateAction: "pending" | "approve") {
    if (isSaving || isLockedRecord) return;
    setErrorBanner(null);
    if (!validateBeforeSubmit() || !selectedStay) return;

    setIsSaving(true);
    try {
      if (isEditMode && editingId) {
        await apiJson<{ extension: StayExtensionDto }>(
          `/api/stay-extensions/${encodeURIComponent(editingId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: immediateAction === "approve" ? "approve" : "update",
              assignedRoomId,
              requestedCheckoutDate,
              requestedCheckoutTime,
              remarks: remarks.trim() || undefined,
            }),
          },
        );
      } else {
        await apiJson<{ extension: StayExtensionDto }>("/api/stay-extensions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId,
            categoryId,
            bookingKind: selectedStay.bookingKind,
            bookingId: selectedStay.bookingId,
            assignedRoomId,
            requestedCheckoutDate,
            requestedCheckoutTime,
            remarks: remarks.trim() || undefined,
            immediateAction,
          }),
        });
      }

      const successMessage = isEditMode
        ? "Stay extension updated."
        : immediateAction === "approve"
          ? "Stay extension confirmed and booking updated."
          : "Stay extension request saved.";
      try {
        window.sessionStorage.setItem("vconvention.stayExtensions.flashToast", successMessage);
      } catch {
        // Ignore storage restrictions
      }
      showToast(successMessage);
      router.replace("/dashboard/stay-extensions");
    } catch (err: unknown) {
      setIsSaving(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to save stay extension.");
    }
  }

  async function handleConfirmReject() {
    if (!editingId || isSaving) return;
    setIsSaving(true);
    setErrorBanner(null);
    try {
      await apiJson<{ extension: StayExtensionDto }>(
        `/api/stay-extensions/${encodeURIComponent(editingId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reject",
            rejectionReason: rejectionReason.trim() || undefined,
            remarks: remarks.trim() || undefined,
          }),
        },
      );
      setRejectModalOpen(false);
      const rejectMessage = "Stay extension request rejected.";
      try {
        window.sessionStorage.setItem("vconvention.stayExtensions.flashToast", rejectMessage);
      } catch {
        // Ignore storage restrictions
      }
      showToast(rejectMessage);
      router.replace("/dashboard/stay-extensions");
    } catch (err: unknown) {
      setIsSaving(false);
      setRejectModalOpen(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to reject request.");
    }
  }

  function handleLogout(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).finally(() => {
      router.replace("/login");
    });
  }

  const displayCurrentCheckout =
    isEditMode && editingExtension
      ? `${formatDateShort(editingExtension.previousCheckoutDate)} • ${formatTime12(editingExtension.previousCheckoutTime)}`
      : selectedStay
        ? `${formatDateShort(selectedStay.currentCheckoutDate)} • ${selectedStay.currentCheckoutTime12}`
        : "";

  const displayBookingCode =
    selectedStay?.bookingCode ?? editingExtension?.bookingCode ?? "";
  const displayGuestName =
    selectedStay?.guestName ?? editingExtension?.guestName ?? "";
  const displayExtraNights = preview
    ? preview.extraNights
    : editingExtension?.extraNights ?? 0;
  const displayNightlyRate = preview
    ? preview.nightlyRate
    : editingExtension?.nightlyRate ?? selectedStay?.applicableNightlyRate ?? 0;
  const displayTariff = preview
    ? preview.additionalTariff
    : editingExtension?.additionalTariff ?? 0;
  const displayGst = preview
    ? preview.additionalGst
    : editingExtension?.additionalGst ?? 0;
  const displayTotalCharges = preview
    ? preview.additionalCharges
    : editingExtension?.additionalCharges ?? 0;

  return (
    <div className="min-h-screen flex bg-surface overflow-x-clip">
      <AdminSidebar
        activeHref="/dashboard/stay-extensions"
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-surface-card border-b border-border px-gutter-lg sm:px-gutter-xl flex items-center justify-between lg:justify-end gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-gutter-sm lg:hidden">
            <button
              id="mobile-menu-btn"
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileSidebarOpen}
              aria-controls="app-sidebar"
              onClick={() => setMobileSidebarOpen(true)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </button>
            <span data-design-text-token="section-heading" className="font-section text-section-heading tracking-tight text-on-surface">
              VCONVENTION
            </span>
          </div>

          <div className="flex items-center gap-gutter-md">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => {
                  setProfileOpen(false);
                  setNotifOpen((p) => !p);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
              </button>
              <div hidden={!notifOpen} className="absolute right-0 mt-gutter-sm w-64 bg-surface-card border border-border rounded-card shadow-sm z-30 p-gutter-md">
                <p className="font-supporting text-supporting-sm text-on-surface-muted">All alerts up to date.</p>
              </div>
            </div>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                onClick={() => {
                  setNotifOpen(false);
                  setProfileOpen((p) => !p);
                }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border"
              >
                <span data-design-text-token="label-md" className="font-label text-label-md">SA</span>
              </button>
              <div hidden={!profileOpen} className="absolute right-0 mt-gutter-sm w-48 bg-surface-card border border-border rounded-card shadow-sm py-gutter-xs z-30">
                <a href="#logout" onClick={handleLogout} className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container">
                  <span className="font-body text-body-md">Logout</span>
                </a>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl w-full">
          <div className="sticky top-16 z-10 -mx-gutter-lg -mt-gutter-lg sm:-mx-gutter-xl sm:-mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-lg sm:px-gutter-xl py-gutter-md backdrop-blur-sm">
            <button
              type="button"
              onClick={() => router.push("/dashboard/stay-extensions")}
              className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 19-7-7 7-7" />
                <path d="M19 12H5" />
              </svg>
              <span data-design-text-token="label-md" className="font-label text-label-md">Back to Stay Extensions</span>
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <h1 id="page-heading" data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                  {isHistoryMode
                    ? "Stay Extension History"
                    : isEditMode
                      ? "Edit Stay Extension"
                      : "Add Stay Extension"}
                </h1>
                <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                  {isHistoryMode
                    ? editingExtension
                      ? `Extension record, room assignment, checkout schedule, and charge history for ${editingExtension.bookingCode} • ${editingExtension.guestName}.`
                      : "Extension record, room assignment, checkout schedule, and charge history."
                    : "Verify room availability against future bookings, transfer to a free same-category room if needed, and record additional stay charges."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/stay-extensions")}
                  className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md whitespace-nowrap cursor-pointer"
                >
                  {isHistoryMode ? "Back" : "Cancel"}
                </button>

                {!isHistoryMode && !isLockedRecord ? (
                  <PermissionGate
                    permission={[
                      "stay_extensions.create",
                      "stay_extensions.update",
                      "all_reservations.update",
                      "hotels.update",
                    ]}
                    hotelId={hotelId}
                  >
                    {isEditMode ? (
                      editingExtension?.status === "confirmed" ? (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void submitCreateOrAction("approve")}
                          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        >
                          {isSaving
                            ? "Updating..."
                            : preview && !preview.sameRoomAvailable && assignedRoomId
                              ? "Update & Transfer"
                              : "Update Extension"}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => setRejectModalOpen(true)}
                            className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-label text-label-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void submitCreateOrAction("pending")}
                            className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            {isSaving ? "Saving..." : "Update Extension"}
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void submitCreateOrAction("approve")}
                            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            {preview && !preview.sameRoomAvailable && assignedRoomId
                              ? "Approve & Transfer"
                              : "Approve Extension"}
                          </button>
                        </>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void submitCreateOrAction("approve")}
                        className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                      >
                        {preview && !preview.sameRoomAvailable && assignedRoomId
                          ? "Approve & Transfer"
                          : "Approve Extension"}
                      </button>
                    )}
                  </PermissionGate>
                ) : null}
              </div>
            </div>
          </div>

          {isHistoryMode ? (
            <div className="flex flex-col gap-gutter-xl">
              {errorBanner ? (
                <div
                  role="alert"
                  className="rounded-control px-gutter-md py-gutter-sm bg-error-container text-on-error-container border border-error/30 font-supporting text-supporting-sm"
                >
                  {errorBanner}
                </div>
              ) : null}

              {historyLoading ? (
                <div className="bg-surface-card border border-border rounded-card p-gutter-xl">
                  <p className="font-body text-body-md text-on-surface-muted">
                    Loading stay extension history...
                  </p>
                </div>
              ) : historyItems.length === 0 ? (
                <div className="bg-surface-card border border-border rounded-card p-gutter-xl">
                  <p className="font-body text-body-md text-on-surface-muted">
                    No stay extension history found for this booking.
                  </p>
                </div>
              ) : (
                historyItems.map((hist, index) => (
                  <div
                    key={hist.id}
                    className="bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl"
                  >
                    <section className="flex flex-col gap-gutter-lg">
                      <div className="pb-gutter-md border-b border-border flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div>
                          <h2 className="font-section text-section-heading text-on-surface">
                            {historyItems.length > 1
                              ? `Checked-In Guest Stay (Entry #${index + 1})`
                              : "Checked-In Guest Stay"}
                          </h2>
                          <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                            Original reservation and checked-in guest information for this stay extension.
                          </p>
                        </div>
                        <span className={historyStatusBadgeClass(hist.status)}>
                          {hist.statusLabel}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Hotel / Organization
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={hist.hotelName}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Room Category
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={hist.categoryName}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Checked-In Room Number
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={
                              hist.originalRoomId !== hist.assignedRoomId
                                ? `Room ${hist.originalRoomNumber} → Transferred to Room ${hist.assignedRoomNumber}`
                                : `Room ${hist.assignedRoomNumber}`
                            }
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Booking ID
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={hist.bookingCode}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Guest Name
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={hist.guestName}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Previous Checkout Date &amp; Time
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={`${formatDateShort(hist.previousCheckoutDate)} • ${formatTime12(hist.previousCheckoutTime)}`}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>
                    </section>

                    <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
                      <div>
                        <h2 className="font-section text-section-heading text-on-surface">
                          Extension Schedule, Room Availability &amp; Charges
                        </h2>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                          Approved dates, assigned extension room, calculated charges, and audit trail.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Requested / Revised Checkout Date
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={formatDateShort(hist.requestedCheckoutDate)}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Requested / Revised Checkout Time
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={formatTime12(hist.requestedCheckoutTime)}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Assigned Room for Extension Period
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={`Room ${hist.assignedRoomNumber} (${hist.availabilityLabel})`}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Extra Nights
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={
                              hist.extraNights > 0
                                ? `${hist.extraNights} ${hist.extraNights === 1 ? "night" : "nights"}`
                                : "0 nights (Same-day time extension)"
                            }
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5 md:col-span-2">
                          <label className="font-label text-label-md text-on-surface">
                            Additional Charges (incl. 12% GST)
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={`${formatInr(hist.additionalCharges)} (${formatInr(hist.additionalTariff)} + ${formatInr(hist.additionalGst)} GST @ ${formatInr(hist.nightlyRate)}/night)`}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface font-label text-label-md tabular-nums border border-border focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Approved / Decided By
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={hist.approvedByName ?? hist.rejectedByName ?? hist.requestedByName ?? "—"}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="font-label text-label-md text-on-surface">
                            Decision Date &amp; Time
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={formatDateTimeDisplay(
                              hist.approvedAt ?? hist.rejectedAt ?? hist.createdAt,
                            )}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5 md:col-span-2">
                          <label className="font-label text-label-md text-on-surface">
                            Remarks / Guest Note
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={hist.remarks?.trim() ? hist.remarks : "—"}
                            className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface border border-border font-body text-body-md focus:outline-none"
                          />
                        </div>
                      </div>
                    </section>
                  </div>
                ))
              )}
            </div>
          ) : (
            <form
              id="stay-extension-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submitCreateOrAction("approve");
            }}
            className="bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl"
          >
            {errorBanner ? (
              <div
                role="alert"
                className="rounded-control px-gutter-md py-gutter-sm bg-error-container text-on-error-container border border-error/30 font-supporting text-supporting-sm"
              >
                {errorBanner}
              </div>
            ) : null}

            {/* Section 1: Checked-In Guest Stay Details */}
            <section className="flex flex-col gap-gutter-lg">
              <div className="pb-gutter-md border-b border-border flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                    Checked-In Guest Stay
                  </h2>
                  <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    Select Hotel, Category, and Room Number of an active checked-in guest.
                  </p>
                </div>
                {editingExtension ? (
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                      editingExtension.status === "confirmed"
                        ? "bg-success-container text-on-success-container"
                        : editingExtension.status === "rejected"
                          ? "bg-error-container text-on-error-container"
                          : "bg-warning-container text-on-warning-container"
                    }`}
                  >
                    {editingExtension.statusLabel}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-hotel" className="font-label text-label-md text-on-surface">
                    Hotel / Organization <span className="text-error">*</span>
                  </label>
                  <Select
                    id="ext-hotel"
                    disabled={isEditMode}
                    aria-invalid={Boolean(fieldErrors.hotelId)}
                    value={hotelId}
                    onChange={(e) => {
                      clearFieldError("hotelId");
                      clearFieldError("categoryId");
                      clearFieldError("bookingId");
                      setHotelId(e.target.value);
                      setCategoryId("");
                      setSelectedBookingKey("");
                      setAssignedRoomId("");
                      setPreview(null);
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${
                      isEditMode
                        ? "bg-surface-muted text-on-surface-muted border-border"
                        : fieldBorderClass(Boolean(fieldErrors.hotelId))
                    }`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="">Select hotel / organization</option>
                    {hotels.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </Select>
                  {renderFieldError(fieldErrors.hotelId, "err-ext-hotel")}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-category" className="font-label text-label-md text-on-surface">
                    Room Category <span className="text-error">*</span>
                  </label>
                  <Select
                    id="ext-category"
                    disabled={isEditMode || !hotelId}
                    aria-invalid={Boolean(fieldErrors.categoryId)}
                    value={categoryId}
                    onChange={(e) => {
                      clearFieldError("categoryId");
                      clearFieldError("bookingId");
                      setCategoryId(e.target.value);
                      setSelectedBookingKey("");
                      setAssignedRoomId("");
                      setPreview(null);
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${
                      isEditMode
                        ? "bg-surface-muted text-on-surface-muted border-border"
                        : fieldBorderClass(Boolean(fieldErrors.categoryId))
                    }`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="">
                      {!hotelId ? "Select hotel / organization first" : "Select room category"}
                    </option>
                    {hotelCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  {renderFieldError(fieldErrors.categoryId, "err-ext-category")}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-booking" className="font-label text-label-md text-on-surface">
                    Checked-In Room Number <span className="text-error">*</span>
                  </label>
                  <Select
                    id="ext-booking"
                    disabled={isEditMode || !hotelId || !categoryId}
                    aria-invalid={Boolean(fieldErrors.bookingId)}
                    value={selectedBookingKey}
                    onChange={(e) => {
                      clearFieldError("bookingId");
                      const key = e.target.value;
                      setSelectedBookingKey(key);
                      setErrorBanner(null);
                      const [kind, id] = key.split(":");
                      const stay = checkedInStays.find(
                        (s) => s.bookingKind === kind && s.bookingId === id,
                      );
                      if (stay) {
                        setRequestedCheckoutDate(addOneDay(stay.currentCheckoutDate));
                        setRequestedCheckoutTime(stay.currentCheckoutTime24);
                        setAssignedRoomId(stay.roomId);
                      } else {
                        setRequestedCheckoutDate("");
                        setAssignedRoomId("");
                      }
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${
                      isEditMode
                        ? "bg-surface-muted text-on-surface-muted border-border"
                        : fieldBorderClass(Boolean(fieldErrors.bookingId))
                    }`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="">
                      {!categoryId
                        ? "Select room category first"
                        : categoryCheckedInStays.length === 0
                          ? "No checked-in guests in this category"
                          : "Select checked-in room & guest"}
                    </option>
                    {categoryCheckedInStays.map((stay) => (
                      <option
                        key={`${stay.bookingKind}:${stay.bookingId}`}
                        value={`${stay.bookingKind}:${stay.bookingId}`}
                      >
                        {`Room ${stay.roomNumber} — ${stay.guestName} (${stay.bookingCode})`}
                      </option>
                    ))}
                  </Select>
                  {renderFieldError(fieldErrors.bookingId, "err-ext-booking")}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-booking-code" className="font-label text-label-md text-on-surface">
                    Booking ID
                  </label>
                  <input
                    id="ext-booking-code"
                    type="text"
                    readOnly
                    value={displayBookingCode}
                    placeholder="Auto-populated from selected checked-in room"
                    className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface-muted border border-border font-body text-body-md tabular-nums focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-guest-name" className="font-label text-label-md text-on-surface">
                    Guest Name
                  </label>
                  <input
                    id="ext-guest-name"
                    type="text"
                    readOnly
                    value={displayGuestName}
                    placeholder="Auto-populated checked-in guest name"
                    className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface-muted border border-border font-body text-body-md focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-current-checkout" className="font-label text-label-md text-on-surface">
                    Current Checkout Date &amp; Time
                  </label>
                  <input
                    id="ext-current-checkout"
                    type="text"
                    readOnly
                    value={displayCurrentCheckout}
                    placeholder="Auto-populated current checkout date & time"
                    className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface-muted border border-border font-body text-body-md tabular-nums focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Requested Extension, Availability & Charges */}
            <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
              <div>
                <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                  Extension Schedule, Room Availability &amp; Charges
                </h2>
                <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Only free and unreserved rooms for the extension window appear below. Conflicting rooms are excluded.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-req-date" className="font-label text-label-md text-on-surface">
                    Requested Checkout Date <span className="text-error">*</span>
                  </label>
                  <input
                    id="ext-req-date"
                    type="date"
                    disabled={isLockedRecord}
                    min={baselineCheckoutDate || undefined}
                    aria-invalid={Boolean(fieldErrors.requestedCheckoutDate)}
                    value={requestedCheckoutDate}
                    onChange={(e) => {
                      clearFieldError("requestedCheckoutDate");
                      setRequestedCheckoutDate(e.target.value);
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none disabled:bg-surface-muted disabled:text-on-surface-muted ${fieldBorderClass(Boolean(fieldErrors.requestedCheckoutDate))}`}
                  />
                  {renderFieldError(fieldErrors.requestedCheckoutDate, "err-ext-req-date")}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-req-time" className="font-label text-label-md text-on-surface">
                    Requested Checkout Time <span className="text-error">*</span>
                  </label>
                  <input
                    id="ext-req-time"
                    type="time"
                    disabled={isLockedRecord}
                    aria-invalid={Boolean(fieldErrors.requestedCheckoutTime)}
                    value={requestedCheckoutTime}
                    onChange={(e) => {
                      clearFieldError("requestedCheckoutTime");
                      setRequestedCheckoutTime(e.target.value);
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none disabled:bg-surface-muted disabled:text-on-surface-muted ${fieldBorderClass(Boolean(fieldErrors.requestedCheckoutTime))}`}
                  />
                  {renderFieldError(fieldErrors.requestedCheckoutTime, "err-ext-req-time")}
                </div>

                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="ext-assigned-room" className="font-label text-label-md text-on-surface">
                    Available Room for Extension Period <span className="text-error">*</span>
                  </label>
                  <Select
                    id="ext-assigned-room"
                    disabled={isLockedRecord || !selectedStay || previewLoading}
                    aria-invalid={Boolean(fieldErrors.assignedRoomId)}
                    value={assignedRoomId}
                    onChange={(e) => {
                      clearFieldError("assignedRoomId");
                      setAssignedRoomId(e.target.value);
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${fieldBorderClass(Boolean(fieldErrors.assignedRoomId))}`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    {isLockedRecord && editingExtension ? (
                      <option value={editingExtension.assignedRoomId}>
                        {`Room ${editingExtension.assignedRoomNumber} (${editingExtension.availabilityLabel})`}
                      </option>
                    ) : !selectedStay ? (
                      <option value="">Select checked-in room &amp; requested checkout date first</option>
                    ) : previewLoading ? (
                      <option value="">Checking live room availability...</option>
                    ) : preview && preview.availableRooms.length === 0 ? (
                      <option value="">No unreserved rooms available in this category</option>
                    ) : (
                      <>
                        <option value="">Select available room</option>
                        {(preview?.availableRooms ?? []).map((room) => (
                          <option key={room.id} value={room.id}>
                            {room.label}
                          </option>
                        ))}
                      </>
                    )}
                  </Select>
                  {renderFieldError(fieldErrors.assignedRoomId, "err-ext-assigned-room")}

                  {preview && !isLockedRecord ? (
                    <p
                      className={`font-supporting text-supporting-sm mt-1 ${
                        preview.availabilityKey === "same-room"
                          ? "text-on-success-container"
                          : preview.availabilityKey === "transfer"
                            ? "text-on-warning-container"
                            : "text-on-error-container"
                      }`}
                    >
                      {preview.sameRoomAvailable
                        ? "Current room is free for the entire extension period."
                        : preview.availableRooms.length > 0
                          ? `${preview.sameRoomConflictReason ?? "Current room is reserved."} Select a free same-category room above to transfer.`
                          : preview.sameRoomConflictReason ??
                            "All rooms in this category are reserved during this duration."}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-nights" className="font-label text-label-md text-on-surface">
                    Extra Nights
                  </label>
                  <input
                    id="ext-nights"
                    type="text"
                    readOnly
                    value={
                      selectedStay || editingExtension
                        ? displayExtraNights > 0
                          ? `${displayExtraNights} ${displayExtraNights === 1 ? "night" : "nights"}`
                          : "0 nights (Same-day time extension)"
                        : ""
                    }
                    placeholder="Auto-calculated extra nights"
                    className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface-muted border border-border font-body text-body-md tabular-nums focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ext-charges" className="font-label text-label-md text-on-surface">
                    Additional Charges (incl. 12% GST)
                  </label>
                  <input
                    id="ext-charges"
                    type="text"
                    readOnly
                    value={
                      selectedStay || editingExtension
                        ? `${formatInr(displayTotalCharges)} (${formatInr(displayTariff)} + ${formatInr(displayGst)} GST @ ${formatInr(displayNightlyRate)}/night)`
                        : ""
                    }
                    placeholder="Auto-calculated additional charges"
                    className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface font-label text-label-md tabular-nums border border-border focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="ext-remarks" className="font-label text-label-md text-on-surface">
                    Remarks / Guest Note
                  </label>
                  <input
                    id="ext-remarks"
                    type="text"
                    disabled={isLockedRecord}
                    maxLength={400}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Enter reason for stay extension or room transfer note (optional)"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-surface-muted disabled:text-on-surface-muted"
                  />
                </div>
              </div>
            </section>
            </form>
          )}
        </main>
      </div>

      {rejectModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-ext-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        >
          <div className="bg-surface-card border border-border rounded-card shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg border-b border-border">
              <h2 id="reject-ext-title" className="font-section text-section-heading text-on-surface">
                Reject Stay Extension
              </h2>
              <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                {`Decline extension request for ${displayGuestName} (${displayBookingCode}).`}
              </p>
            </div>
            <div className="p-gutter-xl flex flex-col gap-1.5">
              <label htmlFor="ext-reject-reason" className="font-label text-label-md text-on-surface">
                Rejection Reason
              </label>
              <input
                id="ext-reject-reason"
                type="text"
                maxLength={400}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Enter reason (e.g., Conflicting future reservation)"
                className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="px-gutter-xl py-gutter-md border-t border-border bg-surface flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setRejectModalOpen(false)}
                className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleConfirmReject()}
                className="h-9 px-gutter-md rounded-control bg-error text-on-primary hover:opacity-90 font-label text-label-md disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          id="stay-extension-form-toast"
          role="status"
          aria-live="polite"
          style={
            toast.isError
              ? undefined
              : {
                  backgroundColor: "#DCFCE7",
                  color: "#166534",
                  borderColor: "#86EFAC",
                }
          }
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control border shadow-lg font-label text-label-md flex items-center gap-2 ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : ""
          }`}
        >
          {!toast.isError ? (
            <svg
              style={{ color: "#16A34A" }}
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ) : null}
          <span>{toast.message}</span>
        </div>
      ) : null}
    </div>
  );
}

function AddEditStayExtensionBoundary() {
  const searchParams = useSearchParams();
  const queryMode = (searchParams.get("mode") ?? "").toLowerCase();
  const queryId = searchParams.get("id") ?? "";
  const queryHotelId = searchParams.get("hotelId") ?? "";
  const isHistoryMode = queryMode === "history";
  const initialEditRequested = !isHistoryMode && (queryMode === "edit" || Boolean(queryId));

  return (
    <StayExtensionFormInner
      key={`${isHistoryMode ? "history" : initialEditRequested ? "edit" : "add"}:${queryId}:${queryHotelId}`}
      queryId={queryId}
      queryHotelId={queryHotelId}
      initialEditRequested={initialEditRequested}
      isHistoryMode={isHistoryMode}
    />
  );
}

export default function AddEditStayExtensionPage() {
  return (
    <Suspense fallback={null}>
      <AddEditStayExtensionBoundary />
    </Suspense>
  );
}
