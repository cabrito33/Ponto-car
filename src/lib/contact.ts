import { siteConfig } from '../config/site-config';

export function whatsappMessageUrl(message: string): string {
  return `${siteConfig.whatsapp.url}?text=${encodeURIComponent(message)}`;
}

/** Validate whitespace-only fields as well as native email/number constraints. */
export function validateContactForm(form: HTMLFormElement): boolean {
  for (const field of Array.from(form.elements)) {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) continue;
    field.setCustomValidity('');
    if (field.required && !field.value.trim()) {
      field.setCustomValidity('Preencha este campo.');
    } else if (field.type === 'tel' && field.value) {
      const digits = field.value.replace(/[\s()+.-]/g, '');
      if (!/^\d{9,15}$/.test(digits)) field.setCustomValidity('Indique um telefone com 9 a 15 algarismos.');
    }
  }
  return form.reportValidity();
}
