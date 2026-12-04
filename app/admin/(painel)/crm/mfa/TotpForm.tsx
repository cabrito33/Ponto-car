'use client';

import { useEffect, useState, type FormEvent } from 'react';

type Setup = { factorId: string; qr: string; secret: string };
type Mode = 'enroll' | 'challenge' | 'bind';

export function TotpForm({ mode }: { mode: Mode }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const onRestore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', onRestore);
    return () => window.removeEventListener('pageshow', onRestore);
  }, []);

  async function submit(action: 'enroll' | 'verify' | 'bind') {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/admin/crm/mfa/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify(action === 'verify' ? { action, code, factorId: setup?.factorId } : { action }),
      });
      if (response.status === 401) {
        window.location.assign('/admin/login');
        return;
      }
      if (response.status === 409) {
        window.location.reload();
        return;
      }
      if (response.status === 429) {
        setError('Limite temporário atingido. Aguarde antes de tentar novamente.');
        return;
      }
      if (!response.ok) {
        setError(action === 'verify' && response.status === 400
          ? 'Código inválido. Confirme a hora do autenticador e tente novamente.'
          : 'Não foi possível concluir a operação. Tente novamente.');
        return;
      }
      if (action === 'enroll') {
        setSetup(await response.json() as Setup);
      } else {
        setSetup(null);
        window.location.replace('/admin/crm');
      }
    } catch {
      setError('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      setBusy(false);
      if (action === 'verify') setCode('');
    }
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit('verify');
  }

  const button = 'rounded bg-brand px-4 py-3 text-white disabled:opacity-60';
  return (
    <div className="space-y-4" aria-busy={busy}>
      {error && <p role="alert">{error}</p>}
      {mode === 'enroll' && !setup && (
        <>
          <p>Configure uma aplicação de autenticação para proteger o acesso ao CRM.</p>
          <button type="button" className={button} disabled={busy} onClick={() => void submit('enroll')}>Configurar autenticador</button>
        </>
      )}
      {mode === 'bind' && (
        <button type="button" className={button} disabled={busy} onClick={() => void submit('bind')}>Ativar acesso ao CRM</button>
      )}
      {(mode === 'challenge' || setup) && (
        <form className="space-y-4" onSubmit={verify}>
          {setup && (
            <>
              <p>Leia o QR code na aplicação de autenticação ou introduza a chave manualmente.</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- private, inline provider QR, with no image optimizer */}
              <img src={setup.qr} alt="Código QR do autenticador" width={192} height={192} className="h-auto max-w-full rounded bg-white p-2" />
              <label className="block">
                Chave de configuração manual
                <input className="block w-full rounded bg-bg-2 p-3 font-mono" value={setup.secret} readOnly autoComplete="off" />
              </label>
            </>
          )}
          <label className="block">
            Código de seis dígitos
            <input className="block w-full rounded bg-bg-2 p-3" type="text" inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code}
              onChange={event => setCode(event.target.value)} />
          </label>
          <button className={button} disabled={busy}>Confirmar código</button>
        </form>
      )}
    </div>
  );
}
