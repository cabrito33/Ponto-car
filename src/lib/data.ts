import type { Car } from './types';

export function matchesModel(car: Car, query: string): boolean {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalize(`${car.modelo} ${car.versao}`).includes(normalize(query));
}

export function getCars(source: Car[], filters?: {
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
}): { cars: Car[]; total: number; page: number } {
  let cars = source.filter(car => car.estado === (filters?.estado || 'Disponível'));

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
    cars = cars.filter(c => c.combustivel.toLowerCase() === filters.combustivel!.toLowerCase());
  }
  if (filters?.caixa) {
    cars = cars.filter(c => c.caixa.toLowerCase() === filters.caixa!.toLowerCase());
  }
  if (filters?.segmento) {
    cars = cars.filter(c => c.segmento.toLowerCase() === filters.segmento!.toLowerCase());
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
  const limit = Math.max(1, Math.floor(filters?.limit || 12));
  const page = Math.min(Math.max(1, Math.ceil(cars.length / limit)), Math.max(1, Math.floor(filters?.page || 1)));
  const start = (page - 1) * limit;
  const paginatedCars = cars.slice(start, start + limit);

  return { cars: paginatedCars, total: cars.length, page };
}

export function getSimilarCars(source: Car[], car: Car, limit = 4): Car[] {
  return source
    .filter(c => c.estado === 'Disponível' && c.id !== car.id && (c.marca === car.marca || c.segmento === car.segmento))
    .slice(0, limit);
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