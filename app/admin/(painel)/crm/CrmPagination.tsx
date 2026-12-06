import Link from 'next/link';
import { CRM_MAX_PAGE, CRM_PAGE_SIZE } from '@/lib/crm/list-settings';

export function CrmPagination({
  basePath,
  page,
  total,
  params,
}: {
  basePath: string;
  page: number;
  total: number;
  params?: Record<string, string | undefined>;
}) {
  const totalPages = Math.min(CRM_MAX_PAGE, Math.max(1, Math.ceil(total / CRM_PAGE_SIZE)));
  if (totalPages <= 1) return null;

  const hrefFor = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v && v !== 'all') sp.set(k, v);
      }
    }
    if (targetPage > 1) sp.set('page', String(targetPage));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <nav aria-label="Paginação" className="crm-pagination">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} prefetch={false} className="crm-page-btn">
          Anterior
        </Link>
      ) : (
        <span className="crm-page-btn is-disabled" aria-disabled="true">Anterior</span>
      )}
      <span className="admin-muted">
        Página {page} de {totalPages} ({total} registos)
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} prefetch={false} className="crm-page-btn">
          Seguinte
        </Link>
      ) : (
        <span className="crm-page-btn is-disabled" aria-disabled="true">Seguinte</span>
      )}
    </nav>
  );
}
