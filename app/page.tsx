import HomeContent from './HomeContent';
import { loadCatalog, demoMode } from '@/lib/catalog/server';
import { CatalogUnavailable } from '@/components/cars/CatalogUnavailable';

export default async function Page() {
  const result = await loadCatalog('available');
  if (!result.ok) return <CatalogUnavailable />;
  return <HomeContent cars={result.cars} demo={demoMode} />;
}
