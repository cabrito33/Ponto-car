import { CarSelectionProvider } from '@/components/cars/CarSelection';
import { DemoNotice } from '@/components/common/DemoNotice';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { DevPlaceholderNotice } from '@/components/common/DevPlaceholderNotice';
import { MobileActionBar } from '@/components/common/MobileActionBar';
import { isDemoCatalog } from '@/lib/seo';
export default function PublicLayout({children}:{children:React.ReactNode}) {return <div className="min-h-screen flex flex-col pb-14 sm:pb-0"><CarSelectionProvider>
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 z-[100] bg-bg-2 p-3">Saltar para o conteúdo</a>
        <Header />
        <main id="conteudo" className="flex-1">{children}{isDemoCatalog && <DemoNotice />}</main>
        <Footer />
        <DevPlaceholderNotice />
        <MobileActionBar />
        </CarSelectionProvider></div>}
