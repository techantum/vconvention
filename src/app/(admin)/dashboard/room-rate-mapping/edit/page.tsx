import { Suspense } from "react";
import { MappingFormServer } from "../mapping-form-server";

export const instant = false;

export default function EditRoomRateMappingPage({
  searchParams,
}: {
  searchParams: Promise<{
    id?: string;
    hotelId?: string;
  }>;
}) {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading mapping...</p>}>
      <MappingFormServer mode="edit" searchParams={searchParams} />
    </Suspense>
  );
}
