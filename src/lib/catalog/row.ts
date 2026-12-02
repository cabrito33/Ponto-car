import type { Car, CarPhoto } from '../types';
import type { CatalogRow } from './server';

// CHECK constraints are returned as plain text by PostgREST type generation.
function catalogValue<T extends string>(value: string, allowed: readonly T[]): T {
  const match = allowed.find(item => item === value);
  if (!match) throw new Error('Valor de catálogo inválido.');
  return match;
}

function readDimensions(manifestValue: unknown): { width: number; height: number } | undefined {
  if (!manifestValue || typeof manifestValue !== 'object' || !('gallery' in manifestValue)) return undefined;
  const g = (manifestValue as { gallery?: unknown }).gallery;
  if (!g || typeof g !== 'object') return undefined;
  const width = (g as { width?: unknown }).width;
  const height = (g as { height?: unknown }).height;
  if (typeof width === 'number' && Number.isInteger(width) && width > 0 &&
    typeof height === 'number' && Number.isInteger(height) && height > 0) {
    return { width, height };
  }
  return undefined;
}

export function fromRow(row: CatalogRow): Car {
  const images = row.vehicle_images.filter(img => img.photo_state === 'published').sort((a, b) =>
    Number(b.is_primary) - Number(a.is_primary) || a.position - b.position || a.id.localeCompare(b.id));
  const fotos = images.map((img): CarPhoto => {
    const src = '/media/vehicles/' + row.id + '/' + img.id + '.webp';
    return { src, thumbnail: src + '?thumb=1', alt: img.alt, ...readDimensions(img.manifest) };
  });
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
    dataEntrada: row.created_at, imagens: fotos.map(f => f.src), fotos,
    imagemAlt: images[0]?.alt, equipamento: row.vehicle_features.map(f => f.features.name).sort(),
  };
}
