'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { CalendarClock, Info, ArrowRightLeft } from 'lucide-react';
import { PublicIntakeForm } from './PublicIntakeForm';

interface VehicleInquiryPanelProps {
  vehicleId: string;
  vehicleLabel: string;
  vehicleStatus: 'Disponível' | 'Reservado' | 'Vendido';
}

export function VehicleInquiryPanel({
  vehicleId,
  vehicleLabel,
  vehicleStatus,
}: VehicleInquiryPanelProps) {
  const isAvailable = vehicleStatus === 'Disponível';
  const uid = useId();
  const [mode, setMode] = useState<'vehicle_info' | 'test_drive'>('vehicle_info');
  const [locked, setLocked] = useState(false);
  const infoTabRef = useRef<HTMLButtonElement>(null);
  const driveTabRef = useRef<HTMLButtonElement>(null);

  const handleTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (locked) return;
    let next: typeof mode;
    switch (event.key) {
      case 'Home': next = 'vehicle_info'; break;
      case 'End': next = 'test_drive'; break;
      case 'ArrowLeft':
      case 'ArrowRight':
        next = mode === 'vehicle_info' ? 'test_drive' : 'vehicle_info';
        break;
      default: return;
    }

    event.preventDefault();
    setMode(next);
    (next === 'vehicle_info' ? infoTabRef : driveTabRef).current?.focus();
  };

  return (
    <section
      id="pedido-viatura"
      aria-labelledby="pedido-viatura-heading"
      className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line space-y-6 scroll-mt-24"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="pedido-viatura-heading"
            className="font-display font-bold text-lg text-text flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-brand"></span>
            Pedido sobre esta Viatura
          </h2>
          <p className="text-xs text-text-muted mt-1">
            Envie um pedido de informação{isAvailable ? ' ou solicite um test-drive' : ''} diretamente para a equipa comercial.
          </p>
        </div>

        <Link
          href={`/servicos/compramos-o-seu-carro?viatura=${encodeURIComponent(vehicleId)}`}
          aria-disabled={locked || undefined}
          tabIndex={locked ? -1 : undefined}
          onClick={event => { if (locked) event.preventDefault(); }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-3 hover:border-silver border border-line text-xs font-bold text-text transition-colors aria-disabled:opacity-60"
        >
          <ArrowRightLeft className="w-3.5 h-3.5 text-brand" />
          <span>Propor retoma</span>
        </Link>
      </div>

      {isAvailable ? (
        <div role="tablist" aria-label="Tipo de pedido" onKeyDown={handleTabKey} className="flex flex-wrap gap-2">
          <button
            ref={infoTabRef}
            id={`${uid}-vehicle_info`}
            type="button"
            role="tab"
            aria-selected={mode === 'vehicle_info'}
            aria-controls={`${uid}-panel`}
            tabIndex={mode === 'vehicle_info' ? 0 : -1}
            disabled={locked}
            onClick={() => setMode('vehicle_info')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors border ${
              mode === 'vehicle_info'
                ? 'bg-brand text-white border-brand shadow-brand-sm'
                : 'bg-bg-3 text-text-muted border-line hover:text-text'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Pedir informação</span>
          </button>
          <button
            ref={driveTabRef}
            id={`${uid}-test_drive`}
            type="button"
            role="tab"
            aria-selected={mode === 'test_drive'}
            aria-controls={`${uid}-panel`}
            tabIndex={mode === 'test_drive' ? 0 : -1}
            disabled={locked}
            onClick={() => setMode('test_drive')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors border ${
              mode === 'test_drive'
                ? 'bg-brand text-white border-brand shadow-brand-sm'
                : 'bg-bg-3 text-text-muted border-line hover:text-text'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Pedir test-drive</span>
          </button>
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-bg-3 px-4 py-2.5 text-xs text-text-muted">
          Esta viatura encontra-se <strong className="text-text">{vehicleStatus.toLowerCase()}</strong>.
          Os pedidos de test-drive estão disponíveis apenas para viaturas em estado disponível.
        </p>
      )}

      <div
        id={`${uid}-panel`}
        role={isAvailable ? 'tabpanel' : undefined}
        aria-labelledby={isAvailable ? `${uid}-${mode}` : undefined}
      >
        <PublicIntakeForm
          key={mode}
          kind={isAvailable ? mode : 'vehicle_info'}
          vehicleId={vehicleId}
          vehicleLabel={vehicleLabel}
          onSubmissionLockChange={setLocked}
        />
      </div>
    </section>
  );
}
