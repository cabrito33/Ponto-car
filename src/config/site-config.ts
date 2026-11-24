// Contactos publicados em https://www.pontocar.pt/contactos (18-11-2026).
// A publicação na fonte oficial não substitui a confirmação pelo proprietário.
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
    address: 'Rua Comandante Ramiro Correia Nº2C Loja, 2700-206 Amadora',
    openingHours: 'Contacte-nos para confirmar o horário antes da visita.',
  },
  contact: {
    phone: '+351 912 339 030',
    email: 'vendas@pontocar.pt',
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
  warranty: 'Garantia até 36 meses',
  financing: {
    maxTerm: 'Até 120 meses',
    maxPrazo: 120,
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
    'Confirmar telefone, email e morada publicados no site oficial',
    'Horário de funcionamento de todos os dias',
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
