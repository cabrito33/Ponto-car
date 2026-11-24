'use client';

import type { Car as Vehicle } from '@/lib/types';
type Props = { cars: Vehicle[]; demo: boolean };

import { useState, useMemo, Suspense } from 'react';
import { useSearchParams, usePathname } from 'next/navigation';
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
import { matchesModel } from '@/lib/data';
import { CarCard } from '@/components/cars/CarCard';
import { PageCover } from '@/components/layout/PageCover';

function StockContent({ cars, demo }: Props) {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const readNumber = (key: string): number | '' => {
    const raw = searchParams.get(key);
    const value = Number(raw);
    return raw && Number.isFinite(value) && value >= 0 ? value : '';
  };

  const setParam = (key: string, value: string | number | boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (key !== 'pagina') params.delete('pagina');
    if (value === '' || value === false) params.delete(key);
    else params.set(key, String(value));
    const query = params.toString();
    window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
  };
  const marca = searchParams.get('marca') || '';
  const setMarca = (value: string) => setParam('marca', value);
  const modelo = searchParams.get('modelo') || '';
  const setModelo = (value: string) => setParam('modelo', value);
  const combustivel = searchParams.get('combustivel') || '';
  const setCombustivel = (value: string) => setParam('combustivel', value);
  const caixa = searchParams.get('caixa') || '';
  const setCaixa = (value: string) => setParam('caixa', value);
  const segmento = searchParams.get('segmento') || '';
  const setSegmento = (value: string) => setParam('segmento', value);
  const precoMax = readNumber('precoMax');
  const setPrecoMax = (value: number | '') => setParam('precoMax', value);
  const anoMin = readNumber('anoMin');
  const setAnoMin = (value: number | '') => setParam('anoMin', value);
  const anoMax = readNumber('anoMax');
  const setAnoMax = (value: number | '') => setParam('anoMax', value);
  const kmMax = readNumber('kmMax');
  const setKmMax = (value: number | '') => setParam('kmMax', value);
  const ivaDedutivelOnly = searchParams.get('iva') === 'true';
  const setIvaDedutivelOnly = (value: boolean) => setParam('iva', value);
  const [orderBy, setOrderBy] = useState('recentes');
  const [detailedOpen, setDetailedOpen] = useState(false);

  // Dynamic filter options based on stock
  const marcas = useMemo(() => Array.from(new Set(cars.map((c) => c.marca))).sort(), [cars]);
  const segmentos = useMemo(() => Array.from(new Set(cars.map((c) => c.segmento))).sort(), [cars]);
  const combustiveis = ['Diesel', 'Gasolina', 'Híbrido', 'Elétrico', 'GPL'];

  // Filtered & Sorted Cars
  const filteredCars = useMemo(() => {
    return cars.filter((car) => {
      if (marca && car.marca.toLowerCase() !== marca.toLowerCase()) return false;
      if (modelo && !matchesModel(car, modelo)) return false;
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
  }, [cars, marca, modelo, combustivel, caixa, segmento, precoMax, anoMin, anoMax, kmMax, ivaDedutivelOnly, orderBy]);

  const pages = Math.max(1, Math.ceil(filteredCars.length / 12));
  const page = Math.min(pages, Math.max(1, Math.floor(readNumber('pagina') || 1)));

  // Reset all filters
  const clearFilters = () => {
    window.history.replaceState(null, '', pathname);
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
        subtitle={demo ? `${cars.length} exemplos com estado disponível. Catálogo de demonstração, sem stock real.` : `${cars.length} viaturas disponíveis.`}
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
              <label htmlFor="filter-1" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Marca
              </label>
              <select id="filter-1"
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
              <label htmlFor="filter-2" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Modelo
              </label>
              <div className="relative">
                <input id="filter-2"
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
              <label htmlFor="filter-3" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Preço Máximo
              </label>
              <select id="filter-3"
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
              <label htmlFor="filter-4" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                Combustível
              </label>
              <select id="filter-4"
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
                <span>Ver {filteredCars.length} {filteredCars.length === 1 ? 'resultado' : 'resultados'}</span>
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
                aria-expanded={detailedOpen}
                aria-controls="detailed-filters"
                onClick={() => setDetailedOpen(!detailedOpen)}
                className="text-xs font-bold text-text hover:text-brand-text flex items-center gap-1.5 transition-colors focus:outline-none"
              >
                <span>Pesquisa detalhada</span>
                {detailedOpen ? <ChevronUp className="w-4 h-4 text-brand" /> : <ChevronDown className="w-4 h-4 text-brand" />}
              </button>
            </div>
          </div>

          {/* Secção Expandida: Pesquisa Detalhada */}
          <div id="detailed-filters" hidden={!detailedOpen}>
            <div className="mt-4 pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs animate-in fade-in duration-200">
              {/* Caixa de Velocidades */}
              <div>
                <label htmlFor="filter-5" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Caixa de Velocidades
                </label>
                <select id="filter-5"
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
                <label htmlFor="filter-6" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Segmento
                </label>
                <select id="filter-6"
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
                <label htmlFor="filter-7" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Ano Mínimo
                </label>
                <input id="filter-7"
                  type="number"
                  placeholder="Ex: 2014"
                  value={anoMin}
                  onChange={(e) => setAnoMin(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3.5 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                />
              </div>

              {/* Quilómetros Máximos */}
              <div>
                <label htmlFor="filter-8" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                  Quilómetros Máx.
                </label>
                <input id="filter-8"
                  type="number"
                  placeholder="Ex: 150000"
                  value={kmMax}
                  onChange={(e) => setKmMax(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3.5 py-2.5 border border-line rounded-xl font-semibold text-text bg-bg-3 focus:border-brand outline-none transition-colors"
                />
              </div>
            </div>
          </div>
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
                  <label htmlFor="filter-9" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Marca
                  </label>
                  <select id="filter-9"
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
                  <label htmlFor="filter-10" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Combustível
                  </label>
                  <select id="filter-10"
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
                  <label htmlFor="filter-11" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Caixa
                  </label>
                  <select id="filter-11"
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
                  <label htmlFor="filter-12" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Preço Máximo (€)
                  </label>
                  <input id="filter-12"
                    type="number"
                    placeholder="Ex: 20000"
                    value={precoMax}
                    onChange={(e) => setPrecoMax(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>

                {/* Ano Mínimo */}
                <div>
                  <label htmlFor="filter-13" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                    Ano Mínimo
                  </label>
                  <input id="filter-13"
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
          <section aria-label="Resultados da pesquisa" className="flex-1 min-w-0">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 bg-bg-2 p-4 rounded-2xl border border-line shadow-card">
              <span role="status" className="text-xs font-semibold text-text-muted">
                A mostrar <strong className="text-text font-bold tabular-nums">{filteredCars.length}</strong> {filteredCars.length === 1 ? 'viatura' : 'viaturas'}
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <label htmlFor="filter-14" className="text-xs text-text-muted whitespace-nowrap">Ordenar por:</label>
                <select id="filter-14"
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
                {filteredCars.slice((page - 1) * 12, page * 12).map((car) => (
                  <CarCard demo={demo} key={car.id} car={car} />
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
                <div className="flex flex-wrap justify-center gap-3">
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
            {pages > 1 && <nav aria-label="Páginas de resultados" className="flex items-center justify-center gap-4 mt-6">
              <button disabled={page <= 1} onClick={() => setParam('pagina', page - 1)}>Anterior</button>
              <span aria-live="polite">{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setParam('pagina', page + 1)}>Seguinte</button>
            </nav>}
          </section>
        </div>
      </div>
    </div>
  );
}

export default function StockView(props: Props) {
  return (
    <Suspense fallback={<div className="container mx-auto px-4 py-28 text-center text-xs text-text-muted">A carregar stock de viaturas...</div>}>
      <StockContent {...props} />
    </Suspense>
  );
}
