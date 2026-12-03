"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Breadcrumbs() {
  const path = usePathname();
  const inventory = path.startsWith("/admin/viaturas");
  const current = path.endsWith("/editar")
    ? "Editar ficha"
    : path.endsWith("/nova")
      ? "Adicionar viatura"
      : inventory
        ? "Inventário"
        : path === "/admin/atividade"
          ? "Atividade"
          : path === "/admin/reconciliacao"
            ? "Armazenamento e limpeza"
            : "Resumo";
  return (
    <header>
      <nav className="admin-crumbs" aria-label="Localização">
        <Link href="/admin">Administração</Link>
        <span aria-hidden="true">/</span>
        {inventory && path !== "/admin/viaturas" && (
          <>
            <Link href="/admin/viaturas">Inventário</Link>
            <span aria-hidden="true">/</span>
          </>
        )}
        <span aria-current="page">{current}</span>
      </nav>
    </header>
  );
}
