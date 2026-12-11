import { Suspense } from "react";
import { ChannelFormServer } from "../channel-form-server";

export const instant = false;

export default function CreateChannelConnectionPage({
  searchParams,
}: {
  searchParams: Promise<{ hotelId?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <ChannelFormServer mode="create" searchParams={searchParams} />
    </Suspense>
  );
}
