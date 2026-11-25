import type { Car } from '../types';

import type { CatalogRow } from './server';

// CHECK constraints are returned as plain text by PostgREST type generation.
function catalogValue<T extends string>(value: string, allowed: readonly T[]): T {
  const match = allowed.find(item => item === value);
  if (!match) throw new Error('Valor de catálogo inválido.');
  return match;
}

export function fromRow(row: CatalogRow): Car {
  const images = [...row.vehicle_images].sort((a, b) =>
    Number(b.is_primary) - Number(a.is_primary) || a.position - b.position || a.id.localeCompare(b.id));
  return {
    id: row.id, slug: row.slug, marca: row.marca, modelo: row.modelo, versao: row.versao,
    ano: row.ano, mes: row.mes, km: row.km, preco: row.preco, precoAnterior: row.preco_anterior ?? undefined,
    potencia: row.potencia ?? undefined, cilindrada: row.cilindrada ?? undefined, emissoes: row.emissoes ?? undefined,
    combustivel: catalogValue(row.combustivel, ['Gasolina','Diesel','Híbrido','Elétrico','GPL'] as const),
    caixa: catalogValue(row.caixa, ['Manual','Automática'] as const),
    estado: catalogValue(row.estado, ['Disponível','Reservado','Vendido'] as const),
    cor: row.cor, portas: row.portas,
    lugares: row.lugares, segmento: row.segmento, descricao: row.descricao, ivaDedutivel: row.iva_dedutivel,
    historicoManutencao: row.historico_manutencao ?? undefined,
    livroRevisoes: row.livro_revisoes, garantiaMeses: row.garantia_meses ?? undefined, destaque: row.destaque,
    dataEntrada: row.created_at, imagens: images.map(i => '/media/vehicles/' + i.object_path),
    imagemAlt: images[0]?.alt, equipamento: row.vehicle_features.map(f => f.features.name).sort(),
  };
}
