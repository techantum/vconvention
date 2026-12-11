import { Suspense } from "react";
import { ChannelFormServer } from "../channel-form-server";

export const instant = false;

export default function EditChannelConnectionPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; hotelId?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <ChannelFormServer mode="edit" searchParams={searchParams} />
    </Suspense>
  );
}
