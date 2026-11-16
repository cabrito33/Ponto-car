'use client';

import { useState } from 'react';
import { MessageCircle, Phone, Check } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { PageCover } from '@/components/layout/PageCover';

export default function CompramosOSeuCarroPage() {
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [ano, setAno] = useState('');
  const [km, setKm] = useState('');
  const [combustivel, setCombustivel] = useState('Gasolina');
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');

  const handleWhatsAppSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = `Olá Ponto Car! Gostaria de pedir uma avaliação para o meu carro:
- Marca/Modelo: ${marca} ${modelo}
- Ano: ${ano}
- Km: ${km} km
- Combustível: ${combustivel}
- Meu Nome: ${nome}
- Telefone: ${telefone}`;

    window.open(`https://wa.me/351912339030?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Cover Compacto em --bg-0 */}
      <PageCover
        variant="compact"
        image="/covers/servicos.webp"
        eyebrow="RETOMA & VENDA"
        title="Compramos o Seu Carro"
        breadcrumbs={[
          { label: 'Serviços', href: '/servicos' },
          { label: 'Compramos o Seu Carro' },
        ]}
        subtitle="Quer vender ou dar o seu carro como retoma para uma viatura do nosso stand? Avaliamos de forma honesta, rápida e transparente."
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="grid md:grid-cols-2 gap-8 items-start mb-16">
          {/* Formulário em Cartão --bg-2 */}
          <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
            <h2 className="font-display font-bold text-lg text-text mb-6 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              Pedir Avaliação Gratuita
            </h2>
            <form onSubmit={handleWhatsAppSubmit} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Marca da Viatura *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Opel, Volkswagen, BMW"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Modelo & Versão *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Astra 1.6 CDTI, Golf VII"
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Ano *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="Ex: 2017"
                    value={ano}
                    onChange={(e) => setAno(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Quilómetros *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="Ex: 140000"
                    value={km}
                    onChange={(e) => setKm(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Combustível
                </label>
                <select
                  value={combustivel}
                  onChange={(e) => setCombustivel(e.target.value)}
                  className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors"
                >
                  <option value="Diesel">Diesel</option>
                  <option value="Gasolina">Gasolina</option>
                  <option value="Híbrido">Híbrido</option>
                  <option value="Elétrico">Elétrico</option>
                  <option value="GPL">GPL</option>
                </select>
              </div>

              <div className="pt-2 border-t border-line">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                      O seu Nome *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Nome completo"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 transition-colors placeholder:text-text-muted/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                      Telefone *
                    </label>
                    <input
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

              <button
                type="submit"
                className="w-full py-4 bg-whatsapp hover:brightness-105 text-white font-bold rounded-2xl transition-all shadow-sm text-xs uppercase tracking-wider mt-4 flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 fill-white" />
                <span>Enviar Dados no WhatsApp</span>
              </button>
            </form>
          </div>

          {/* Vantagens em Cartão --bg-2 */}
          <div className="space-y-6">
            <div className="bg-bg-2 text-text rounded-3xl p-6 sm:p-8 shadow-card border border-line">
              <h3 className="font-display font-black text-xl mb-4 text-text">
                Porquê Vender ao Ponto Car?<span className="text-brand inline-block ml-1">●</span>
              </h3>
              <ul className="space-y-4 text-xs text-text-muted">
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center flex-shrink-0 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <strong className="text-text block font-bold">Avaliação transparente na hora</strong>
                    Proposta justa de mercado sem esperas desnecessárias nem custos escondidos.
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center flex-shrink-0 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <strong className="text-text block font-bold">Pagamento Ágil</strong>
                    Transferência bancária segura com total transparência. [A confirmar]
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center flex-shrink-0 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <strong className="text-text block font-bold">Documentação Tratada</strong>
                    Apoiamos em todo o processo de transferência de propriedade.
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center flex-shrink-0 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <strong className="text-text block font-bold">Retoma Facilitada</strong>
                    Use o valor do seu carro atual como entrada direta para qualquer viatura em stock.
                  </div>
                </li>
              </ul>
            </div>

            <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line text-center">
              <h4 className="font-display font-bold text-text mb-2">Prefere trazer o carro ao stand?</h4>
              <p className="text-xs text-text-muted mb-4">
                Visite-nos em Amadora e fazemos a inspeção presencial da viatura na hora.
              </p>
              <a
                href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-brand text-brand hover:bg-brand hover:text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-colors shadow-sm"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Ligar {siteConfig.contact.phone}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
