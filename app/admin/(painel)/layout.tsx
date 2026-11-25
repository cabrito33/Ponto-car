import Link from 'next/link';
import { CarFront, LayoutDashboard, History, LogOut } from 'lucide-react';
import { requireAdmin } from '@/lib/supabase/admin';
import { logout } from '../actions';
export default async function Panel({children}:{children:React.ReactNode}) {
 await requireAdmin();
 return <div className="admin-shell"><a href="#trabalho" className="sr-only focus:not-sr-only">Saltar para o conteúdo</a>
 <aside><strong className="font-display text-2xl">PONTO <span className="text-brand">CAR</span></strong>
 <nav aria-label="Administração"><Link href="/admin"><LayoutDashboard/>Resumo</Link><Link href="/admin/viaturas"><CarFront/>Viaturas</Link><Link href="/admin/atividade"><History/>Atividade</Link></nav>
 <form action={logout}><button><LogOut/>Terminar sessão</button></form></aside>
 <div id="trabalho" tabIndex={-1}><header><Link href="/admin">Ponto Car</Link> / Administração</header>{children}</div></div>
}
