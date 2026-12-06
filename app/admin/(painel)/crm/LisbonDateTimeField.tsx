'use client';

import { lisbonInputToUtc, type LisbonOffset } from '@/lib/crm/lisbon-time';

export function resolveLisbonFieldValue(
  localValue: string,
  offsetChoice: LisbonOffset | '',
): { ok: true; iso: string } | { ok: false; message: string; ambiguous?: Array<{ offset: LisbonOffset; label: string; iso: string }> } {
  const result = lisbonInputToUtc(localValue, offsetChoice || undefined);
  if (result.ok) return { ok: true, iso: result.iso };
  if (result.reason === 'nonexistent') {
    return {
      ok: false,
      message: 'Esta hora não existe em Europe/Lisbon devido à mudança para o horário de verão.',
    };
  }
  if (result.reason === 'ambiguous') {
    return {
      ok: false,
      message: 'Hora repetida na mudança para o horário de inverno. Escolha o fuso horário correspondente.',
      ambiguous: result.options,
    };
  }
  return { ok: false, message: 'Indique uma data e hora válidas.' };
}

export function LisbonDateTimeField({
  label,
  name,
  value,
  onChange,
  offsetChoice,
  onOffsetChange,
  ambiguousOptions,
  required = true,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  offsetChoice: LisbonOffset | '';
  onOffsetChange: (next: LisbonOffset | '') => void;
  ambiguousOptions: Array<{ offset: LisbonOffset; label: string; iso: string }>;
  required?: boolean;
}) {
  return (
    <div className="crm-datetime-group">
      <label>
        <span>{label} (Europe/Lisbon)</span>
        <input
          type="datetime-local"
          name={name}
          value={value}
          required={required}
          onChange={(event) => {
            onChange(event.target.value);
            if (offsetChoice) onOffsetChange('');
          }}
        />
      </label>
      {ambiguousOptions.length > 0 && (
        <label>
          <span>Desambiguação de mudança da hora</span>
          <select
            name={`${name}_offset`}
            value={offsetChoice}
            onChange={(event) => onOffsetChange(event.target.value as LisbonOffset | '')}
            required
          >
            <option value="">Selecione o horário</option>
            {ambiguousOptions.map((opt) => (
              <option key={opt.offset} value={opt.offset}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
