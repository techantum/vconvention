import { Suspense } from "react";
import { MappingFormServer } from "../mapping-form-server";

export const instant = false;

export default function CreateRoomRateMappingPage({
  searchParams,
}: {
  searchParams: Promise<{
    hotelId?: string;
    channelConnectionId?: string;
    categoryId?: string;
    extRoomId?: string;
    extRoomName?: string;
    extRateId?: string;
    extRateName?: string;
  }>;
}) {
  return (
    <Suspense fallback={<p className="p-gutter-xl text-sm text-on-surface-muted">Loading mapping form...</p>}>
      <MappingFormServer mode="create" searchParams={searchParams} />
    </Suspense>
  );
}
