import { requireCrm } from '@/lib/supabase/crm-auth';
import { vehicleOptions } from '@/lib/crm/records';
import { CrmReadError, CrmRecord } from '../../CrmRecord';
import { ContactForm } from '../ContactForm';

export const dynamic = 'force-dynamic';

export default async function NewContactPage() {
  const client = await requireCrm();
  const vehicles = await vehicleOptions(client, true);
  return (
    <CrmRecord title="Novo cliente">
      {vehicles.error ? <CrmReadError /> : <ContactForm vehicles={vehicles.data} />}
    </CrmRecord>
  );
}
