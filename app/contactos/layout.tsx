import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Contactos', '/contactos', 'Telefone, email e morada publicados pelo Ponto Car. Prepare a sua mensagem para envio manual no WhatsApp.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
