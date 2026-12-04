import { Breadcrumbs } from '../Breadcrumbs';
import Link from "next/link";
import { CarFront, LayoutDashboard, History, FolderSync, LogOut, Users } from "lucide-react";
import { requireAdmin } from "@/lib/supabase/admin";
export default async function Panel({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  return (
    <div className="admin-shell">
      <a
        href="#trabalho"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-black"
      >
        Saltar para o conteúdo
      </a>
      <aside>
        <strong className="font-display text-2xl">
          PONTO <span className="text-brand">CAR</span>
        </strong>
        <nav aria-label="Administração">
          <Link href="/admin">
            <LayoutDashboard />
            Resumo
          </Link>
          <Link href="/admin/viaturas">
            <CarFront />
            Viaturas
          </Link>
          <Link href="/admin/atividade">
            <History />
            Atividade
          </Link>
          <Link href="/admin/crm" prefetch={false}>
            <Users />
            CRM
          </Link>
          <Link href="/admin/reconciliacao">
            <FolderSync />
            Armazenamento
          </Link>
        </nav>
        <form method="post" action="/admin/logout">
          <button>
            <LogOut />
            Terminar sessão
          </button>
        </form>
      </aside>
      <div id="trabalho" tabIndex={-1}>
        <Breadcrumbs />
        {children}
      </div>
    </div>
  );
}
