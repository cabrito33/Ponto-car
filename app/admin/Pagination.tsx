import Link from "next/link";
import type { Params } from "@/lib/admin-ui";
export function Pagination({
  params,
  page,
  total,
}: {
  params: Params;
  page: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / 20));
  const href = (n: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (typeof v === "string") q.set(k, v);
    q.set("pagina", String(n));
    return "?" + q;
  };
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center gap-3">
      {page > 1 && <Link href={href(page - 1)}>Anterior</Link>}
      <span>
        Página {page} · {total} registos
      </span>
      {page < pages && <Link href={href(page + 1)}>Seguinte</Link>}
    </nav>
  );
}
