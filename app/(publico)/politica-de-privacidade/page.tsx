import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Política de Privacidade', '/politica-de-privacidade', 'Informação sobre as tecnologias e tratamentos do protótipo Ponto Car, sujeita a validação.');

export default function PolicyPage() {
  return <div className="min-h-screen bg-bg-0 text-text flex flex-col">
    <PageHeader title="Política de Privacidade" breadcrumbs={[{ label: 'Política de Privacidade' }]} subtitle="Informação sobre o protótipo — validação do proprietário e revisão jurídica pendentes." />
    <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
      <div className="bg-bg-2 rounded-3xl shadow-card border border-line p-8 sm:p-10 space-y-6 text-text-muted text-sm leading-relaxed">
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">Estado deste documento</h2>
            <p>Quando o acesso administrativo está ativo, o Supabase trata o email de acesso e a sessão. O perfil interno associa um nome, uma função e o estado de autorização ao identificador do funcionário. Os prazos de conservação e as condições do alojamento exigem validação do proprietário. Informação sobre o protótipo, atualizada em 24 de novembro de 2026. Requer confirmação do proprietário e revisão jurídica antes da publicação comercial; não constitui declaração de conformidade.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">1. Identificação e contacto</h2>
            <p>A fonte oficial identifica {siteConfig.company.legalName}, NIF {siteConfig.company.nif}, com a marca {siteConfig.name}. A morada de contacto publicada é {siteConfig.location.address}; não foi validada como sede. Para questões sobre dados pessoais: <a className="underline" href={`mailto:${siteConfig.contact.email}`}>{siteConfig.contact.email}</a>. A identidade do responsável e o procedimento de resposta a pedidos devem ser confirmados pelo proprietário.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">2. Formulários comerciais e WhatsApp</h2>
            <p>Os formulários recolhem apenas nome, email e/ou telefone e a informação comercial necessária ao pedido (mensagem, dados da viatura de retoma ou preferência de horário de test-drive). Os valores permanecem na memória da página enquanto a preenche e não são guardados em armazenamento persistente do navegador. Quando a receção online está ativa, os pedidos são enviados ao servidor para registo na fila de triagem do stand; os prazos de conservação e fundamentos aplicáveis dependem da política aprovada pelo responsável do tratamento. Em modo de demonstração ou quando a receção online está desativada, os formulários preparam uma mensagem manual para o WhatsApp ou remetem para os canais oficiais de contacto. Não recolhemos documentos, dados financeiros, anexos nem consentimentos de marketing.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">3. Simulador e seleção de viaturas</h2>
            <p>O simulador calcula valores no navegador. Apenas o clique no link de WhatsApp transmite os parâmetros no URL para esse serviço. Favoritos e comparação são temporários, em memória; são apagados ao recarregar ou fechar a página. Não são enviados ao stand. Os filtros do catálogo constam do URL e podem constar do histórico e dos registos de acesso do alojamento.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">4. Serviços externos e alojamento</h2>
            <p>Links para WhatsApp, Google Maps, redes sociais e outros sites levam a serviços com políticas próprias. O Google Maps não é incorporado nem carregado automaticamente. As fontes são servidas pelo Next.js a partir dos ficheiros preparados na compilação. Não existem no código analytics, publicidade, autenticação, pagamentos ou reCAPTCHA. O alojamento recebe os dados técnicos necessários às ligações, incluindo endereço IP e pedidos HTTP; o fornecedor, os registos efetivos, destinatários, transferências e prazos de conservação exigem confirmação.</p>
          </section>
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-text">5. Direitos e validação pendente</h2>
            <p>Pode contactar o endereço acima sobre acesso, retificação, apagamento, limitação, oposição e portabilidade, quando aplicáveis, ou apresentar reclamação à <a href="https://www.cnpd.pt" className="underline" target="_blank" rel="noopener noreferrer">CNPD</a>. O proprietário deve validar os fundamentos de licitude, finalidades e conservação das conversas efetivamente recebidas no WhatsApp, destinatários, transferências internacionais e procedimento de exercício de direitos. Esses elementos não são presumidos por este protótipo.</p>
          </section>
      </div>
    </div>
  </div>;
}
