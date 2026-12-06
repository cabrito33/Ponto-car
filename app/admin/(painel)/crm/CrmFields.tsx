import { ORIGINS, ORIGIN_LABELS } from '@/lib/crm/labels';

export type VehicleOption = { id: string; marca: string; modelo: string; ano: number; versao: string };

export function OriginField() {
  return (
    <label><span id="crm-origin-label">Origem</span>
      <select aria-labelledby="crm-origin-label" name="origin" defaultValue="phone">
        {ORIGINS.map(origin => <option key={origin} value={origin}>{ORIGIN_LABELS[origin]}</option>)}
      </select>
    </label>
  );
}

export function VehicleField({ vehicles, original, onChange }: {
  vehicles: VehicleOption[]; original?: { id: string | null; label: string | null }; onChange?: () => void;
}) {
  return (
    <label><span id="crm-vehicle-label">Viatura</span>
      <select aria-labelledby="crm-vehicle-label" name="vehicle" defaultValue={original?.id ?? ''} onChange={onChange}>
        <option value="">Sem viatura</option>
        {original?.id && !vehicles.some(vehicle => vehicle.id === original.id) && (
          <option value={original.id}>{original.label ?? 'Viatura atual'}</option>
        )}
        {vehicles.map(vehicle => (
          <option value={vehicle.id} key={vehicle.id}>
            {vehicle.marca} {vehicle.modelo} {vehicle.versao} ({vehicle.ano})
          </option>
        ))}
      </select>
    </label>
  );
}

export const field = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

export type ContactCandidate = { contact_id: string; name: string; email_match: boolean; phone_match: boolean };

export function isContactCandidate(value: unknown): value is ContactCandidate {
  return !!value && typeof value === 'object' && 'contact_id' in value && typeof value.contact_id === 'string' &&
    'name' in value && typeof value.name === 'string' &&
    'email_match' in value && typeof value.email_match === 'boolean' &&
    'phone_match' in value && typeof value.phone_match === 'boolean';
}

export function matchingChannels(candidate: ContactCandidate) {
  return [candidate.email_match && 'email', candidate.phone_match && 'telefone'].filter(Boolean).join(' e ');
}
