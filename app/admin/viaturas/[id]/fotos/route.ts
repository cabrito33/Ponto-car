import { jsonError, jsonOk, requireAdminApi } from '@/lib/photos/http';
import { fetchVehiclePhotosState } from '@/lib/photos/server-ops';

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const db = await requireAdminApi();
    const { id } = await params;
    const state = await fetchVehiclePhotosState(db, id);
    return jsonOk(state);
  } catch (error) {
    return jsonError(error);
  }
}
