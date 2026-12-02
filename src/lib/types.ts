// Types for the car and other entities
export interface CarPhoto {
  src: string;
  thumbnail?: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface Car {
  id: string;
  slug: string;
  marca: string;
  modelo: string;
  versao: string;
  preco: number;
  precoAnterior?: number;
  ano: number;
  mes: number;
  km: number;
  combustivel: 'Gasolina' | 'Diesel' | 'Híbrido' | 'Elétrico' | 'GPL';
  caixa: 'Manual' | 'Automática';
  potencia?: number; // cv
  cilindrada?: number; // cc
  emissoes?: number; // g/km
  cor: string;
  portas: number;
  lugares: number;
  segmento: string;
  estado: 'Disponível' | 'Reservado' | 'Vendido';
  ivaDedutivel: boolean;
  historicoManutencao?: string;
  livroRevisoes: boolean;
  garantiaMeses?: number;
  destaque?: boolean;
  imagens: string[];
  fotos?: CarPhoto[];
  imagemAlt?: string;
  equipamento: string[];
  descricao: string;
  dataEntrada: string; // ISO format
}
