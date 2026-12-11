import { asc, eq } from "drizzle-orm";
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
import type { InspectionHotelOption } from "./room-inspections-client";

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

async function loadFormOptions(): Promise<{
  hotelsList: InspectionHotelOption[];
  roomsList: InspectionRoomOption[];
  catalogList: InspectionCatalogItem[];
  serviceAssignmentsList: InspectionServiceAssignment[];
  inspectionTypesList: string[];
}> {
  const [hotelsList, roomsList, catalogRows, serviceAssignmentsList, inspectionTypesList] =
    await Promise.all([
      db
        .select({ id: hotels.id, code: hotels.code, name: hotels.name })
        .from(hotels)
        .where(eq(hotels.status, "active"))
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
        .where(eq(rooms.isActive, true))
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
        .where(eq(roomAssetsAmenities.isActive, true))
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
        .where(eq(serviceAssignments.onDuty, true))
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

export async function InspectionFormServer() {
  const session = await requirePageSession();
  const [branding, options] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadFormOptions().catch(() => ({
      hotelsList: [],
      roomsList: [],
      catalogList: [],
      serviceAssignmentsList: [],
      inspectionTypesList: [],
    })),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-inspections"
      userInitials={initialsFor(session.user.name)}
    >
      <ScheduleEditInspectionClient
        initialHotels={options.hotelsList}
        initialRooms={options.roomsList}
        initialCatalog={options.catalogList}
        initialServiceAssignments={options.serviceAssignmentsList}
        initialInspectionTypes={options.inspectionTypesList}
        defaultActorName={session.user.name ?? "Super Admin"}
      />
    </DashboardShell>
  );
}
