import { requireAdmin } from '@/lib/supabase/admin';
import { fetchReconcileReport } from '@/lib/photos/reconcile';
import { ReconciliacaoClient } from '../../ReconciliacaoClient';

export default async function ReconciliacaoPage() {
  const db = await requireAdmin();
  const initialReport = await fetchReconcileReport(db);
  return (
    <>
      <h1>Armazenamento e limpeza controlada</h1>
      <ReconciliacaoClient initialReport={initialReport} />
    </>
  );
}
