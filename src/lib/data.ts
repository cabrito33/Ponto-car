import type { Car } from './types';

// Adapter 1: Dados MOCK
import { MOCK_CARS } from './types';

export const AVAILABLE_CARS = MOCK_CARS.filter(car => car.estado === 'Disponível');

export function matchesModel(car: Car, query: string): boolean {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalize(`${car.modelo} ${car.versao}`).includes(normalize(query));
}

// =============================================
// CAMADA DE DADOS ABSTRATA - Carros
// =============================================
// Permite trocar a fonte de dados sem mexer nas páginas
// Adapter 2: Vazio e documentado para integração real

// TODO: Adapter 2 - Integração com stock real
// Opções de integração:
// 1. Feed JSON/CSV do fornecedor (ex: ACAP, AutoData, etc.)
// 2. API REST do CRM/Stock manager
// 3. Webhook para atualizações em tempo real
// 4. Importação periódica via CSV/Excel
//
// Exemplo de estrutura esperada do feed:
// [
//   { id: "123", marca: "BMW", modelo: "Serie 3", ..., imagens: ["url1", "url2"] }
// ]

/**
 * Obtém carros com filtros opcionais
 */
export async function getCars(filters?: {
  marca?: string;
  modelo?: string;
  precoMin?: number;
  precoMax?: number;
  anoMin?: number;
  anoMax?: number;
  kmMax?: number;
  combustivel?: string;
  caixa?: string;
  segmento?: string;
  lugares?: number;
  ivaDedutivel?: boolean;
  estado?: 'Disponível' | 'Reservado' | 'Vendido';
  orderBy?: 'recentes' | 'preco-asc' | 'preco-desc' | 'ano' | 'km' | 'marca';
  page?: number;
  limit?: number;
}): Promise<{ cars: Car[]; total: number }> {
  // MOCK: filtrar em memória
  let cars = MOCK_CARS.filter(car => car.estado === (filters?.estado || 'Disponível'));

  if (filters?.marca) {
    cars = cars.filter(c => c.marca.toLowerCase() === filters.marca!.toLowerCase());
  }
  if (filters?.modelo) {
    cars = cars.filter(c => matchesModel(c, filters.modelo!));
  }
  if (filters?.precoMin !== undefined) {
    cars = cars.filter(c => c.preco >= filters.precoMin!);
  }
  if (filters?.precoMax !== undefined) {
    cars = cars.filter(c => c.preco <= filters.precoMax!);
  }
  if (filters?.anoMin !== undefined) {
    cars = cars.filter(c => c.ano >= filters.anoMin!);
  }
  if (filters?.anoMax !== undefined) {
    cars = cars.filter(c => c.ano <= filters.anoMax!);
  }
  if (filters?.kmMax !== undefined) {
    cars = cars.filter(c => c.km <= filters.kmMax!);
  }
  if (filters?.combustivel) {
    cars = cars.filter(c => c.combustivel === filters.combustivel);
  }
  if (filters?.caixa) {
    cars = cars.filter(c => c.caixa === filters.caixa);
  }
  if (filters?.segmento) {
    cars = cars.filter(c => c.segmento === filters.segmento);
  }
  if (filters?.lugares !== undefined) {
    cars = cars.filter(c => c.lugares === filters.lugares);
  }
  if (filters?.ivaDedutivel) {
    cars = cars.filter(c => c.ivaDedutivel);
  }
  if (filters?.estado) {
    cars = cars.filter(c => c.estado === filters.estado);
  }

  // Ordenação
  const orderBy = filters?.orderBy || 'recentes';
  cars.sort((a, b) => {
    switch (orderBy) {
      case 'preco-asc': return a.preco - b.preco;
      case 'preco-desc': return b.preco - a.preco;
      case 'ano': return b.ano - a.ano;
      case 'km': return a.km - b.km;
      case 'marca': return a.marca.localeCompare(b.marca);
      case 'recentes':
      default:
        return new Date(b.dataEntrada).getTime() - new Date(a.dataEntrada).getTime();
    }
  });

  // Paginação
  const page = filters?.page || 1;
  const limit = filters?.limit || 12;
  const start = (page - 1) * limit;
  const paginatedCars = cars.slice(start, start + limit);

  return { cars: paginatedCars, total: cars.length };
}

/**
 * Obtém um carro por slug
 */
export async function getCarBySlug(slug: string): Promise<Car | null> {
  return MOCK_CARS.find(c => c.slug === slug) || null;
}

/**
 * Obtém opções de filtro com contagens
 */
export async function getFilterOptions(): Promise<{
  marcas: { value: string; label: string; count: number }[];
  modelos: { value: string; label: string; count: number }[];
  combustiveis: { value: string; label: string; count: number }[];
  caixas: { value: string; label: string; count: number }[];
  segmentos: { value: string; label: string; count: number }[];
  faixasPreco: { min: number; max: number }[];
}> {
  const cars = MOCK_CARS.filter(c => c.estado === 'Disponível');

  const marcasMap = new Map<string, number>();
  const modelosMap = new Map<string, number>();
  const combustiveisMap = new Map<string, number>();
  const caixasMap = new Map<string, number>();
  const segmentosMap = new Map<string, number>();
  let precoMin = Infinity, precoMax = 0;

  cars.forEach(car => {
    marcasMap.set(car.marca, (marcasMap.get(car.marca) || 0) + 1);
    modelosMap.set(car.modelo, (modelosMap.get(car.modelo) || 0) + 1);
    combustiveisMap.set(car.combustivel, (combustiveisMap.get(car.combustivel) || 0) + 1);
    caixasMap.set(car.caixa, (caixasMap.get(car.caixa) || 0) + 1);
    segmentosMap.set(car.segmento, (segmentosMap.get(car.segmento) || 0) + 1);
    precoMin = Math.min(precoMin, car.preco);
    precoMax = Math.max(precoMax, car.preco);
  });

  return {
    marcas: Array.from(marcasMap.entries()).map(([value, count]) => ({ value, label: value, count })),
    modelos: Array.from(modelosMap.entries()).map(([value, count]) => ({ value, label: value, count })),
    combustiveis: Array.from(combustiveisMap.entries()).map(([value, count]) => ({ value, label: value, count })),
    caixas: Array.from(caixasMap.entries()).map(([value, count]) => ({ value, label: value, count })),
    segmentos: Array.from(segmentosMap.entries()).map(([value, count]) => ({ value, label: value, count })),
    faixasPreco: [
      { min: 0, max: 10000 },
      { min: 10000, max: 20000 },
      { min: 20000, max: 30000 },
      { min: 30000, max: 50000 },
      { min: 50000, max: precoMax },
    ].filter(f => cars.some(c => c.preco >= f.min && c.preco <= f.max)),
  };
}

/**
 * Obtém carros semelhantes (mesma marca/segmento)
 */
export async function getSimilarCars(car: Car, limit = 4): Promise<Car[]> {
  return MOCK_CARS
    .filter(c => c.estado === 'Disponível' && c.id !== car.id && (c.marca === car.marca || c.segmento === car.segmento))
    .slice(0, limit);
}

/**
 * Obtém marcas presentes no stock
 */
export async function getBrandsInStock(): Promise<string[]> {
  const brands = new Set(AVAILABLE_CARS.map(c => c.marca));
  return Array.from(brands).sort();
}

/**
 * Calcula prestação mensal estimada
 * Fórmula: P = VA * (i * (1+i)^n) / ((1+i)^n - 1)
 */
export function calculateMonthlyPayment(
  vehiclePrice: number,
  downPayment: number,
  termMonths: number,
  interestRate: number // Taxa anual hipotética escolhida pelo utilizador; não é uma oferta.
): { monthlyPayment: number; totalPayment: number; totalInterest: number } {
  if (![vehiclePrice, downPayment, termMonths, interestRate].every(Number.isFinite) || vehiclePrice < 0 || downPayment < 0 || downPayment > vehiclePrice || !Number.isInteger(termMonths) || termMonths <= 0 || interestRate < 0) {
    throw new RangeError('Parâmetros inválidos para a simulação.');
  }
  const principal = vehiclePrice - downPayment;
  const monthlyRate = interestRate / 100 / 12;

  if (monthlyRate === 0) {
    return {
      monthlyPayment: Math.round(principal / termMonths * 100) / 100,
      totalPayment: principal,
      totalInterest: 0,
    };
  }

  const payment = principal * monthlyRate / -Math.expm1(-termMonths * Math.log1p(monthlyRate));
  const totalPayment = payment * termMonths;
  const totalInterest = totalPayment - principal;

  return {
    monthlyPayment: Math.round(payment * 100) / 100,
    totalPayment: Math.round(totalPayment * 100) / 100,
    totalInterest: Math.round(totalInterest * 100) / 100,
  };
}

/**
 * Formata preço em € (pt-PT) com separador de milhares e espaço não-quebrável antes de €
 * Ex: 12 900 €
 */
export function formatPrice(price: number): string {
  if (typeof price !== 'number' || isNaN(price)) return '0\u00A0€';
  const formatted = new Intl.NumberFormat('pt-PT', {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).format(Math.round(price));
  return `${formatted}\u00A0€`;
}

/**
 * Formata quilometragem (pt-PT) com separador de milhares + " km"
 * Ex: 237 000 km
 */
export function formatKm(km: number): string {
  if (typeof km !== 'number' || isNaN(km)) return '0 km';
  const formatted = new Intl.NumberFormat('pt-PT', {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).format(Math.round(km));
  return `${formatted} km`;
}

/**
 * Gera slug a partir de marca, modelo e ano
 */
export function generateSlug(marca: string, modelo: string, ano: number): string {
  const base = `${marca} ${modelo} ${ano}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return base;
}