'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/admin/crm', label: 'Visão geral' },
  { href: '/admin/crm/pedidos', label: 'Pedidos' },
  { href: '/admin/crm/contactos', label: 'Contactos' },
  { href: '/admin/crm/oportunidades', label: 'Oportunidades' },
  { href: '/admin/crm/tarefas', label: 'Tarefas' },
  { href: '/admin/crm/agenda', label: 'Agenda' },
] as const;

export function CrmNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="CRM" className="crm-subnav">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            className={active ? 'crm-subnav-link is-active' : 'crm-subnav-link'}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
