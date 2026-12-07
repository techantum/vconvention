import { renderEditAssetAmenityPage } from "../../form-page-data";

export default function EditAssetPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  return renderEditAssetAmenityPage(params, "asset");
}
