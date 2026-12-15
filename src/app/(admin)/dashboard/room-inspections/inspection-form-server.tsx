import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import {
  dropdownGroups,
  dropdownOptions,
  hotels,
  roomAssetsAmenities,
  roomCategories,
  rooms,
  serviceAssignments,
} from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import {
  ScheduleEditInspectionClient,
  type InspectionCatalogItem,
  type InspectionRoomOption,
  type InspectionServiceAssignment,
} from "../schedule-edit-inspection/schedule-edit-inspection-client";
import { resolveAllowedM04HotelIds } from "./inspection-data";
import type { InspectionHotelOption } from "./room-inspections-client";

const CREATE_PERMISSIONS = [
  "room_inspections.create",
  "room_operations_audits.create",
] as const;

const UPDATE_PERMISSIONS = [
  "room_inspections.update",
  "room_operations_audits.update",
  "asset_checklists.update",
  "amenity_checklists.update",
  "room_readiness.update",
] as const;

const APPROVE_PERMISSIONS = [
  "room_inspections.approve",
  "room_operations_audits.approve",
  "room_readiness.update",
  "room_operations_audits.update",
] as const;

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadInspectionTypeOptions(): Promise<string[]> {
  const [group] = await db
    .select({ id: dropdownGroups.id })
    .from(dropdownGroups)
    .where(eq(dropdownGroups.key, "inspection_type"))
    .limit(1);

  if (!group) return [];

  const rows = await db
    .select()
    .from(dropdownOptions)
    .where(eq(dropdownOptions.groupId, group.id))
    .orderBy(asc(dropdownOptions.sortOrder), asc(dropdownOptions.label));

  return rows.filter((r) => r.isActive).map((r) => r.label);
}

async function loadFormOptions(allowedHotelIds: "all" | string[]): Promise<{
  hotelsList: InspectionHotelOption[];
  roomsList: InspectionRoomOption[];
  catalogList: InspectionCatalogItem[];
  serviceAssignmentsList: InspectionServiceAssignment[];
  inspectionTypesList: string[];
}> {
  if (allowedHotelIds !== "all" && allowedHotelIds.length === 0) {
    return {
      hotelsList: [],
      roomsList: [],
      catalogList: [],
      serviceAssignmentsList: [],
      inspectionTypesList: [],
    };
  }

  const hotelWhere =
    allowedHotelIds === "all"
      ? eq(hotels.status, "active")
      : and(eq(hotels.status, "active"), inArray(hotels.id, allowedHotelIds));

  const roomsWhere =
    allowedHotelIds === "all"
      ? eq(rooms.isActive, true)
      : and(eq(rooms.isActive, true), inArray(rooms.hotelId, allowedHotelIds));

  const catalogWhere =
    allowedHotelIds === "all"
      ? eq(roomAssetsAmenities.isActive, true)
      : and(
          eq(roomAssetsAmenities.isActive, true),
          or(
            isNull(roomAssetsAmenities.hotelId),
            inArray(roomAssetsAmenities.hotelId, allowedHotelIds),
          ),
        );

  const assignmentsWhere =
    allowedHotelIds === "all"
      ? eq(serviceAssignments.onDuty, true)
      : and(
          eq(serviceAssignments.onDuty, true),
          inArray(serviceAssignments.hotelId, allowedHotelIds),
        );

  const [hotelsList, roomsList, catalogRows, serviceAssignmentsList, inspectionTypesList] =
    await Promise.all([
      db
        .select({ id: hotels.id, code: hotels.code, name: hotels.name })
        .from(hotels)
        .where(hotelWhere)
        .orderBy(asc(hotels.name)),
      db
        .select({
          id: rooms.id,
          hotelId: rooms.hotelId,
          roomNumber: rooms.roomNumber,
          floor: rooms.floor,
          categoryName: roomCategories.name,
        })
        .from(rooms)
        .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
        .where(roomsWhere)
        .orderBy(asc(rooms.roomNumber)),
      db
        .select({
          id: roomAssetsAmenities.id,
          hotelId: roomAssetsAmenities.hotelId,
          name: roomAssetsAmenities.name,
          kind: roomAssetsAmenities.kind,
          itemTypeLabel: roomAssetsAmenities.itemTypeLabel,
          roomCategories: roomAssetsAmenities.roomCategories,
          isMandatory: roomAssetsAmenities.isMandatory,
          isActive: roomAssetsAmenities.isActive,
        })
        .from(roomAssetsAmenities)
        .where(catalogWhere)
        .orderBy(asc(roomAssetsAmenities.kind), asc(roomAssetsAmenities.name)),
      db
        .select({
          id: serviceAssignments.id,
          hotelId: serviceAssignments.hotelId,
          managerName: serviceAssignments.managerName,
          role: serviceAssignments.role,
          floor: serviceAssignments.floor,
        })
        .from(serviceAssignments)
        .where(assignmentsWhere)
        .orderBy(asc(serviceAssignments.managerName)),
      loadInspectionTypeOptions(),
    ]);

  const catalogList: InspectionCatalogItem[] = catalogRows.map((row) => ({
    id: row.id,
    hotelId: row.hotelId ?? null,
    name: row.name,
    kind: row.kind,
    itemTypeLabel: row.itemTypeLabel,
    roomCategories: Array.isArray(row.roomCategories) ? row.roomCategories : [],
    isMandatory: row.isMandatory,
    isActive: row.isActive,
  }));

  return {
    hotelsList,
    roomsList,
    catalogList,
    serviceAssignmentsList,
    inspectionTypesList,
  };
}

export async function InspectionFormServer({
  mode = "auto",
}: {
  mode?: "create" | "edit" | "auto";
} = {}) {
  const session = await requirePageSession();
  const requiredPermissions =
    mode === "create"
      ? CREATE_PERMISSIONS
      : mode === "edit"
        ? UPDATE_PERMISSIONS
        : [...CREATE_PERMISSIONS, ...UPDATE_PERMISSIONS];

  const [branding, allowedHotelIds, allowedApproveHotelIds] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    resolveAllowedM04HotelIds(session.user.id, requiredPermissions),
    resolveAllowedM04HotelIds(session.user.id, APPROVE_PERMISSIONS),
  ]);

  const hasAccess = allowedHotelIds === "all" || allowedHotelIds.length > 0;

  if (!hasAccess) {
    return (
      <DashboardShell
        branding={branding}
        activeGroupId="hotel-management"
        activeHref="/dashboard/room-inspections"
        userInitials={initialsFor(session.user.name)}
      >
        <main className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
          <Link
            href="/dashboard/room-inspections"
            className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-on-surface-muted hover:text-primary"
          >
            <span>&larr; Back to Room Inspections</span>
          </Link>
          <div
            role="alert"
            className="rounded-card border border-error/30 bg-error-container/40 p-6 text-sm text-on-error-container"
          >
            {mode === "create"
              ? "You do not have permission to schedule room inspections."
              : mode === "edit"
                ? "You do not have permission to edit room inspections."
                : "You do not have permission to access room inspections."}
          </div>
        </main>
      </DashboardShell>
    );
  }

  const options = await loadFormOptions(allowedHotelIds).catch(() => ({
    hotelsList: [],
    roomsList: [],
    catalogList: [],
    serviceAssignmentsList: [],
    inspectionTypesList: [],
  }));

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-inspections"
      userInitials={initialsFor(session.user.name)}
    >
      <ScheduleEditInspectionClient
        mode={mode}
        initialHotels={options.hotelsList}
        initialRooms={options.roomsList}
        initialCatalog={options.catalogList}
        initialServiceAssignments={options.serviceAssignmentsList}
        initialInspectionTypes={options.inspectionTypesList}
        allowedApproveHotelIds={allowedApproveHotelIds}
        defaultActorName={session.user.name ?? "Super Admin"}
      />
    </DashboardShell>
  );
}
