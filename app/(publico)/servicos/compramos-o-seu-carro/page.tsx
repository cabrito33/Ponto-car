import { demoMode, loadCatalog } from '@/lib/catalog/server';
import { isPublicIntakeEnabled } from '@/lib/crm/public-intake-db';
import type { IntakeVehicleOption } from '@/components/crm/PublicIntakeForm';
import { TradeInClient } from './TradeInClient';

export const dynamic = 'force-dynamic';

export default async function CompramosOSeuCarroPage({
  searchParams,
}: {
  searchParams: Promise<{ viatura?: string }>;
}) {
  const intakeEnabled = isPublicIntakeEnabled();
  let vehicles: IntakeVehicleOption[] = [];
  let preselectedVehicleId = '';

  if (intakeEnabled && !demoMode) {
    const [catalog, params] = await Promise.all([loadCatalog('all'), searchParams]);
    if (catalog.ok) {
      vehicles = catalog.cars.map((car) => ({
        id: car.id,
        label: `${car.marca} ${car.modelo}${car.versao ? ` ${car.versao}` : ''} (${car.ano})`,
        estado: car.estado,
      }));
      if (params.viatura && vehicles.some((v) => v.id === params.viatura)) {
        preselectedVehicleId = params.viatura;
      }
    }
  }

  return (
    <TradeInClient
      demoMode={demoMode}
      intakeEnabled={intakeEnabled}
      vehicles={vehicles}
      preselectedVehicleId={preselectedVehicleId}
    />
  );
}
