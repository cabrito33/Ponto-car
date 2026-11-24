import Link from 'next/link';
import Image from 'next/image';
import { Phone, MessageCircle, MapPin } from 'lucide-react';
import { siteConfig } from '@/config/site-config';

export const Footer = () => {
  return (
    <footer className="bg-bg-0 text-text-muted pt-16 pb-12 relative overflow-hidden">
      {/* Linha superior em gradiente vermelho (a assinatura) */}
      <div className="absolute top-0 inset-x-0 red-divider"></div>

      {/* Brilho vermelho subtil de canto */}
      <div className="absolute -bottom-36 -left-36 w-88 h-88 bg-brand-glow/30 rounded-full blur-3xl pointer-events-none"></div>

      <div className="container mx-auto px-6 sm:px-8 max-w-[1320px] relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-14">
          {/* Logo & Stand Identity */}
          <div>
            <Link href="/" className="inline-block mb-4">
              <div className="relative h-11 w-52">
                <Image
                  src="/logo-dark.svg"
                  alt="Ponto Car - Comércio Automóvel"
                  fill
                  className="object-contain object-left"
                />
              </div>
            </Link>
            <p className="text-xs text-text-muted leading-relaxed mb-4">
              Stand automóvel em Amadora especializado no comércio de viaturas selecionadas com garantia até 36 meses e financiamento flexível.
            </p>
            <div className="space-y-1 text-xs text-text-muted/80">
              <p><strong className="text-text">Empresa:</strong> {siteConfig.company.legalName}</p>
              <p><strong className="text-text">NIF:</strong> {siteConfig.company.nif}</p>
              <p><strong className="text-text">Localização:</strong> Amadora, Portugal</p>
            </div>
          </div>

          {/* Navegação */}
          <div>
            <h3 className="font-display font-bold text-text text-xs uppercase tracking-wider mb-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              Navegação
            </h3>
            <ul className="space-y-2.5 text-xs text-text-muted font-medium">
              <li>
                <Link href="/" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Início</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
              <li>
                <Link href="/stock" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Stock de Viaturas</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
              <li>
                <Link href="/servicos" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Todos os Serviços</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
              <li>
                <Link href="/sobre-nos" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Sobre Nós</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
              <li>
                <Link href="/contactos" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Contactos</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Serviços */}
          <div>
            <h3 className="font-display font-bold text-text text-xs uppercase tracking-wider mb-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              Serviços
            </h3>
            <ul className="space-y-2.5 text-xs text-text-muted font-medium">
              <li>
                <Link href="/servicos/financiamento" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Financiamento Automóvel</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
              <li>
                <Link href="/servicos/viatura-sob-encomenda" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Viatura sob Encomenda</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
              <li>
                <Link href="/servicos/compramos-o-seu-carro" className="hover:text-white transition-colors relative inline-block py-0.5 group">
                  <span>Compramos o Seu Carro (Retoma)</span>
                  <span className="absolute bottom-0 left-0 w-0 h-[1px] bg-brand group-hover:w-full transition-all duration-300"></span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Contacto & Atendimento */}
          <div>
            <h3 className="font-display font-bold text-text text-xs uppercase tracking-wider mb-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              Atendimento
            </h3>
            <div className="space-y-3.5 text-xs text-text-muted">
              <div>
                <span className="text-text-muted/70 block text-[11px] mb-0.5">Telefone Direto:</span>
                <a
                  href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                  className="font-bold text-text hover:text-brand-hot transition-colors text-sm flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-brand" />
                  <span>{siteConfig.contact.phone}</span>
                </a>
              </div>

              <div>
                <span className="text-text-muted/70 block text-[11px] mb-0.5">Canal WhatsApp:</span>
                <a
                  href={siteConfig.whatsapp.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-text hover:text-whatsapp font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-whatsapp fill-whatsapp" />
                  <span>Mensagem Imediata</span>
                </a>
              </div>

              <div><a className="underline break-all" href={`mailto:${siteConfig.contact.email}`}>{siteConfig.contact.email}</a></div>
              <div>
                <span className="text-text-muted/70 block text-[11px] mb-0.5">Localização:</span>
                <p className="text-text flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-brand" />
                  <span>Amadora, Portugal</span>
                </p>
                <span className="text-[10px] text-text-muted/60 italic block mt-0.5">
                  {siteConfig.location.address}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Separador e Legal */}
        <div className="border-t border-line pt-8 flex flex-col md:flex-row items-center justify-between text-xs text-text-muted/80 gap-4">
          <p>
            © {new Date().getFullYear()} {siteConfig.name} · {siteConfig.company.legalName}. Todos os direitos reservados.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            <Link href="/termos-de-uso" className="hover:text-white transition-colors">
              Termos de Uso
            </Link>
            <Link href="/politica-de-privacidade" className="hover:text-white transition-colors">
              Política de Privacidade
            </Link>
            <Link href="/politica-de-cookies" className="hover:text-white transition-colors">
              Política de Cookies
            </Link>
            <a
              href="https://www.livroreclamacoes.pt"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Livro de Reclamações
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
