import Image from "next/image";
import { notFound } from "next/navigation";
import { VehicleWorkspace } from "../../../../VehicleWorkspace";
import { requireAdmin } from "@/lib/supabase/admin";
import { uuid, money, publicationLabel } from "@/lib/admin-ui";
import { fetchVehiclePhotosState } from "@/lib/photos/server-ops";

export default async function Edit({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ guardado?: string }>;
}) {
  const db = await requireAdmin(),
    { id } = await params;
  if (!uuid.test(id)) notFound();
  const [result, f, photosState] = await Promise.all([
    db
      .from("vehicles")
      .select("*,vehicle_features(features(name)),vehicle_images(id,alt,position,is_primary)")
      .eq("id", id)
      .order("position", { referencedTable: "vehicle_images", ascending: true })
      .order("id", { referencedTable: "vehicle_images", ascending: true })
      .maybeSingle(),
    db.from("features").select("name").order("name"),
    fetchVehiclePhotosState(db, id).catch((error: unknown) => ({ error })),
  ]);
  if (result.error || f.error) throw Error();
  const v = result.data;
  if (!v) notFound();
  if ('error' in photosState) throw photosState.error;
  return (
    <>
      <h1>
        {v.marca} {v.modelo}
      </h1>
      {(await searchParams).guardado === "1" && (
        <p role="status" className="message">
          Alterações guardadas.
        </p>
      )}
      <details className="admin-card">
        <summary>Pré-visualizar ficha guardada</summary>
        <h2>
          {v.marca} {v.modelo} {v.versao}
        </h2>
        <p>
          {v.ano} · {v.km} km · {money(v.preco)} · {v.estado} ·{" "}
          {publicationLabel(v.publication)}
        </p>
        <p>{v.descricao}</p>
        <div className="admin-preview-strip">
          {v.vehicle_images.map((i) => (
            <Image
              unoptimized
              key={i.id}
              src={"/admin/fotos/" + i.id}
              alt={i.alt}
              width={200}
              height={150}
            />
          ))}
        </div>
      </details>
      <VehicleWorkspace
        id={id}
        vehicle={v}
        features={f.data.map((x) => x.name)}
        selected={v.vehicle_features.map((x) => x.features.name)}
        initialPhotos={photosState}
      />
    </>
  );
}
