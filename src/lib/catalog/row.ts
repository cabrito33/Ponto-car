import type { Car } from '../types';

export interface CatalogRow {
  id: string; slug: string; marca: string; modelo: string; versao: string;
  ano: number; mes: number; km: number; preco: number; preco_anterior: number | null;
  potencia: number | null; cilindrada: number | null; emissoes: number | null;
  combustivel: Car['combustivel']; caixa: Car['caixa']; estado: Car['estado'];
  cor: string; portas: number; lugares: number; segmento: string; descricao: string;
  iva_dedutivel: boolean; livro_revisoes: boolean; garantia_meses: number | null;
  destaque: boolean; created_at: string;
  vehicle_images: { id: string; object_path: string; alt: string; position: number; is_primary: boolean }[];
  vehicle_features: { features: { name: string } }[];
}

export function fromRow(row: CatalogRow): Car {
  const images = [...row.vehicle_images].sort((a, b) =>
    Number(b.is_primary) - Number(a.is_primary) || a.position - b.position || a.id.localeCompare(b.id));
  return {
    id: row.id, slug: row.slug, marca: row.marca, modelo: row.modelo, versao: row.versao,
    ano: row.ano, mes: row.mes, km: row.km, preco: row.preco, precoAnterior: row.preco_anterior ?? undefined,
    potencia: row.potencia ?? undefined, cilindrada: row.cilindrada ?? undefined, emissoes: row.emissoes ?? undefined,
    combustivel: row.combustivel, caixa: row.caixa, estado: row.estado, cor: row.cor, portas: row.portas,
    lugares: row.lugares, segmento: row.segmento, descricao: row.descricao, ivaDedutivel: row.iva_dedutivel,
    livroRevisoes: row.livro_revisoes, garantiaMeses: row.garantia_meses ?? undefined, destaque: row.destaque,
    dataEntrada: row.created_at, imagens: images.map(i => '/media/vehicles/' + i.object_path),
    imagemAlt: images[0]?.alt, equipamento: row.vehicle_features.map(f => f.features.name).sort(),
  };
}
