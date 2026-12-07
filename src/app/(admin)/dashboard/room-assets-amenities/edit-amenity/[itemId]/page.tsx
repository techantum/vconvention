import { renderEditAssetAmenityPage } from "../../form-page-data";

export default function EditAmenityPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  return renderEditAssetAmenityPage(params, "amenity");
}
