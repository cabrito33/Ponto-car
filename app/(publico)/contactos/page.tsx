import { demoMode } from '@/lib/catalog/server';
import { isPublicIntakeEnabled } from '@/lib/crm/public-intake-db';
import { ContactosClient } from './ContactosClient';

export const dynamic = 'force-dynamic';

export default function ContactosPage() {
  return <ContactosClient demoMode={demoMode} intakeEnabled={isPublicIntakeEnabled()} />;
}
