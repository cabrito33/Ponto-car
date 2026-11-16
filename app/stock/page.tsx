'use client';

import { useState, useMemo, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  SlidersHorizontal,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Filter,
  Check,
  Tag,
  Gauge,
  Calendar,
  Layers,
  Fuel,
  Cog,
} from 'lucide-react';
import { MOCK_CARS } from '@/lib/types';
import { CarCard } from '@/components/cars/CarCard';
import { PageCover } from '@/components/layout/PageCover';

function StockContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Read initial values from URL query parameters
  const initialMarca = searchParams.get('marca') || '';
  const initialModelo = searchParams.get('modelo') || '';
  const initialPrecoMax = searchParams.get('precoMax') ? Number(searchParams.get('precoMax')) : '';
  const initialAnoMin = searchParams.get('anoMin') ? Number(searchParams.get('anoMin')) : '';
  const initialAnoMax = searchParams.get('anoMax') ? Number(searchParams.get('anoMax')) : '';
  const initialKmMax = searchParams.get('kmMax') ? Number(searchParams.get('kmMax')) : '';
  const initialCombustivel = searchParams.get('combustivel') || '';
  const initialCaixa = searchParams.get('caixa') || '';
  const initialSegmento = searchParams.get('segmento') || '';
  const initialIva = searchParams.get('iva') === 'true';

  // Shared Filter State
  const [marca, setMarca] = useState<string>(initialMarca);
  const [modelo, setModelo] = useState<string>(initialModelo);
  const [combustivel, setCombustivel] = useState<string>(initialCombustivel);
  const [caixa, setCaixa] = useState<string>(initialCaixa);
  const [segmento, setSegmento] = useState<string>(initialSegmento);
  const [precoMax, setPrecoMax] = useState<number | ''>(initialPrecoMax);
  const [anoMin, setAnoMin] = useState<number | ''>(initialAnoMin);
  const [anoMax, setAnoMax] = useState<number | ''>(initialAnoMax);
  const [kmMax, setKmMax] = useState<number | ''>(initialKmMax);
  const [ivaDedutivelOnly, setIvaDedutivelOnly] = useState<boolean>(initialIva);
  const [orderBy, setOrderBy] = useState<string>('recentes');

  // Expanded detailed search in floating panel
  const [detailedOpen, setDetailedOpen] = useState(false);

  // Sync state with URL searchParams
  useEffect(() => {
    const params = new URLSearchParams();
    if (marca) params.set('marca', marca);
    if (modelo) params.set('modelo', modelo);
    if (precoMax !== '') params.set('precoMax', precoMax.toString());
    if (anoMin !== '') params.set('anoMin', anoMin.toString());
    if (anoMax !== '') params.set('anoMax', anoMax.toString());
    if (kmMax !== '') params.set('kmMax', kmMax.toString());
    if (combustivel) params.set('combustivel', combustivel);
    if (caixa) params.set('caixa', caixa);
    if (segmento) params.set('segmento', segmento);
    if (ivaDedutivelOnly) params.set('iva', 'true');

    const queryString = params.toString();
    const newUrl = queryString ? `${pathname}?${queryString}` : pathname;
    window.history.replaceState(null, '', newUrl);
  }, [marca, modelo, precoMax, anoMin, anoMax, kmMax, combustivel, caixa, segmento, ivaDedutivelOnly, pathname]);

  // Dynamic filter options based on stock
  const marcas = useMemo(() => Array.from(new Set(MOCK_CARS.map((c) => c.marca))).sort(), []);
  const segmentos = useMemo(() => Array.from(new Set(MOCK_CARS.map((c) => c.segmento))).sort(), []);
  const combustiveis = ['Diesel', 'Gasolina', 'Híbrido', 'Elétrico'];

  // Filtered & Sorted Cars
  const filteredCars = useMemo(() => {
    return MOCK_CARS.filter((car) => {
      if (marca && car.marca.toLowerCase() !== marca.toLowerCase()) return false;
      if (modelo && !car.modelo.toLowerCase().includes(modelo.toLowerCase())) return false;
      if (combustivel && car.combustivel.toLowerCase() !== combustivel.toLowerCase()) return false;
      if (caixa && car.caixa.toLowerCase() !== caixa.toLowerCase()) return false;
      if (segmento && car.segmento.toLowerCase() !== segmento.toLowerCase()) return false;
      if (precoMax !== '' && car.preco > precoMax) return false;
      if (anoMin !== '' && car.ano < anoMin) return false;
      if (anoMax !== '' && car.ano > anoMax) return false;
      if (kmMax !== '' && car.km > kmMax) return false;
      if (ivaDedutivelOnly && !car.ivaDedutivel) return false;
      return true;
    }).sort((a, b) => {
      switch (orderBy) {
        case 'preco-asc':
          return a.preco - b.preco;
        case 'preco-desc':
          return b.preco - a.preco;
        case 'ano-desc':
          return b.ano - a.ano;
        case 'km-asc':
          return a.km - b.km;
        default:
          return new Date(b.dataEntrada).getTime() - new Date(a.dataEntrada).getTime();
      }
    });
  }, [marca, modelo, combustivel, caixa, segmento, precoMax, anoMin, anoMax, kmMax, ivaDedutivelOnly, orderBy]);

  // Reset all filters
  const clearFilters = () => {
    setMarca('');
    setModelo('');
    setCombustivel('');
    setCaixa('');
    setSegmento('');
    setPrecoMax('');
    setAnoMin('');
    setAnoMax('');
    setKmMax('');
    setIvaDedutivelOnly(false);
    setOrderBy('recentes');
  };

  const hasActiveFilters =
    Boolean(marca) ||
    Boolean(modelo) ||
    Boolean(combustivel) ||
    Boolean(caixa) ||
    Boolean(segmento) ||
    precoMax !== '' ||
    anoMin !== '' ||
    anoMax !== '' ||
    kmMax !== '' ||
    ivaDedutivelOnly;

  // Smooth scroll down to grid with header offset
  const scrollToGrid = () => {
    const el = document.getElementById('stock-grid-section');
    if (el) {
      const topOffset = 84;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - topOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* ========================================================
          TAREFA 1 & C: CAPA CINEMATOGRÁFICA (<PageCover>)
          ======================================================== */}
      <PageCover
        image="/covers/stock-cover.webp"
        eyebrow="STOCK"
        title="Encontre o seu próximo carro"
        subtitle={`${MOCK_CARS.length} viaturas disponíveis em Amadora com garantia até 36 meses.`}
        breadcrumbs={[{ label: 'Stock' }]}
      >
        {/* ========================================================
            PAINEL DE PESQUISA FLUTUANTE (MESMA LARGURA DO CONTENTOR 1320px)
            ======================================================== */}
        <div className="w-full bg-[#131316]/92 backdrop-blur-xl border border-line rounded-[28px] p-5 sm:p-6 shadow-[0_16px_44px_-10px_rgba(0,0,0,0.85)] relative">
          {/* Linha superior de 1 px em gradiente vermelho */}
          <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-brand to-transparent z-10 pointer-events-none"></div>

          {/* Cantos em L de Assinatura */}
          <div className="corner-l-tl"></div>
          <div className="corner-l-tr"></div>
          <div className="corner-l-bl"></div>
          <div className="corner-l-br"></div>

          {/* Linha 1: Marca, Modelo, Preço máx., Combustível + Botão "Ver N resultados" (Campos 52px) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            {/* Marca */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Marca
              </label>
              <select
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                className="w-full h-[50px] sm:h-[52px] px-3.5 border border-line rounded-xl font-semibold text-xs text-text bg-bg-3 focus:border-brand outline-none transition-colors"
              >
                <option value="">Todas as marcas</option>
                {marcas.map((m) => (
                  <option key={m} value={m} className="bg-bg-2">
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {/* Modelo */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Modelo
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ex: Astra, C 200, Up!..."
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  className="w-full h-[50px] sm:h-[52px] pl-9 pr-3.5 border border-line rounded-xl font-semibold text-xs text-text bg-bg-3 focus:border-brand outline-none transition-colors placeholder:text-text-muted/40"
                />
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Preço Máximo */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Preço Máximo
              </label>
              <select
                value={precoMax}
                onChange={(e) => setPrecoMax(e.target.value ? Number(e.target.value) : '')}
                className="w-full h-[50px] sm:h-[52px] px-3.5 border border-line rounded-xl font-semibold text-xs text-text bg-bg-3 focus:border-brand outline-none transition-colors"
              >
                <option value="">Qualquer valor</option>
                <option value="7500">Até 7 500 €</option>
                <option value="10000">Até 10 000 €</option>
                <option value="15000">Até 15 000 €</option>
                <option value="20000">Até 20 000 €</option>
                <option value="30000">Até 30 000 €</option>
              </select>
            </div>

            {/* Combustível */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Combustível
              </label>
              <select
                value={combustivel}
                onChange={(e) => setCombustivel(e.target.value)}
                className="w-full h-[50px] sm:h-[52px] px-3.5 border border-line rounded-xl font-semibold text-xs text-text bg-bg-3 focus:border-brand outline-none transition-colors"
              >
                <option value="">Todos</option>
                {combustiveis.map((c) => (
                  <option key={c} value={c} className="bg-bg-2">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Botão Vermelho "Ver N resultados" */}
            <div className="sm:col-span-2 lg:col-span-1">
              <button
                type="button"
                onClick={scrollToGrid}
                className="w-full h-[50px] sm:h-[52px] px-4 bg-brand hover:bg-brand-hot text-white font-display font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-brand-sm flex items-center justify-center gap-2 group hover:scale-[1.01]"
              >
                <span>Ver {filteredCars.length} resultados</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
              </button>
            </div>
          </div>

          {/* Linha 2: Chips Rápidos + Pesquisa Detalhada Numa Só Linha */}
          <div className="mt-3.5 pt-3.5 border-t border-line flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted mr-1 hidden sm:inline">
                Atalhos:
              </span>

              {/* Chip 1: Até 10 000 € */}
              <button
                type="button"
                onClick={() => setPrecoMax(precoMax === 10000 ? '' : 10000)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  precoMax === 10000
                    ? 'bg-brand/15 border-brand text-white font-bold shadow-sm'
                    : 'bg-bg-3/80 border-line text-text-muted hover:border-silver/40 hover:text-text'
                }`}
              >
                Até 10 000 €
              </button>

              {/* Chip 2: Híbridos */}
              <button
                type="button"
                onClick={() => setCombustivel(combustivel === 'Híbrido' ? '' : 'Híbrido')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  combustivel === 'Híbrido'
                    ? 'bg-brand/15 border-brand text-white font-bold shadow-sm'
                    : 'bg-bg-3/80 border-line text-text-muted hover:border-silver/40 hover:text-text'
                }`}
              >
                Híbridos
              </button>

              {/* Chip 3: Automáticos */}
              <button
                type="button"
                onClick={() => setCaixa(caixa === 'Automática' ? '' : 'Automática')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  caixa === 'Automática'
                    ? 'bg-brand/15 border-brand text-white font-bold shadow-sm'
                    : 'bg-bg-3/80 border-line text-text-muted hover:border-silver/40 hover:text-text'
                }`}
              >
                Automáticos
              </button>

              {/* Chip 4: IVA Dedutível */}
              <button
                type="button"
                onClick={() => setIvaDedutivelOnly(!ivaDedutivelOnly)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  ivaDedutivelOnly
                    ? 'bg-brand/15 border-brand text-white font-bold shadow-sm'
                    : 'bg-bg-3/80 border-line text-text-muted hover:border-silver/40 hover:text-text'
                }`}
              >
                IVA dedutível
              </button>
            </div>

            {/* Alternar Pesquisa Detalhada */}
            <div className="flex items-center gap-3 ml-auto">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs text-brand hover:text-brand-hot font-bold hover:underline flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Limpar parâmetros</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDetailedOpen(!detailedOpen)}
                className="text-xs font-bold text-text hover:text-brand-text flex items-center gap-1.5 transition-colors focus:outline-none"
              >
                <span>Pesquisa detalhada</span>
                {detailedOpen ? <ChevronUp className="w-4 h-4 text-brand" /> : <ChevronDown className="w-4 h-4 text-brand" />}
              </button>
            </div>
          </div>

          {/* Secção Expandida: Pesquisa Detalhada */}
          {detailedOpen && (
            <div className="mt-4 pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs animate-in fade-in duration-200">
              {/* Caixa de Velocidades */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Caixa de Velocidades
                </label>
                <select
                  value={caixa}
                  onChange={(e) => setCaixa(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                >
                  <option value="">Todas</option>
                  <option value="Manual">Manual</option>
                  <option value="Automática">Automática</option>
                </select>
              </div>

              {/* Segmento / Tipologia */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Segmento
                </label>
                <select
                  value={segmento}
                  onChange={(e) => setSegmento(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                >
                  <option value="">Todos os segmentos</option>
                  {segmentos.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Ano Mínimo */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Ano Mínimo
                </label>
                <input
                  type="number"
                  placeholder="Ex: 2014"
                  value={anoMin}
                  onChange={(e) => setAnoMin(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3.5 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                />
              </div>

              {/* Quilómetros Máximos */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Quilómetros Máx.
                </label>
                <input
                  type="number"
                  placeholder="Ex: 150000"
                  value={kmMax}
                  onChange={(e) => setKmMax(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3.5 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                />
              </div>
            </div>
          )}
        </div>
      </PageCover>

      {/* ========================================================
          CATÁLOGO: TOOLBAR, SIDEBAR & GRELHA DE VIATURAS (1320px)
          ======================================================== */}
      <div id="stock-grid-section" className="container mx-auto px-6 sm:px-8 pt-8 pb-16 flex-1 max-w-[1320px]">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar de filtros (Sincronizada em tempo real) */}
          <aside className="lg:w-72 flex-shrink-0">
            <div className="bg-bg-2 rounded-3xl shadow-card border border-line p-6 sticky top-24">
              <div className="flex items-center justify-between mb-6 pb-3 border-b border-line">
                <h2 className="font-display font-bold text-text text-sm uppercase tracking-wider flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-brand" />
                  <span>Filtros</span>
                </h2>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="text-xs text-brand hover:text-brand-hot font-bold hover:underline flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Limpar</span>
                  </button>
                )}
              </div>

              <div className="space-y-4 text-xs font-semibold">
                {/* Marca */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Marca
                  </label>
                  <select
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                  >
                    <option value="">Todas as marcas</option>
                    {marcas.map((m) => (
                      <option key={m} value={m} className="bg-bg-2">
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Combustível */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Combustível
                  </label>
                  <select
                    value={combustivel}
                    onChange={(e) => setCombustivel(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                  >
                    <option value="">Todos</option>
                    {combustiveis.map((c) => (
                      <option key={c} value={c} className="bg-bg-2">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Caixa */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Caixa
                  </label>
                  <select
                    value={caixa}
                    onChange={(e) => setCaixa(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                  >
                    <option value="">Todas</option>
                    <option value="Manual">Manual</option>
                    <option value="Automática">Automática</option>
                  </select>
                </div>

                {/* Preço Máximo */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Preço Máximo (€)
                  </label>
                  <input
                    type="number"
                    placeholder="Ex: 20000"
                    value={precoMax}
                    onChange={(e) => setPrecoMax(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>

                {/* Ano Mínimo */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Ano Mínimo
                  </label>
                  <input
                    type="number"
                    placeholder="Ex: 2015"
                    value={anoMin}
                    onChange={(e) => setAnoMin(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>

                {/* IVA Dedutível */}
                <div className="pt-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={ivaDedutivelOnly}
                      onChange={(e) => setIvaDedutivelOnly(e.target.checked)}
                      className="w-4 h-4 accent-brand rounded cursor-pointer"
                    />
                    <span className="text-xs text-text font-bold">Apenas IVA Dedutível</span>
                  </label>
                </div>
              </div>
            </div>
          </aside>

          {/* Grid de viaturas */}
          <main className="flex-1">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 bg-bg-2 p-4 rounded-2xl border border-line shadow-card">
              <span className="text-xs font-semibold text-text-muted">
                A mostrar <strong className="text-text font-bold tabular-nums">{filteredCars.length}</strong> {filteredCars.length === 1 ? 'viatura' : 'viaturas'}
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <label className="text-xs text-text-muted whitespace-nowrap">Ordenar por:</label>
                <select
                  value={orderBy}
                  onChange={(e) => setOrderBy(e.target.value)}
                  className="px-3 py-1.5 border border-line rounded-xl text-xs font-semibold bg-bg-3 text-text outline-none focus:border-brand transition-colors cursor-pointer"
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="preco-asc">Preço: menor primeiro</option>
                  <option value="preco-desc">Preço: maior primeiro</option>
                  <option value="ano-desc">Ano mais recente</option>
                  <option value="km-asc">Menor quilometragem</option>
                </select>
              </div>
            </div>

            {/* Grid */}
            {filteredCars.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredCars.map((car) => (
                  <CarCard key={car.id} car={car} />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-bg-2 rounded-3xl border border-line p-8 shadow-card">
                <span className="w-12 h-12 rounded-full bg-brand-glow text-brand flex items-center justify-center text-xl font-black mx-auto mb-4">
                  ●
                </span>
                <h3 className="font-display font-bold text-lg text-text mb-1">
                  Nenhuma viatura encontrada
                </h3>
                <p className="text-text-muted text-xs max-w-sm mx-auto mb-6">
                  Tente ajustar os seus filtros ou faça um pedido de viatura sob encomenda.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    onClick={clearFilters}
                    className="px-5 py-2.5 bg-brand text-white text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-brand-hot transition-colors shadow-brand-sm"
                  >
                    Limpar Filtros
                  </button>
                  <Link
                    href="/servicos/viatura-sob-encomenda"
                    className="px-5 py-2.5 bg-bg-3 hover:bg-bg-2 text-text border border-line text-xs font-bold uppercase tracking-wider rounded-xl transition-colors shadow-sm"
                  >
                    Viatura sob Encomenda
                  </Link>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function StockPage() {
  return (
    <Suspense fallback={<div className="container mx-auto px-4 py-28 text-center text-xs text-text-muted">A carregar stock de viaturas...</div>}>
      <StockContent />
    </Suspense>
  );
}
