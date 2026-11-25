import { PageHeader } from '@/components/layout/PageHeader';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Política de Cookies', '/politica-de-cookies', 'Informação sobre as tecnologias e tratamentos do protótipo Ponto Car, sujeita a validação.');

export default function PolicyPage() {
  return <div className="min-h-screen bg-bg-0 text-text flex flex-col">
    <PageHeader title="Política de Cookies" breadcrumbs={[{ label: 'Política de Cookies' }]} subtitle="Informação sobre o protótipo — validação do proprietário e revisão jurídica pendentes." />
    <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
      <div className="bg-bg-2 rounded-3xl shadow-card border border-line p-8 sm:p-10 space-y-6 text-text-muted text-sm leading-relaxed">
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">Estado deste documento</h2>
            <p>Descrição técnica do protótipo em 24 de novembro de 2026, sujeita a confirmação do proprietário e revisão jurídica. A configuração efetiva do alojamento deve ser inspecionada antes da publicação comercial.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">1. Tecnologias utilizadas</h2>
            <p>A consulta pública do catálogo dispensa cookies de sessão. Quando o acesso administrativo está ativo, o Supabase Auth utiliza cookies necessários para manter e renovar a sessão do funcionário. Não integra analytics, publicidade ou rastreadores. Os filtros de pesquisa são parâmetros do URL. Favoritos e comparação existem apenas na memória da página e desaparecem quando a recarrega ou fecha.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">2. Serviços externos</h2>
            <p>O mapa foi substituído por um link que só abre o Google Maps após um clique. Ao abrir WhatsApp, redes sociais ou outros links externos, esses serviços podem utilizar tecnologias descritas nas suas próprias políticas. Este site não controla esses serviços.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">3. Configuração e validação</h2>
            <p>Pode gerir cookies e dados de sites nas definições do navegador. É necessário confirmar se a plataforma de alojamento introduz cookies ou outras tecnologias na versão publicada. Antes de adicionar analytics, mapas incorporados ou tecnologias não essenciais, reveja esta política e os requisitos de consentimento aplicáveis. Não é apresentado um consentimento fictício para tecnologias que o código não utiliza.</p>
          </section>
      </div>
    </div>
  </div>;
}
