import { renderEditAssetAmenityPage } from "../../form-page-data";

export default function EditAssetAmenityPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  return renderEditAssetAmenityPage(params);
}
