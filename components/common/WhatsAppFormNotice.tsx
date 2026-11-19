import Link from 'next/link';

export function WhatsAppFormNotice({ url }: { url: string }) {
  return (
    <div className="space-y-3 text-sm text-text-muted" id="whatsapp-form-notice">
      <p>Ao continuar, abre o WhatsApp com uma mensagem preparada. Terá de a rever e enviar manualmente. Este site não envia nem guarda o pedido.</p>
      <p>Os dados preenchidos serão incluídos no link enviado ao WhatsApp. <Link href="/politica-de-privacidade" className="underline">Privacidade</Link>.</p>
      <div role="status" aria-live="polite">
        {url && <p>Conclua o envio no WhatsApp. Não podemos confirmar se a mensagem foi enviada ou recebida. Se a janela não abriu, <a href={url} target="_blank" rel="noopener noreferrer" className="underline text-text">abrir a mensagem preparada</a>.</p>}
      </div>
    </div>
  );
}
