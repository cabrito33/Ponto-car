import Link from "next/link";
import Image from "next/image";
import { requireAdmin } from "@/lib/supabase/admin";
import {
  date,
  money,
  states,
  publications,
  publicationLabel,
  pageOf,
  type Params,
} from "@/lib/admin-ui";
import { Pagination } from "../../Pagination";
export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const db = await requireAdmin(),
    raw = await searchParams;
  const p = Object.fromEntries(
      Object.entries(raw).filter(
        ([, v]) => typeof v === "string" && v.length <= 160,
      ),
    ) as Params,
    page = pageOf(p.pagina);
  let q = db
    .from("vehicles")
    .select(
      "id,marca,modelo,versao,ano,km,preco,estado,publication,destaque,updated_at,vehicle_images(id,is_primary,position,alt)",
      { count: "exact" },
    );
  const term = (p.q ?? "").replace(/[^\p{L}\p{N} -]/gu, " ").trim();
  if (term)
    q = q.or(
      ["marca", "modelo", "versao", "slug"]
        .map((k) => k + ".ilike.*" + term.replaceAll(" ", "*") + "*")
        .join(","),
    );
  if (p.marca) q = q.eq("marca", p.marca);
  if (p.estado && states.includes(p.estado)) q = q.eq("estado", p.estado);
  if (p.publication && Object.hasOwn(publications, p.publication))
    q = q.eq("publication", p.publication);
  if (p.preco && /^\d{1,10}(\.\d{1,2})?$/.test(p.preco))
    q = q.lte("preco", Number(p.preco));
  if (p.destaque === "1") q = q.eq("destaque", true);
  const r = await q
    .order(p.ordem === "preco" ? "preco" : "updated_at", {
      ascending: p.ordem === "preco",
    })
    .order("id")
    .order("is_primary", {
      referencedTable: "vehicle_images",
      ascending: false,
    })
    .order("position", { referencedTable: "vehicle_images" })
    .limit(1, { referencedTable: "vehicle_images" })
    .range((page - 1) * 20, page * 20 - 1);
  if (r.error) throw Error();
  return (
    <>
      <h1>Inventário</h1>
      <Link className="admin-cta" href="/admin/viaturas/nova">
        Adicionar viatura
      </Link>
      <form>
        <fieldset>
          <legend>Pesquisar inventário</legend>
          <div className="admin-grid">
            <label>
              Pesquisa
              <input name="q" defaultValue={p.q} />
            </label>
            <label>
              Marca exata
              <input name="marca" defaultValue={p.marca} />
            </label>
            <label>
              Preço máximo (€)
              <input
                name="preco"
                type="number"
                min="0"
                step="0.01"
                defaultValue={p.preco}
              />
            </label>
            <label>
              Estado comercial
              <select name="estado" defaultValue={p.estado}>
                <option value="">Todos</option>
                {states.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Publicação
              <select name="publication" defaultValue={p.publication}>
                <option value="">Todas</option>
                {Object.entries(publications).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ordenar por
              <select name="ordem" defaultValue={p.ordem}>
                <option value="">Atualização recente</option>
                <option value="preco">Menor preço</option>
              </select>
            </label>
            <label>
              Apenas destaques
              <input
                type="checkbox"
                name="destaque"
                value="1"
                defaultChecked={p.destaque === "1"}
              />
            </label>
          </div>
          <button type="submit">Aplicar filtros</button>{" "}
          <Link href="/admin/viaturas">Limpar filtros</Link>
        </fieldset>
      </form>
      {r.data.map((v) => (
        <article className="admin-row" key={v.id}>
          {v.vehicle_images[0] && (
            <Image
              unoptimized
              width={96}
              height={72}
              src={"/admin/fotos/" + v.vehicle_images[0].id}
              alt={v.vehicle_images[0].alt}
            />
          )}
          <div className="flex-1">
            <Link href={"/admin/viaturas/" + v.id + "/editar"}>
              {v.marca} {v.modelo} {v.versao}
            </Link>
            <p>
              {v.ano} · {v.km} km · {money(v.preco)}
            </p>
            <small>Atualizado em {date(v.updated_at)}</small>
          </div>
          <span>
            {v.estado} · {publicationLabel(v.publication)}
            {v.destaque ? " · Em destaque" : ""}
          </span>
        </article>
      ))}
      {!r.data.length && <p>Sem viaturas para estes filtros.</p>}
      <Pagination params={p} page={page} total={r.count ?? 0} />
    </>
  );
}
