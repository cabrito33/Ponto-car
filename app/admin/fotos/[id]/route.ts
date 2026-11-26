import { requireAdmin } from "@/lib/supabase/admin";
import { uuid } from "@/lib/admin-ui";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const db = await requireAdmin(),
    { id } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (!uuid.test(id)) return new Response(null, { status: 404, headers });
  const { data } = await db
    .from("vehicle_images")
    .select("bucket,object_path")
    .eq("id", id)
    .maybeSingle();
  if (!data) return new Response(null, { status: 404, headers });
  const image = await db.storage.from(data.bucket).download(data.object_path);
  return image.data
    ? new Response(image.data, {
        headers: { ...headers, "Content-Type": image.data.type },
      })
    : new Response(null, { status: 404, headers });
}
