import Image from "next/image";
import { notFound } from "next/navigation";
import { Editor } from "../../../../Editor";
import { requireAdmin } from "@/lib/supabase/admin";
import { uuid, money, publicationLabel } from "@/lib/admin-ui";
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
  const [result, f] = await Promise.all([
    db
      .from("vehicles")
      .select("*,vehicle_features(features(name)),vehicle_images(id,alt)")
      .eq("id", id)
      .maybeSingle(),
    db.from("features").select("name").order("name"),
  ]);
  if (result.error || f.error) throw Error();
  const v = result.data;
  if (!v) notFound();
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
      </details>
      <Editor
        key={v.updated_at}
        vehicle={v}
        id={id}
        features={f.data.map((x) => x.name)}
        selected={v.vehicle_features.map((x) => x.features.name)}
      />
    </>
  );
}
