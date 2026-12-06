'use client';

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, Mail, MessageCircle, Phone, Send } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import type { LisbonOffset } from '@/lib/crm/lisbon-time';
import {
  mapIntakeHttpResponse,
  validateIntakePayload,
  type IntakeFieldErrors,
  type IntakeFieldName,
  type IntakeFormValues,
  type PublicIntakeKind,
} from '@/lib/crm/public-intake-client';

export interface IntakeVehicleOption {
  id: string;
  label: string;
  estado: string;
}

interface PublicIntakeFormProps {
  kind: PublicIntakeKind;
  vehicleId?: string;
  vehicleLabel?: string;
  vehicles?: IntakeVehicleOption[];
  submitLabel?: string;
  onSuccess?: () => void;
  onSubmissionLockChange?: (locked: boolean) => void;
}

function createInitialValues(kind: PublicIntakeKind, vehicleId = ''): IntakeFormValues {
  return {
    kind,
    name: '',
    email: '',
    phone: '',
    message: '',
    vehicleId,
    tradeMake: '',
    tradeModel: '',
    tradeYear: '',
    tradeMileageKm: '',
    preferredFrom: '',
    preferredFromOffset: '',
    preferredUntil: '',
    preferredUntilOffset: '',
    website: '',
  };
}

const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

const INPUT_BASE =
  'w-full px-3.5 py-2.5 border rounded-xl font-semibold text-text bg-bg-3 outline-none transition-colors placeholder:text-text-muted/50 focus:border-brand focus:ring-1 focus:ring-brand';

export function PublicIntakeForm({
  kind,
  vehicleId = '',
  vehicleLabel,
  vehicles,
  submitLabel,
  onSuccess,
  onSubmissionLockChange,
}: PublicIntakeFormProps) {
  const uid = useId();
  const ready = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const [uncertain, setUncertain] = useState(false);
  const [values, setValues] = useState<IntakeFormValues>(() => createInitialValues(kind, vehicleId));
  const [touched, setTouched] = useState<Partial<Record<IntakeFieldName, boolean>>>({});
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [serverFeedback, setServerFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showAlternatives?: boolean;
  } | null>(null);

  const inFlightRef = useRef(false);
  const pendingSubmissionRef = useRef<{ key: string; json: string } | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  // Sync vehicleId prop if parent switches vehicle
  useEffect(() => {
    setValues((prev) => (prev.vehicleId === vehicleId ? prev : { ...prev, vehicleId }));
  }, [vehicleId]);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  useEffect(() => {
    if (!isSubmitting && !uncertain) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [isSubmitting, uncertain]);

  const validation = useMemo(() => validateIntakePayload(values), [values]);
  const { fromAmbiguous, untilAmbiguous } = validation.preferred;
  const errors: IntakeFieldErrors = {};
  if (!validation.ok) {
    for (const [field, message] of Object.entries(validation.errors) as Array<[IntakeFieldName, string]>) {
      if (submittedAttempt || touched[field] || (field === 'contact' && touched.email && touched.phone)) {
        errors[field] = message;
      }
    }
  }

  const updateField = <K extends keyof IntakeFormValues>(field: K, val: IntakeFormValues[K]) => {
    if (inFlightRef.current || uncertain) return;
    setValues((prev) => {
      const next = { ...prev, [field]: val };
      if (field === 'preferredFrom') next.preferredFromOffset = '';
      if (field === 'preferredUntil') next.preferredUntilOffset = '';
      return next;
    });
    if (serverFeedback?.type === 'error') {
      setServerFeedback(null);
    }
  };

  const handleBlur = (field: IntakeFieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const focusFirstInvalid = (fieldErrors: IntakeFieldErrors) => {
    const order: IntakeFieldName[] = [
      'name',
      'email',
      'phone',
      'contact',
      'tradeMake',
      'tradeModel',
      'tradeYear',
      'tradeMileageKm',
      'vehicleId',
      'preferredFrom',
      'preferredUntil',
      'message',
    ];
    for (const key of order) {
      if (!fieldErrors[key]) continue;
      const targetKey = key === 'contact' ? 'email' : key;
      const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${targetKey}"]`);
      if (el) {
        el.focus();
        break;
      }
    }
  };

  const abandonSubmission = () => {
    if (inFlightRef.current || !uncertain) return;
    const confirmed = window.confirm('O envio original pode já ter sido processado. Se enviar novamente como novo pedido, poderá criar um duplicado. Quer abandonar o envio original?');
    if (!confirmed) return;

    pendingSubmissionRef.current = null;
    setUncertain(false);
    setServerFeedback(null);
    onSubmissionLockChange?.(false);
    window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[data-field="name"]')?.focus());
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || inFlightRef.current || retryCountdown > 0) return;

    setSubmittedAttempt(true);
    const checked = uncertain ? null : validateIntakePayload(values);
    if (checked && !checked.ok) {
      if (checked.formError) {
        setServerFeedback({ type: 'error', message: checked.formError, showAlternatives: false });
      }
      focusFirstInvalid(checked.errors);
      return;
    }

    inFlightRef.current = true;
    setIsSubmitting(true);
    setServerFeedback(null);
    onSubmissionLockChange?.(true);
    let keepLocked = uncertain;

    try {
      let submission = pendingSubmissionRef.current;
      if (checked?.ok && (!submission || submission.json !== checked.json)) {
        submission = { key: crypto.randomUUID(), json: checked.json };
        pendingSubmissionRef.current = submission;
      }

      if (!submission) throw new Error('Missing submission');
      const response = await fetch('/api/crm/pedidos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Idempotency-Key': submission.key,
        },
        body: submission.json,
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });

      const outcome = mapIntakeHttpResponse(
        response.status,
        kind,
        response.headers.get('retry-after'),
      );

      if (outcome.ok) {
        const reply: unknown = await response.json();
        if (!reply || typeof reply !== 'object' || !('code' in reply) || reply.code !== 'received') {
          throw new Error('Unconfirmed response');
        }
        pendingSubmissionRef.current = null;
        keepLocked = false;
        setValues(createInitialValues(kind, vehicleId));
        setTouched({});
        setSubmittedAttempt(false);
        setServerFeedback({ type: 'success', message: outcome.message });
        onSuccess?.();
        window.requestAnimationFrame(() => feedbackRef.current?.focus());
        return;
      }

      if (outcome.isAmbiguous || outcome.isConflict) keepLocked = true;
      if (outcome.retryAfterSeconds) {
        setRetryCountdown(outcome.retryAfterSeconds);
      }
      setServerFeedback({
        type: 'error',
        message: outcome.message,
        showAlternatives: response.status !== 400 && response.status !== 413,
      });
      window.requestAnimationFrame(() => feedbackRef.current?.focus());
    } catch {
      keepLocked = pendingSubmissionRef.current !== null;
      setServerFeedback({
        type: 'error',
        message:
          'Ocorreu uma falha de ligação ao enviar o pedido. Os seus dados foram preservados — pode tentar novamente ou utilizar os canais alternativos.',
        showAlternatives: true,
      });
      window.requestAnimationFrame(() => feedbackRef.current?.focus());
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
      setUncertain(keepLocked);
      onSubmissionLockChange?.(keepLocked);
    }
  };

  const defaultSubmitLabel =
    kind === 'test_drive'
      ? 'Pedir test-drive'
      : kind === 'trade_in'
        ? 'Enviar proposta de retoma'
        : kind === 'vehicle_info'
          ? 'Pedir informação'
          : 'Enviar mensagem';

  const currentMaxYear = new Date().getFullYear() + 1;

  if (serverFeedback?.type === 'success') {
    return (
      <div
        ref={feedbackRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-6 space-y-4 text-sm outline-none"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <p className="font-display font-bold text-text text-base">Envio processado</p>
            <p className="text-text-muted text-xs leading-relaxed">{serverFeedback.message}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={() => setServerFeedback(null)}
            className="px-4 py-2 rounded-xl bg-bg-3 hover:border-silver border border-line text-text text-xs font-bold transition-colors"
          >
            Enviar outro pedido
          </button>
          <a
            href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-3 hover:border-silver border border-line text-text text-xs font-bold transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-brand" />
            <span>{siteConfig.contact.phone}</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      method="post"
      action="/api/crm/pedidos"
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 text-xs font-semibold relative"
    >
      <fieldset disabled={!ready || isSubmitting || uncertain} className="space-y-4 min-w-0 border-0 p-0 m-0">
      {/* Armadilha antispam fora da sequência de teclado e da árvore de acessibilidade */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label htmlFor={`${uid}-website`}>Website</label>
        <input
          id={`${uid}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(e) => updateField('website', e.target.value)}
        />
      </div>

      <p className="text-[11px] text-text-muted">
        Os campos assinalados com <span className="text-brand-text font-bold">*</span> são
        obrigatórios. Indique pelo menos email ou telefone.
      </p>

      {vehicleLabel && (kind === 'vehicle_info' || kind === 'test_drive') && (
        <div className="rounded-xl border border-line bg-bg-3 px-3.5 py-2.5 text-xs text-text-muted">
          Viatura associada: <strong className="text-text">{vehicleLabel}</strong>
        </div>
      )}

      {kind === 'trade_in' && (
        <div className="space-y-4 pb-4 border-b border-line">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text">
            Dados da sua viatura de retoma
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${uid}-tradeMake`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
              >
                Marca <span className="text-brand-text">*</span>
              </label>
              <input
                id={`${uid}-tradeMake`}
                data-field="tradeMake"
                name="tradeMake"
                type="text"
                maxLength={80}
                required
                placeholder="Ex: Opel, Volkswagen"
                value={values.tradeMake}
                onChange={(e) => updateField('tradeMake', e.target.value)}
                onBlur={() => handleBlur('tradeMake')}
                aria-invalid={Boolean(errors.tradeMake)}
                aria-describedby={errors.tradeMake ? `${uid}-tradeMake-err` : undefined}
                className={`${INPUT_BASE} ${errors.tradeMake ? 'border-brand' : 'border-line'}`}
              />
              {errors.tradeMake && (
                <p id={`${uid}-tradeMake-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
                  {errors.tradeMake}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${uid}-tradeModel`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
              >
                Modelo <span className="text-brand-text">*</span>
              </label>
              <input
                id={`${uid}-tradeModel`}
                data-field="tradeModel"
                name="tradeModel"
                type="text"
                maxLength={80}
                required
                placeholder="Ex: Astra, Golf"
                value={values.tradeModel}
                onChange={(e) => updateField('tradeModel', e.target.value)}
                onBlur={() => handleBlur('tradeModel')}
                aria-invalid={Boolean(errors.tradeModel)}
                aria-describedby={errors.tradeModel ? `${uid}-tradeModel-err` : undefined}
                className={`${INPUT_BASE} ${errors.tradeModel ? 'border-brand' : 'border-line'}`}
              />
              {errors.tradeModel && (
                <p id={`${uid}-tradeModel-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
                  {errors.tradeModel}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${uid}-tradeYear`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
              >
                Ano <span className="text-brand-text">*</span>
              </label>
              <input
                id={`${uid}-tradeYear`}
                data-field="tradeYear"
                name="tradeYear"
                type="number"
                inputMode="numeric"
                step="1"
                min={1886}
                max={currentMaxYear}
                required
                placeholder="Ex: 2018"
                value={values.tradeYear}
                onChange={(e) => updateField('tradeYear', e.target.value)}
                onBlur={() => handleBlur('tradeYear')}
                aria-invalid={Boolean(errors.tradeYear)}
                aria-describedby={errors.tradeYear ? `${uid}-tradeYear-err` : undefined}
                className={`${INPUT_BASE} ${errors.tradeYear ? 'border-brand' : 'border-line'}`}
              />
              {errors.tradeYear && (
                <p id={`${uid}-tradeYear-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
                  {errors.tradeYear}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${uid}-tradeMileageKm`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
              >
                Quilómetros <span className="text-brand-text">*</span>
              </label>
              <input
                id={`${uid}-tradeMileageKm`}
                data-field="tradeMileageKm"
                name="tradeMileageKm"
                type="number"
                inputMode="numeric"
                step="1"
                min={0}
                max={2000000}
                required
                placeholder="Ex: 120000"
                value={values.tradeMileageKm}
                onChange={(e) => updateField('tradeMileageKm', e.target.value)}
                onBlur={() => handleBlur('tradeMileageKm')}
                aria-invalid={Boolean(errors.tradeMileageKm)}
                aria-describedby={errors.tradeMileageKm ? `${uid}-tradeMileageKm-err` : undefined}
                className={`${INPUT_BASE} ${errors.tradeMileageKm ? 'border-brand' : 'border-line'}`}
              />
              {errors.tradeMileageKm && (
                <p id={`${uid}-tradeMileageKm-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
                  {errors.tradeMileageKm}
                </p>
              )}
            </div>
          </div>

          {vehicles && vehicles.length > 0 && (
            <div>
              <label
                htmlFor={`${uid}-vehicleId`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
              >
                Viatura pretendida (opcional)
              </label>
              <select
                id={`${uid}-vehicleId`}
                data-field="vehicleId"
                name="vehicleId"
                value={values.vehicleId}
                onChange={(e) => updateField('vehicleId', e.target.value)}
                aria-invalid={Boolean(errors.vehicleId)}
                aria-describedby={errors.vehicleId ? `${uid}-vehicleId-err` : undefined}
                className={`${INPUT_BASE} ${errors.vehicleId ? 'border-brand' : 'border-line'}`}
              >
                <option value="">Nenhuma / Avaliação geral</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                    {v.estado !== 'Disponível' ? ` (${v.estado})` : ''}
                  </option>
                ))}
              </select>
              {errors.vehicleId && (
                <p id={`${uid}-vehicleId-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
                  {errors.vehicleId}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dados de contacto */}
      <div>
        <label
          htmlFor={`${uid}-name`}
          className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
        >
          Nome <span className="text-brand-text">*</span>
        </label>
        <input
          id={`${uid}-name`}
          data-field="name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={120}
          required
          placeholder="O seu nome"
          value={values.name}
          onChange={(e) => updateField('name', e.target.value)}
          onBlur={() => handleBlur('name')}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? `${uid}-name-err` : undefined}
          className={`${INPUT_BASE} ${errors.name ? 'border-brand' : 'border-line'}`}
        />
        {errors.name && (
          <p id={`${uid}-name-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
            {errors.name}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${uid}-email`}
            className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
          >
            Email
          </label>
          <input
            id={`${uid}-email`}
            data-field="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            placeholder="nome@exemplo.pt"
            value={values.email}
            onChange={(e) => updateField('email', e.target.value)}
            onBlur={() => handleBlur('email')}
            aria-invalid={Boolean(errors.email || errors.contact)}
            aria-describedby={
              errors.email ? `${uid}-email-err` : errors.contact ? `${uid}-contact-err` : undefined
            }
            className={`${INPUT_BASE} ${
              errors.email || errors.contact ? 'border-brand' : 'border-line'
            }`}
          />
          {errors.email && (
            <p id={`${uid}-email-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${uid}-phone`}
            className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
          >
            Telefone
          </label>
          <input
            id={`${uid}-phone`}
            data-field="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={40}
            placeholder="912 345 678"
            value={values.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            onBlur={() => handleBlur('phone')}
            aria-invalid={Boolean(errors.phone || errors.contact)}
            aria-describedby={
              errors.phone ? `${uid}-phone-err` : errors.contact ? `${uid}-contact-err` : undefined
            }
            className={`${INPUT_BASE} ${
              errors.phone || errors.contact ? 'border-brand' : 'border-line'
            }`}
          />
          {errors.phone && (
            <p id={`${uid}-phone-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
              {errors.phone}
            </p>
          )}
        </div>
      </div>

      {errors.contact && (
        <p id={`${uid}-contact-err`} role="alert" className="text-[11px] text-brand-text">
          {errors.contact}
        </p>
      )}

      {kind === 'test_drive' && (
        <div className="space-y-3 pt-2 border-t border-line">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text">
              Preferência de horário (opcional · Europe/Lisbon)
            </p>
            <p className="text-[11px] text-text-muted font-normal">
              Indique uma janela de preferência se desejar. O pedido fica sujeito a confirmação pela
              equipa e não representa marcação imediata.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label
                htmlFor={`${uid}-preferredFrom`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
              >
                Início da preferência
              </label>
              <input
                id={`${uid}-preferredFrom`}
                data-field="preferredFrom"
                name="preferredFrom"
                type="datetime-local"
                value={values.preferredFrom}
                onChange={(e) => updateField('preferredFrom', e.target.value)}
                onBlur={() => handleBlur('preferredFrom')}
                aria-invalid={Boolean(errors.preferredFrom)}
                aria-describedby={errors.preferredFrom ? `${uid}-preferredFrom-err` : undefined}
                className={`${INPUT_BASE} ${errors.preferredFrom ? 'border-brand' : 'border-line'}`}
              />
              {fromAmbiguous.length > 0 && (
                <div>
                  <label
                    htmlFor={`${uid}-preferredFromOffset`}
                    className="block text-[11px] font-bold text-text-muted mb-1"
                  >
                    Fuso horário (mudança da hora)
                  </label>
                  <select
                    id={`${uid}-preferredFromOffset`}
                    name="preferredFromOffset"
                    value={values.preferredFromOffset}
                    onChange={(e) =>
                      updateField('preferredFromOffset', e.target.value as LisbonOffset | '')
                    }
                    className={`${INPUT_BASE} border-line`}
                  >
                    <option value="">Selecione o horário</option>
                    {fromAmbiguous.map((opt) => (
                      <option key={opt.offset} value={opt.offset}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {errors.preferredFrom && (
                <p id={`${uid}-preferredFrom-err`} role="alert" className="text-[11px] text-brand-text">
                  {errors.preferredFrom}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor={`${uid}-preferredUntil`}
                className="block text-[11px] font-bold uppercase tracking-wider text-text-muted"
              >
                Fim da preferência
              </label>
              <input
                id={`${uid}-preferredUntil`}
                data-field="preferredUntil"
                name="preferredUntil"
                type="datetime-local"
                value={values.preferredUntil}
                onChange={(e) => updateField('preferredUntil', e.target.value)}
                onBlur={() => handleBlur('preferredUntil')}
                aria-invalid={Boolean(errors.preferredUntil)}
                aria-describedby={errors.preferredUntil ? `${uid}-preferredUntil-err` : undefined}
                className={`${INPUT_BASE} ${errors.preferredUntil ? 'border-brand' : 'border-line'}`}
              />
              {untilAmbiguous.length > 0 && (
                <div>
                  <label
                    htmlFor={`${uid}-preferredUntilOffset`}
                    className="block text-[11px] font-bold text-text-muted mb-1"
                  >
                    Fuso horário (mudança da hora)
                  </label>
                  <select
                    id={`${uid}-preferredUntilOffset`}
                    name="preferredUntilOffset"
                    value={values.preferredUntilOffset}
                    onChange={(e) =>
                      updateField('preferredUntilOffset', e.target.value as LisbonOffset | '')
                    }
                    className={`${INPUT_BASE} border-line`}
                  >
                    <option value="">Selecione o horário</option>
                    {untilAmbiguous.map((opt) => (
                      <option key={opt.offset} value={opt.offset}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {errors.preferredUntil && (
                <p id={`${uid}-preferredUntil-err`} role="alert" className="text-[11px] text-brand-text">
                  {errors.preferredUntil}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor={`${uid}-message`}
          className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1"
        >
          Mensagem (opcional)
        </label>
        <textarea
          id={`${uid}-message`}
          data-field="message"
          name="message"
          rows={3}
          maxLength={2000}
          placeholder="Indique apenas o contexto comercial relevante para o seu pedido."
          value={values.message}
          onChange={(e) => updateField('message', e.target.value)}
          onBlur={() => handleBlur('message')}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? `${uid}-message-err` : undefined}
          className={`${INPUT_BASE} ${errors.message ? 'border-brand' : 'border-line'}`}
        />
        {errors.message && (
          <p id={`${uid}-message-err`} role="alert" className="mt-1 text-[11px] text-brand-text">
            {errors.message}
          </p>
        )}
      </div>

      {/* Privacidade contextual */}
      <p className="text-[11px] font-normal text-text-muted leading-relaxed">
        Os dados indicados destinam-se exclusivamente ao registo e análise deste pedido comercial.
        Não recolhemos documentos nem dados financeiros. Consulte a{' '}
        <Link href="/politica-de-privacidade" className="underline text-text hover:text-brand-text">
          Política de Privacidade
        </Link>
        .
      </p>

      </fieldset>

      {uncertain && (
        <p role="status" className="text-xs text-text-muted">
          O envio pode já ter sido processado. Repita o mesmo pedido ou contacte o stand para confirmar o estado.
        </p>
      )}
      {serverFeedback?.type === 'error' && (
        <div
          ref={feedbackRef}
          tabIndex={-1}
          role="alert"
          className="rounded-2xl border border-brand/40 bg-brand/10 p-4 space-y-3 text-xs outline-none"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-brand-text flex-shrink-0 mt-0.5" />
            <p className="text-text leading-relaxed">{serverFeedback.message}</p>
          </div>

          {serverFeedback.showAlternatives && (
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-2 border border-line text-text hover:border-silver transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-brand" />
                <span>{siteConfig.contact.phone}</span>
              </a>
              <a
                href={siteConfig.whatsapp.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-whatsapp text-white hover:brightness-105 transition-all"
              >
                <MessageCircle className="w-3.5 h-3.5 fill-white" />
                <span>WhatsApp</span>
              </a>
              <a
                href={`mailto:${siteConfig.contact.email}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-2 border border-line text-text hover:border-silver transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-brand" />
                <span>{siteConfig.contact.email}</span>
              </a>
            </div>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={!ready || isSubmitting || retryCountdown > 0}
        className="w-full sm:w-auto px-7 py-3.5 bg-brand hover:bg-brand-hot disabled:opacity-60 disabled:cursor-not-allowed text-white font-display font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-brand-sm inline-flex items-center justify-center gap-2"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>A enviar pedido...</span>
          </>
        ) : retryCountdown > 0 ? (
          <span>Aguarde {retryCountdown}s para tentar novamente</span>
        ) : (
          <>
            <Send className="w-4 h-4" />
            <span>{uncertain ? 'Repetir o mesmo pedido' : (submitLabel ?? defaultSubmitLabel)}</span>
          </>
        )}
      </button>
      {uncertain && (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={abandonSubmission}
          className="block rounded px-2 py-1 text-text underline underline-offset-2 disabled:opacity-60"
        >
          Abandonar o envio original
        </button>
      )}
    </form>
  );
}
