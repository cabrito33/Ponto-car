import { labels } from "@/lib/vehicle-form";
import { publicationLabel, photoStates } from "@/lib/admin-ui";
import { requireAdmin } from "@/lib/supabase/admin";
import { pageOf, date, uuid, changes, type Params } from "@/lib/admin-ui";
import { Pagination } from "../../Pagination";

const attributes: Record<string, string> = {
  ...labels,
  id: "Identificador",
  slug: "Endereço",
  created_at: "Data de criação",
  published_at: "Data de publicação",
  imagem: "Fotografia",
  estado: "Estado",
  alt: "Texto alternativo",
  posicao: "Posição",
  principal: "Principal",
};

function display(key: string, value: unknown, operation: string) {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (key === "publication") return publicationLabel(String(value));
  if (key === "estado" && operation.startsWith("PHOTO_")) {
    return photoStates[String(value) as keyof typeof photoStates] ?? String(value);
  }
  if (key.endsWith("_at")) return date(String(value));
  return String(value);
}

export default async function Activity({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const db = await requireAdmin(),
    p = await searchParams,
    page = pageOf(p.pagina);
  let q = db
    .from("vehicle_activity")
    .select("*,activity_actor_name", { count: "exact" })
    .order("occurred_at", { ascending: false })
    .order("id");
  if (p.operacao && Object.keys(changes).includes(p.operacao))
    q = q.eq("operation", p.operacao);
  if (p.viatura && uuid.test(p.viatura)) q = q.eq("vehicle_id", p.viatura);
  const { data, error, count } = await q.range((page - 1) * 20, page * 20 - 1);
  if (error) throw Error();
  return (
    <>
      <h1>Atividade</h1>
      <form className="admin-grid">
        <label>
          Operação
          <select name="operacao" defaultValue={p.operacao}>
            <option value="">Todas</option>
            {Object.entries(changes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Identificador da viatura
          <input
            name="viatura"
            defaultValue={p.viatura}
            pattern="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
          />
        </label>
        <button>Filtrar</button>
      </form>
      {data.map((a) => {
        const snapshot =
          (a.following as Record<string, unknown> | null) ??
          (a.previous as Record<string, unknown> | null);
        const label = String(snapshot?.marca ?? snapshot?.alt ?? "");
        return (
          <details className="admin-card my-2" key={a.id}>
            <summary>
              {date(a.occurred_at)} ·{" "}
              {changes[a.operation as keyof typeof changes] ?? a.operation}
              {label ? ` · ${label}` : ""}
            </summary>
            <p>Responsável · {a.activity_actor_name}</p>
            {a.executor && (
              <p>Execução técnica · Processador automático verificado</p>
            )}
            <p>Viatura {a.vehicle_id}</p>
            {Object.keys({ ...Object(a.previous), ...Object(a.following) })
              .filter((k) => Object(a.previous)[k] !== Object(a.following)[k])
              .map((k) => (
                <p key={k}>
                  {attributes[k] ?? k} · {display(k, Object(a.previous)[k], a.operation)} →{" "}
                  {display(k, Object(a.following)[k], a.operation)}
                </p>
              ))}
          </details>
        );
      })}
      {!data.length && <p>Sem alterações para estes filtros.</p>}
      <Pagination params={p} page={page} total={count ?? 0} />
    </>
  );
}
