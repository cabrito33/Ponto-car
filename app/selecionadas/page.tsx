import SelectionContent from './SelectionContent';
import { loadCatalog, demoMode } from '@/lib/catalog/server';
import { CatalogUnavailable } from '@/components/cars/CatalogUnavailable';

export default async function Page() {
  const result = await loadCatalog('all');
  if (!result.ok) return <CatalogUnavailable />;
  return <SelectionContent cars={result.cars} demo={demoMode} />;
}
