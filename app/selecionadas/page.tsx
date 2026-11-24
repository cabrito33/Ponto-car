'use client';

import Link from 'next/link';
import { MOCK_CARS } from '@/lib/types';
import { formatPrice, formatKm } from '@/lib/data';
import { CarCard } from '@/components/cars/CarCard';
import { useCarSelection } from '@/components/cars/CarSelection';
import { PageHeader } from '@/components/layout/PageHeader';

export default function SelecionadasPage() {
  const { favorites, comparison, toggleComparison, clear } = useCarSelection();
  const selected = MOCK_CARS.filter(car => comparison.includes(car.id));
  const saved = MOCK_CARS.filter(car => favorites.includes(car.id));
  return <>
    <PageHeader title="Favoritos e comparação" breadcrumbs={[{ label: 'Seleção' }]} subtitle="A seleção mantém-se ao navegar neste site e é apagada ao recarregar ou fechar a página. Não é guardada nem enviada ao stand." />
    <div className="container mx-auto max-w-[1320px] px-6 sm:px-8 py-12 space-y-10">
      <div className="flex flex-wrap gap-6 items-center">
        <Link href="/stock" className="underline">Escolher viaturas de demonstração</Link>
        <button type="button" onClick={clear} disabled={!favorites.length && !comparison.length} className="border border-line rounded-xl px-4 py-3 disabled:opacity-50">Limpar seleção</button>
      </div>
      <section aria-labelledby="comparison-title">
        <h2 id="comparison-title" className="font-display text-2xl font-bold mb-4">Comparação ({selected.length}/3)</h2>
        {selected.length < 2 && <p className="text-text-muted mb-4">Selecione duas ou três viaturas no catálogo para comparar.</p>}
        {selected.length > 0 && <div className="overflow-x-auto rounded-2xl border border-line" tabIndex={0} role="region" aria-label="Tabela de comparação, deslocável na horizontal">
          <table className="w-full text-sm text-left bg-bg-2">
            <caption className="text-left p-4 text-text-muted">Dados de demonstração; não constituem ofertas comerciais.</caption>
            <thead><tr><th scope="col" className="p-4">Característica</th>{selected.map(car => <th scope="col" className="p-4 min-w-48" key={car.id}><Link href={`/stock/${car.slug}`} className="underline">{car.marca} {car.modelo}</Link><button type="button" className="block mt-3 underline text-text-muted" onClick={() => toggleComparison(car.id)} aria-label={`Retirar ${car.marca} ${car.modelo} da comparação`}>Retirar</button></th>)}</tr></thead>
            <tbody>{(['Preço', 'Ano', 'Quilómetros', 'Combustível', 'Caixa', 'Estado'] as const).map(label => <tr key={label} className="border-t border-line"><th scope="row" className="p-4">{label}</th>{selected.map(car => <td className="p-4" key={car.id}>{({ Preço: formatPrice(car.preco), Ano: car.ano, Quilómetros: formatKm(car.km), Combustível: car.combustivel, Caixa: car.caixa, Estado: car.estado })[label]}</td>)}</tr>)}</tbody>
          </table>
        </div>}
      </section>
      <section aria-labelledby="favorites-title">
        <h2 id="favorites-title" className="font-display text-2xl font-bold mb-4">Favoritos ({saved.length})</h2>
        {!saved.length && <p className="text-text-muted">Ainda não selecionou favoritos.</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{saved.map(car => <CarCard car={car} key={car.id} />)}</div>
      </section>
    </div>
  </>;
}
