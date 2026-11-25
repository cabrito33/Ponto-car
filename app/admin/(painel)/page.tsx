import Link from "next/link";
import { requireAdmin } from "@/lib/supabase/admin";
import { money, date, publicationLabel, changes } from "@/lib/admin-ui";
export default async function Dashboard() {
  const db = await requireAdmin();
  const [totals, recent, activity] = await Promise.all([
    db.rpc("inventory_totals"),
    db
      .from("vehicles")
      .select("id,marca,modelo,created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    db
      .from("vehicle_activity")
      .select("id,vehicle_id,operation,occurred_at")
      .order("occurred_at", { ascending: false })
      .limit(5),
  ]);
  if (totals.error || recent.error || activity.error) throw Error();
  const values = totals.data as Record<string, number>;
  return (
    <>
      <h1>Resumo do inventário</h1>
      <Link className="admin-cta" href="/admin/viaturas/nova">
        Adicionar viatura
      </Link>
      {Object.entries({
        Inventário: ["total", "valor"],
        "Estado comercial": ["Disponível", "Reservado", "Vendido"],
        Publicação: ["draft", "published", "archived"],
      }).map(([title, keys]) => (
        <section key={title}>
          <h2>{title}</h2>
          <div className="admin-grid">
            {keys.map((k) => (
              <Link
                className="admin-card"
                key={k}
                href={
                  "/admin/viaturas?" +
                  (k === "total"
                    ? ""
                    : k === "valor"
                      ? "estado=Disponível&publication=published"
                      : title === "Publicação"
                        ? "publication=" + k
                        : "estado=" + k)
                }
              >
                {k === "valor"
                  ? "Valor anunciado disponível e publicado"
                  : k === "total"
                    ? "Total de viaturas"
                    : publicationLabel(k)}
                <strong>{k === "valor" ? money(values[k]) : values[k]}</strong>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <section>
        <h2>Entradas recentes</h2>
        {recent.data.map((v) => (
          <Link
            className="admin-row"
            key={v.id}
            href={"/admin/viaturas/" + v.id + "/editar"}
          >
            {v.marca} {v.modelo} · {date(v.created_at)}
          </Link>
        ))}
        {!recent.data.length && "Ainda não existem viaturas."}
      </section>
      <section>
        <h2>Últimas alterações</h2>
        {activity.data.map((a) => (
          <Link
            className="admin-row"
            href={"/admin/atividade?viatura=" + a.vehicle_id}
            key={a.id}
          >
            {changes[a.operation as keyof typeof changes]} ·{" "}
            {date(a.occurred_at)}
          </Link>
        ))}
        {!activity.data.length && "Ainda não existem alterações."}
      </section>
    </>
  );
}
