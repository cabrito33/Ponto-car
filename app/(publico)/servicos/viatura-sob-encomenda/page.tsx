'use client';

import { useState } from 'react';
import { whatsappMessageUrl, validateContactForm } from '@/lib/contact';
import { WhatsAppFormNotice } from '@/components/common/WhatsAppFormNotice';
import { MessageCircle } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { PageCover } from '@/components/layout/PageCover';

export default function ViaturaSobEncomendaPage() {
  const [preparedUrl, setPreparedUrl] = useState('');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [anoMin, setAnoMin] = useState('2018');
  const [combustivel, setCombustivel] = useState('Qualquer');
  const [orcamento, setOrcamento] = useState('20000');
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validateContactForm(e.currentTarget)) return;
    const msg = `Olá Ponto Car! Gostaria de encomendar uma viatura:
- Viatura pretendida: ${marca} ${modelo}
- A partir do ano: ${anoMin}
- Combustível: ${combustivel}
- Orçamento pretendido: ${orcamento} €
- Observações: ${observacoes || 'N/A'}
- Nome: ${nome}
- Telefone: ${telefone}`;

    const url = whatsappMessageUrl(msg);
    setPreparedUrl(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Cover Compacto em --bg-0 */}
      <PageCover
        variant="compact"
        image="/covers/servicos.webp"
        eyebrow="SOB ENCOMENDA"
        title="Viatura sob Encomenda"
        breadcrumbs={[
          { label: 'Serviços', href: '/servicos' },
          { label: 'Viatura sob Encomenda' },
        ]}
        subtitle={`Não encontrou a viatura pretendida no nosso stock? Procuramos, inspecionamos e entregamos o carro exatamente como deseja com ${siteConfig.warranty}.`}
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="grid md:grid-cols-2 gap-8 items-start mb-16">
          {/* Formulário em Cartão --bg-2 */}
          <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
            <h2 className="font-display font-bold text-lg text-text mb-6 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              Que Carro Procura?
            </h2>
            <form aria-describedby="whatsapp-form-notice" onInput={(e) => { const field = e.target; if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.setCustomValidity(''); setPreparedUrl(''); }} onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="marca" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Marca *
                  </label>
                  <input id="marca" name="marca" maxLength={120}
                    type="text"
                    required
                    placeholder="Ex: Mercedes, Audi"
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>
                <div>
                  <label htmlFor="modelo" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Modelo *
                  </label>
                  <input id="modelo" name="modelo" maxLength={120}
                    type="text"
                    required
                    placeholder="Ex: Classe A, A4"
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="anoMin" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Ano Mínimo
                  </label>
                  <input id="anoMin" name="anoMin" step="1" min="1886" max={new Date().getFullYear() + 1}
                    type="number"
                    placeholder="Ex: 2018"
                    value={anoMin}
                    onChange={(e) => setAnoMin(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>
                <div>
                  <label htmlFor="orcamento" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Orçamento Máx (€)
                  </label>
                  <input id="orcamento" name="orcamento" step="1" min="1" max="10000000"
                    type="number"
                    placeholder="Ex: 25000"
                    value={orcamento}
                    onChange={(e) => setOrcamento(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="combustivel" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Combustível
                </label>
                <select id="combustivel" name="combustivel"
                  value={combustivel}
                  onChange={(e) => setCombustivel(e.target.value)}
                  className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors"
                >
                  <option value="Qualquer">Qualquer</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Gasolina">Gasolina</option>
                  <option value="Híbrido">Híbrido</option>
                  <option value="Elétrico">Elétrico</option>
                </select>
              </div>

              <div>
                <label htmlFor="observacoes" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Opcionais ou Detalhes
                </label>
                <textarea id="observacoes" name="observacoes" maxLength={2000}
                  rows={2}
                  placeholder="Ex: Caixa automática, GPS, teto panorâmico..."
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                />
              </div>

              <div className="pt-2 border-t border-line">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="nome" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                      O seu Nome *
                    </label>
                    <input id="nome" name="nome" autoComplete="name" maxLength={120}
                      type="text"
                      required
                      placeholder="Nome completo"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                    />
                  </div>
                  <div>
                    <label htmlFor="telefone" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                      Telefone *
                    </label>
                    <input id="telefone" name="telefone" autoComplete="tel" maxLength={24}
                      type="tel"
                      required
                      placeholder="912 345 678"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                    />
                  </div>
                </div>
              </div>

              <WhatsAppFormNotice url={preparedUrl} />
              <button
                type="submit"
                className="w-full py-4 bg-whatsapp hover:brightness-105 text-white font-bold rounded-2xl transition-all shadow-sm text-xs uppercase tracking-wider mt-4 flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 fill-white" />
                <span>Continuar no WhatsApp</span>
              </button>
            </form>
          </div>

          {/* Process Steps em Cartão --bg-2 */}
          <div className="space-y-6">
            <div className="bg-bg-2 text-text rounded-3xl p-6 sm:p-8 shadow-card border border-line">
              <h3 className="font-display font-black text-xl mb-6 text-text">
                Como Funciona a Encomenda<span className="text-brand inline-block ml-1">●</span>
              </h3>
              <div className="space-y-6 text-xs text-text-muted">
                <div className="flex gap-4">
                  <div className="w-9 h-9 rounded-xl bg-brand text-white font-display font-black flex items-center justify-center flex-shrink-0 shadow-brand-sm">
                    1
                  </div>
                  <div>
                    <strong className="text-text block font-bold mb-0.5">Definição do Perfil</strong>
                    Reunimos os requisitos exatos da viatura desejada e o teto orçamental.
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="w-9 h-9 rounded-xl bg-brand text-white font-display font-black flex items-center justify-center flex-shrink-0 shadow-brand-sm">
                    2
                  </div>
                  <div>
                    <strong className="text-text block font-bold mb-0.5">Seleção & Vistoria</strong>
                    Inspecionamos o histórico mecânico, quilometragem e integridade da viatura.
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="w-9 h-9 rounded-xl bg-brand text-white font-display font-black flex items-center justify-center flex-shrink-0 shadow-brand-sm">
                    3
                  </div>
                  <div>
                    <strong className="text-text block font-bold mb-0.5">Preparação e Revisão</strong>
                    A viatura é integralmente revista e preparada para entrega em excelentes condições.
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="w-9 h-9 rounded-xl bg-brand text-white font-display font-black flex items-center justify-center flex-shrink-0 shadow-brand-sm">
                    4
                  </div>
                  <div>
                    <strong className="text-text block font-bold mb-0.5">Entrega Chave-na-Mão</strong>
                    Recebe o carro legalizado, com garantia até 36 meses e financiamento ajustado.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
