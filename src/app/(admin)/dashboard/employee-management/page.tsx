import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { asc, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/db/client";
import { rooms } from "@/lib/db/domain-schema";
import { hasGlobalPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { listHotels } from "@/server/repositories/hotel-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { EmployeeManagementClient } from "./employee-management-client";

export const metadata: Metadata = {
  title: "Employee Management — VCONVENTION",
};

async function EmployeeManagementContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const access = await loadAccessContext(session.user.id);
  const scopedHotels = access ? hotelIdsForPermission(access, "employee_management.view") : [];
  const canView =
    Boolean(access) &&
    (hasGlobalPermission(access!, "employee_management.view") ||
      (Array.isArray(scopedHotels) && scopedHotels.length > 0));

  if (!canView) {
    return (
      <main className="flex-1 min-w-0 p-gutter-lg sm:p-gutter-xl">
        <section
          role="alert"
          className="mx-auto max-w-2xl rounded-card border border-border bg-surface-card p-gutter-xl"
        >
          <h1 className="font-title text-page-title text-on-surface">Employee Management</h1>
          <p className="mt-2 text-body-md text-on-error-container">
            You do not have permission to view employee management.
          </p>
        </section>
      </main>
    );
  }

  const accessibleHotels = await listHotels({
    status: "active",
    ids: scopedHotels === "all" ? undefined : scopedHotels,
  });

  const initialHotels = accessibleHotels.map((hotel) => ({
    id: hotel.id,
    name: hotel.name,
    totalFloors: hotel.totalFloors ?? null,
  }));

  const hotelIds = accessibleHotels.map((hotel) => hotel.id);
  const initialRooms =
    hotelIds.length > 0
      ? await db
          .select({
            id: rooms.id,
            hotelId: rooms.hotelId,
            roomNumber: rooms.roomNumber,
            floor: rooms.floor,
            status: rooms.status,
            isActive: rooms.isActive,
          })
          .from(rooms)
          .where(inArray(rooms.hotelId, hotelIds))
          .orderBy(asc(rooms.roomNumber))
      : [];

  return (
    <EmployeeManagementClient initialHotels={initialHotels} initialRooms={initialRooms} />
  );
}

export default function EmployeeManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center bg-surface text-sm text-on-surface-muted">
          Loading employee management...
        </div>
      }
    >
      <EmployeeManagementContent />
    </Suspense>
  );
}
