'use client';

import { useState, useMemo } from 'react';
import { Zap, CreditCard, Calendar, ShieldCheck, MessageCircle } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { calculateMonthlyPayment, formatPrice } from '@/lib/data';
import { PageCover } from '@/components/layout/PageCover';

export default function FinanciamentoPage() {
  const [carValue, setCarValue] = useState(15000);
  const [downPayment, setDownPayment] = useState(1500);
  const [term, setTerm] = useState(84);
  const [rate, setRate] = useState(8.5);

  const simulation = useMemo(() => {
    return calculateMonthlyPayment(carValue, downPayment, term, rate);
  }, [carValue, downPayment, term, rate]);

  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Cover Compacto em --bg-0 */}
      <PageCover
        variant="compact"
        image="/covers/servicos.webp"
        eyebrow="FINANCIAMENTO"
        title="Simulador de Financiamento"
        breadcrumbs={[
          { label: 'Serviços', href: '/servicos' },
          { label: 'Financiamento' },
        ]}
        subtitle="Explore um cálculo matemático indicativo. Os valores e a taxa são hipóteses editáveis, não condições aprovadas por uma entidade financeira."
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        {/* Simulator Grid */}
        <div className="grid md:grid-cols-2 gap-8 mb-16 items-start">
          {/* Controls Card em --bg-2 */}
          <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
            <h2 className="font-display font-bold text-lg text-text mb-6 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              Parâmetros da Simulação
            </h2>

            <div className="space-y-6">
              <div>
                <div className="flex justify-between text-xs mb-2 font-bold">
                  <span className="text-text-muted uppercase tracking-wider">Valor da Viatura</span>
                  <span className="text-text font-black text-base tabular-nums">{formatPrice(carValue)}</span>
                </div>
                <input
                  type="range"
                  min="3000"
                  max="60000"
                  step="500"
                  aria-label="Valor da viatura" value={carValue}
                  onChange={(e) => { const value = Number(e.target.value); setCarValue(value); setDownPayment(current => Math.min(current, value)); }}
                  className="w-full h-2 bg-bg-1 rounded-lg appearance-none cursor-pointer accent-brand border border-line"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-2 font-bold">
                  <span className="text-text-muted uppercase tracking-wider">Entrada Inicial</span>
                  <span className="text-text font-black text-base tabular-nums">{formatPrice(downPayment)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={Math.min(carValue, 25000)}
                  step="250"
                  aria-label="Entrada inicial" value={downPayment}
                  onChange={(e) => setDownPayment(Number(e.target.value))}
                  className="w-full h-2 bg-bg-1 rounded-lg appearance-none cursor-pointer accent-brand border border-line"
                />
              </div>

              <div>
                <p id="term-label" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-2">
                  Prazo de Pagamento (Meses)
                </p>
                <div role="group" aria-labelledby="term-label" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[24, 48, 84, 120].map((m) => (
                    <button
                      key={m}
                      aria-pressed={term === m}
                      type="button"
                      onClick={() => setTerm(m)}
                      className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                        term === m
                          ? 'bg-brand text-white border-brand shadow-brand-sm'
                          : 'bg-bg-3 text-text border-line hover:border-brand/40'
                      }`}
                    >
                      {m} meses
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-2 font-bold">
                  <span className="text-text-muted uppercase tracking-wider">Taxa anual hipotética</span>
                  <span className="text-text font-black text-base tabular-nums">{rate}%</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="15"
                  step="0.5"
                  aria-label="Taxa anual hipotética" value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                  className="w-full h-2 bg-bg-1 rounded-lg appearance-none cursor-pointer accent-brand border border-line"
                />
              </div>
            </div>
          </div>

          {/* Results Card em --bg-2 */}
          <div className="bg-bg-2 text-text rounded-3xl p-6 sm:p-8 shadow-card border border-line flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-brand"></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                  Estimativa de Prestação
                </span>
              </div>
              <h3 className="font-display font-black text-xl text-text mb-6">
                Resultado matemático indicativo
              </h3>

              <div className="bg-bg-3 p-6 rounded-2xl border border-line mb-6 text-center shadow-inner">
                <span className="text-xs text-text-muted block mb-1">Prestação indicativa (capital + juros)</span>
                <span className="font-display font-black text-4xl sm:text-5xl text-text tabular-nums">
                  {formatPrice(simulation.monthlyPayment)}
                </span>
                <span className="text-xs text-text-muted block mt-2">/ mês durante {term} meses</span>
              </div>

              <div className="space-y-3 text-xs border-t border-line pt-6">
                <div className="flex justify-between text-text-muted">
                  <span>Valor a financiar:</span>
                  <strong className="text-text font-bold tabular-nums">{formatPrice(carValue - downPayment)}</strong>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Total de juros estimados:</span>
                  <strong className="text-text font-bold tabular-nums">{formatPrice(simulation.totalInterest)}</strong>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Capital + juros (sem encargos):</span>
                  <strong className="text-text font-bold tabular-nums">{formatPrice(simulation.totalPayment)}</strong>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-line">
              <a
                href={`${siteConfig.whatsapp.url}?text=${encodeURIComponent(
                  `Olá Ponto Car! Fiz uma simulação de financiamento no site:
- Valor da viatura: ${formatPrice(carValue)}
- Entrada: ${formatPrice(downPayment)}
- Prazo: ${term} meses
- Prestação estimada: ${formatPrice(simulation.monthlyPayment)}/mês
- Taxa anual hipotética: ${rate}%
Cálculo apenas de capital e juros, sem encargos, TAEG ou MTIC. Gostaria de esclarecer as condições disponíveis.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-4 text-center bg-whatsapp hover:brightness-105 text-white font-bold rounded-2xl transition-all shadow-sm text-xs uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 fill-white" />
                <span>Esclarecer no WhatsApp</span>
              </a>
              <p className="text-sm text-text-muted text-center mt-3 leading-relaxed">
                Este cálculo exclui comissões, impostos, seguros e outros encargos. O total não é o MTIC e não é calculada a TAEG. A taxa e os prazos são hipóteses de cálculo, não ofertas de crédito. Confirme as condições aplicáveis com o stand e a entidade financeira.
              </p>
            </div>
          </div>
        </div>

        {/* 4 Pilares de Apoio */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-bg-2 p-6 rounded-3xl shadow-card border border-line">
            <div className="w-10 h-10 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line mb-3">
              <Zap className="w-5 h-5 text-brand" />
            </div>
            <h3 className="font-display font-bold text-text text-sm mb-1">Cálculo Indicativo</h3>
            <p className="text-xs text-text-muted">O resultado não constitui aprovação nem proposta de crédito.</p>
          </div>

          <div className="bg-bg-2 p-6 rounded-3xl shadow-card border border-line">
            <div className="w-10 h-10 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line mb-3">
              <CreditCard className="w-5 h-5 text-brand" />
            </div>
            <h3 className="font-display font-bold text-text text-sm mb-1">Entrada Ajustável</h3>
            <p className="text-xs text-text-muted">Varie a entrada para explorar o cálculo, sem garantia de financiamento.</p>
          </div>

          <div className="bg-bg-2 p-6 rounded-3xl shadow-card border border-line">
            <div className="w-10 h-10 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line mb-3">
              <Calendar className="w-5 h-5 text-brand" />
            </div>
            <h3 className="font-display font-bold text-text text-sm mb-1">Prazo Hipotético</h3>
            <p className="text-xs text-text-muted">Os prazos do simulador são exemplos, sujeitos a confirmação numa eventual proposta.</p>
          </div>

          <div className="bg-bg-2 p-6 rounded-3xl shadow-card border border-line">
            <div className="w-10 h-10 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line mb-3">
              <ShieldCheck className="w-5 h-5 text-brand" />
            </div>
            <h3 className="font-display font-bold text-text text-sm mb-1">Condições a Confirmar</h3>
            <p className="text-xs text-text-muted">Peça informação validada sobre encargos, seguros e condições aplicáveis.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
