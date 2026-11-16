export const siteConfig = {
  name: 'Ponto Car',
  tagline: 'Comércio Automóvel',
  company: {
    name: 'Ponto Car',
    legalName: 'Pinheiro & Barradas Lda',
    nif: '519369491',
    founded: '[A confirmar com o stand]',
    toString() {
      return 'Pinheiro & Barradas Lda';
    },
  },
  nif: '519369491',
  location: {
    city: 'Amadora',
    address: 'Amadora, Portugal [Morada exata a confirmar com o stand]',
    coords: { lat: 38.7565, lng: -9.2392 },
    openingHours: {
      weekdays: '[Horário a confirmar com o stand]',
      saturday: '[Horário a confirmar com o stand]',
      sunday: 'Encerrado',
    },
  },
  contact: {
    phone: '+351 912 339 030',
    email: '[Email a confirmar com o stand]',
    whatsapp: 'https://wa.me/351912339030',
    whatsappFormatted: '+351 912 339 030',
    facebook: 'https://www.facebook.com/profile.php?id=61572165093294',
    instagram: 'https://www.instagram.com/pontocar.pt',
  },
  whatsapp: {
    number: '+351 912 339 030',
    url: 'https://wa.me/351912339030',
  },
  social: {
    facebook: 'https://www.facebook.com/profile.php?id=61572165093294',
    instagram: 'https://www.instagram.com/pontocar.pt',
  },
  hours: {
    weekdays: '[Horário a confirmar com o stand]',
    saturday: '[Horário a confirmar com o stand]',
    sunday: 'Encerrado',
  },
  warranty: 'Garantia até 36 meses',
  showMonthlyPrice: false, // Flag legal: ocultar "Desde X €/mês" até confirmação dos termos regulatórios
  financing: {
    maxTerm: 'Até 120 meses',
    taxaBase: 0.08,
    maxPrazo: 120,
  },
  stockStats: {
    totalCars: 12,
    brands: ['Opel', 'Volkswagen', 'Mercedes-Benz', 'BMW', 'Audi', 'Toyota', 'Peugeot', 'Renault', 'Nissan'],
  },
  services: [
    {
      number: '01',
      title: 'Financiamento Automóvel',
      slug: 'financiamento',
      desc: 'Soluções flexíveis de crédito automóvel até 120 meses, com planos ajustados às suas possibilidades financeiras.',
      image: '/images/services/financiamento.jpg',
    },
    {
      number: '02',
      title: 'Viatura sob Encomenda',
      slug: 'viatura-sob-encomenda',
      desc: 'Procura uma viatura específica? Localizamos, vistoriamos e entregamos o carro exatamente como deseja com garantia total.',
      image: '/images/services/sob-encomenda.jpg',
    },
    {
      number: '03',
      title: 'Compramos o Seu Carro',
      slug: 'compramos-o-seu-carro',
      desc: 'Avaliação presencial ou online sem compromisso do seu veículo atual para retoma ou aquisição direta pelo stand.',
      image: '/images/services/retoma.jpg',
    },
  ],
  placeholdersToConfirm: [
    'Morada exata do stand em Amadora',
    'Horário de funcionamento formal (segunda a sábado)',
    'Endereço de email institucional',
    'Ano de fundação do stand / histórico da empresa',
  ],
};

export const brandColors = {
  bg: '#F6F3EF',
  bgAlt: '#EDE8E1',
  surface: '#FFFFFF',
  text: '#23262B',
  textMuted: '#5E636B',
  silver: '#CBCCCE',
  silverDark: '#8F9193',
  line: 'rgba(35, 38, 43, 0.10)',
  brand: '#E01F29',
  brandDark: '#B71C24',
  brandSoft: '#FCE8E9',
  footerBg: '#23262B',
  whatsapp: '#25D366',
};

export function isOpenToday(): boolean {
  if (typeof window === 'undefined') return true;
  const day = new Date().getDay();
  return day !== 0; // Aberto de Segunda a Sábado
}
