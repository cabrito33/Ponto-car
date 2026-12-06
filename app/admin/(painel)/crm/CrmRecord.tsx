import type { ReactNode } from 'react';
import { CrmNav } from './CrmNav';
import { CrmPrivacy } from './CrmOperation';

export function CrmRecord({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="crm-page">
      <div className="crm-header"><h1 className="font-display text-3xl font-bold">{title}</h1></div>
      <CrmNav />
      <CrmPrivacy>{children}</CrmPrivacy>
    </section>
  );
}

export function CrmReadError() {
  return <section className="admin-card crm-section"><p role="alert">Não foi possível carregar a ficha. Atualize a página para tentar novamente.</p></section>;
}
