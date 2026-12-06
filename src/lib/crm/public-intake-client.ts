import { lisbonInputToUtc, type LisbonOffset } from './lisbon-time';

export const MAX_INTAKE_BYTES = 8 * 1024;

export type PublicIntakeKind = 'general' | 'vehicle_info' | 'trade_in' | 'test_drive';

export interface AmbiguousOffsetOption {
  offset: LisbonOffset;
  label: string;
  iso: string;
}

export interface IntakeFormValues {
  kind: PublicIntakeKind;
  name: string;
  email: string;
  phone: string;
  message: string;
  vehicleId: string;
  tradeMake: string;
  tradeModel: string;
  tradeYear: string;
  tradeMileageKm: string;
  preferredFrom: string;
  preferredFromOffset: LisbonOffset | '';
  preferredUntil: string;
  preferredUntilOffset: LisbonOffset | '';
  website: string;
}

export type IntakeFieldName =
  | 'name'
  | 'email'
  | 'phone'
  | 'contact'
  | 'message'
  | 'vehicleId'
  | 'tradeMake'
  | 'tradeModel'
  | 'tradeYear'
  | 'tradeMileageKm'
  | 'preferredFrom'
  | 'preferredUntil'
  | 'preferredWindow';

export type IntakeFieldErrors = Partial<Record<IntakeFieldName, string>>;

export interface PreferredWindowValidation {
  fromAmbiguous: AmbiguousOffsetOption[];
  untilAmbiguous: AmbiguousOffsetOption[];
}

export type BuildIntakeResult =
  | {
      ok: true;
      json: string;
      byteLength: number;
      preferred: PreferredWindowValidation;
    }
  | {
      ok: false;
      errors: IntakeFieldErrors;
      formError?: string;
      preferred: PreferredWindowValidation;
    };

const UUID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function getLisbonCurrentYear(now = Date.now()): number {
  return Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Europe/Lisbon', year: 'numeric' }).format(now),
  );
}

export function normalizeIntakeText(
  value: string,
  limit: number,
  multiline = false,
): { ok: true; value: string } | { ok: false; reason: 'empty' | 'too_long' | 'invalid_chars' } {
  const clean = value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  if (!clean) return { ok: false, reason: 'empty' };
  if (Array.from(clean).length > limit) return { ok: false, reason: 'too_long' };
  const checked = multiline ? clean.replace(/[\n\t]/g, '') : clean;
  if (/[<>\p{Cc}\p{Cs}]/u.test(checked)) return { ok: false, reason: 'invalid_chars' };
  return { ok: true, value: clean };
}

export function validateIntakeEmail(value: string): { ok: true; value: string } | { ok: false; error: string } {
  const normalized = normalizeIntakeText(value, 254, false);
  if (!normalized.ok) {
    return {
      ok: false,
      error:
        normalized.reason === 'too_long'
          ? 'O email não pode exceder 254 caracteres.'
          : 'Indique um endereço de email válido.',
    };
  }
  const clean = normalized.value;
  const [local, domain, extra] = clean.split('@');
  if (
    !domain ||
    extra !== undefined ||
    local.length > 64 ||
    !/^[a-z0-9!#$%&'*+/=?^_{|}~`-]+(?:\.[a-z0-9!#$%&'*+/=?^_{|}~`-]+)*$/i.test(local) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain)
  ) {
    return { ok: false, error: 'Indique um endereço de email válido.' };
  }
  return { ok: true, value: `${local}@${domain.toLowerCase()}` };
}

export function validateIntakePhone(value: string): { ok: true; value: string } | { ok: false; error: string } {
  if (!/^[+0-9 .()-]{7,40}$/.test(value)) {
    return { ok: false, error: 'Indique um telefone português com 9 algarismos ou formato internacional (+351...).' };
  }
  const clean = value.replace(/[ .()-]/g, '');
  const international = /^[1-9]\d{8}$/.test(clean) ? `+351${clean}` : clean;
  if (!/^\+[1-9]\d{6,14}$/.test(international)) {
    return { ok: false, error: 'Indique um telefone português com 9 algarismos ou formato internacional (+351...).' };
  }
  return { ok: true, value: international };
}

export function validateIntakePayload(
  values: IntakeFormValues,
  now = Date.now(),
): BuildIntakeResult {
  const errors: IntakeFieldErrors = {};
  const preferred: PreferredWindowValidation = { fromAmbiguous: [], untilAmbiguous: [] };

  const nameRes = normalizeIntakeText(values.name, 120, false);
  if (!nameRes.ok) {
    if (nameRes.reason === 'empty') errors.name = 'Indique o seu nome.';
    else if (nameRes.reason === 'too_long') errors.name = 'O nome não pode exceder 120 caracteres.';
    else errors.name = 'O nome contém caracteres inválidos (como < ou >).';
  }

  const hasEmail = values.email.trim() !== '';
  const hasPhone = values.phone.trim() !== '';
  let validEmail: string | undefined;
  let validPhone: string | undefined;

  if (!hasEmail && !hasPhone) {
    errors.contact = 'Indique pelo menos um canal de contacto: email ou telefone.';
  } else {
    if (hasEmail) {
      const res = validateIntakeEmail(values.email);
      if (res.ok) validEmail = res.value;
      else errors.email = res.error;
    }
    if (hasPhone) {
      const res = validateIntakePhone(values.phone);
      if (res.ok) validPhone = res.value;
      else errors.phone = res.error;
    }
  }

  let validMessage: string | undefined;
  if (values.message.trim() !== '') {
    const msgRes = normalizeIntakeText(values.message, 2000, true);
    if (msgRes.ok) validMessage = msgRes.value;
    else if (msgRes.reason === 'too_long') errors.message = 'A mensagem não pode exceder 2 000 caracteres.';
    else errors.message = 'A mensagem contém caracteres inválidos (como < ou >).';
  }

  let validVehicleId: string | undefined;
  if (values.kind === 'vehicle_info' || values.kind === 'test_drive') {
    const trimmedId = values.vehicleId.trim().toLowerCase();
    if (!UUID_PATTERN.test(trimmedId)) {
      errors.vehicleId = 'Não foi possível identificar a viatura selecionada.';
    } else {
      validVehicleId = trimmedId;
    }
  } else if (values.kind === 'trade_in' && values.vehicleId.trim() !== '') {
    const trimmedId = values.vehicleId.trim().toLowerCase();
    if (!UUID_PATTERN.test(trimmedId)) {
      errors.vehicleId = 'A viatura pretendida selecionada é inválida.';
    } else {
      validVehicleId = trimmedId;
    }
  }

  let tradeIn: { make: string; model: string; year: number; mileageKm: number } | undefined;
  if (values.kind === 'trade_in') {
    const makeRes = normalizeIntakeText(values.tradeMake, 80, false);
    if (!makeRes.ok) {
      if (makeRes.reason === 'empty') errors.tradeMake = 'Indique a marca da sua viatura.';
      else if (makeRes.reason === 'too_long') errors.tradeMake = 'A marca não pode exceder 80 caracteres.';
      else errors.tradeMake = 'A marca contém caracteres inválidos.';
    }

    const modelRes = normalizeIntakeText(values.tradeModel, 80, false);
    if (!modelRes.ok) {
      if (modelRes.reason === 'empty') errors.tradeModel = 'Indique o modelo da sua viatura.';
      else if (modelRes.reason === 'too_long') errors.tradeModel = 'O modelo não pode exceder 80 caracteres.';
      else errors.tradeModel = 'O modelo contém caracteres inválidos.';
    }

    const maxYear = Math.min(2200, getLisbonCurrentYear(now) + 1);
    const yearStr = values.tradeYear.trim();
    const yearNum = /^\d+$/.test(yearStr) ? Number(yearStr) : Number.NaN;
    if (!yearStr) {
      errors.tradeYear = 'Indique o ano da viatura.';
    } else if (!Number.isInteger(yearNum) || yearNum < 1886 || yearNum > maxYear) {
      errors.tradeYear = `Indique um ano inteiro entre 1886 e ${maxYear}.`;
    }

    const kmStr = values.tradeMileageKm.trim();
    const kmNum = /^\d+$/.test(kmStr) ? Number(kmStr) : Number.NaN;
    if (!kmStr) {
      errors.tradeMileageKm = 'Indique a quilometragem da viatura.';
    } else if (!Number.isInteger(kmNum) || kmNum < 0 || kmNum > 2_000_000) {
      errors.tradeMileageKm = 'Indique uma quilometragem inteira entre 0 e 2 000 000 km.';
    }

    if (makeRes.ok && modelRes.ok && Number.isInteger(yearNum) && Number.isInteger(kmNum) && !errors.tradeYear && !errors.tradeMileageKm) {
      tradeIn = {
        make: makeRes.value,
        model: modelRes.value,
        year: yearNum,
        mileageKm: kmNum,
      };
    }
  }

  let preferredWindow: {
    from: string;
    until: string;
    fromOffset?: LisbonOffset;
    untilOffset?: LisbonOffset;
  } | undefined;

  if (values.kind === 'test_drive') {
    const hasFrom = values.preferredFrom.trim() !== '';
    const hasUntil = values.preferredUntil.trim() !== '';

    if (hasFrom !== hasUntil) {
      if (!hasFrom) errors.preferredFrom = 'Indique a data e hora de início da preferência.';
      if (!hasUntil) errors.preferredUntil = 'Indique a data e hora de fim da preferência.';
    } else if (hasFrom && hasUntil) {
      const fromRes = lisbonInputToUtc(values.preferredFrom, values.preferredFromOffset || undefined);
      const untilRes = lisbonInputToUtc(values.preferredUntil, values.preferredUntilOffset || undefined);

      if (!fromRes.ok) {
        if (fromRes.reason === 'nonexistent') {
          errors.preferredFrom = 'Esta hora não existe em Europe/Lisbon devido à mudança para o horário de verão.';
        } else if (fromRes.reason === 'ambiguous') {
          preferred.fromAmbiguous = fromRes.options;
          errors.preferredFrom = 'Hora repetida na mudança para o horário de inverno. Selecione o fuso horário.';
        } else {
          errors.preferredFrom = 'Indique uma data e hora de início válidas.';
        }
      }

      if (!untilRes.ok) {
        if (untilRes.reason === 'nonexistent') {
          errors.preferredUntil = 'Esta hora não existe em Europe/Lisbon devido à mudança para o horário de verão.';
        } else if (untilRes.reason === 'ambiguous') {
          preferred.untilAmbiguous = untilRes.options;
          errors.preferredUntil = 'Hora repetida na mudança para o horário de inverno. Selecione o fuso horário.';
        } else {
          errors.preferredUntil = 'Indique uma data e hora de fim válidas.';
        }
      }

      if (fromRes.ok && untilRes.ok) {
        const fromMs = Date.parse(fromRes.iso);
        const untilMs = Date.parse(untilRes.iso);
        if (fromMs <= now) {
          errors.preferredFrom = 'A preferência de horário deve ser futura.';
        } else if (untilMs <= fromMs) {
          errors.preferredUntil = 'A hora de fim deve ser posterior à hora de início.';
        } else {
          preferredWindow = {
            from: values.preferredFrom.trim(),
            until: values.preferredUntil.trim(),
            ...(values.preferredFromOffset ? { fromOffset: values.preferredFromOffset } : {}),
            ...(values.preferredUntilOffset ? { untilOffset: values.preferredUntilOffset } : {}),
          };
        }
      }
    }
  }

  if (Object.keys(errors).length > 0 || !nameRes.ok) {
    return { ok: false, errors, preferred };
  }

  const payload: Record<string, unknown> = {
    kind: values.kind,
    name: nameRes.value,
  };
  if (validEmail !== undefined) payload.email = validEmail;
  if (validPhone !== undefined) payload.phone = validPhone;
  if (validMessage !== undefined) payload.message = validMessage;
  if (validVehicleId !== undefined) payload.vehicleId = validVehicleId;
  if (tradeIn !== undefined) payload.tradeIn = tradeIn;
  if (preferredWindow !== undefined) payload.preferredWindow = preferredWindow;
  if (values.website !== '') payload.website = values.website;

  const json = JSON.stringify(payload);
  const byteLength = new TextEncoder().encode(json).byteLength;
  if (byteLength > MAX_INTAKE_BYTES) {
    return {
      ok: false,
      errors: { message: 'O pedido excede o limite de 8 KiB. Reduza o texto introduzido.' },
      formError: 'O pedido excede o limite de tamanho permitido (8 KiB).',
      preferred,
    };
  }

  return { ok: true, json, byteLength, preferred };
}

export interface IntakeResponseOutcome {
  ok: boolean;
  status: number;
  message: string;
  retryAfterSeconds?: number;
  isConflict?: boolean;
  isAmbiguous?: boolean;
}

export function mapIntakeHttpResponse(
  status: number,
  kind: PublicIntakeKind,
  retryAfterHeader: string | null,
): IntakeResponseOutcome {
  switch (status) {
    case 202:
      return {
        ok: true,
        status,
        message:
          kind === 'test_drive'
            ? 'O seu pedido de test-drive foi recebido para análise. A preferência de horário indicada não constitui uma marcação confirmada.'
            : 'O seu pedido foi recebido para análise pela nossa equipa. O registo não garante resposta imediata nem confirmação automática.',
      };
    case 400:
      return {
        ok: false,
        status,
        message: 'Reveja os dados do pedido. Alguns campos não cumprem os requisitos.',
      };
    case 403:
      return {
        ok: false,
        status,
        message: 'Não foi possível validar a origem do pedido. Recarregue a página ou utilize os canais de contacto alternativos.',
      };
    case 404:
      return {
        ok: false,
        status,
        message: 'O envio online encontra-se desativado. Utilize os canais de contacto alternativos.',
      };
    case 409:
      return {
        ok: false,
        status,
        isConflict: true,
        message: 'Este pedido já foi submetido com outros dados. Altere os dados ou inicie um novo pedido.',
      };
    case 413:
      return {
        ok: false,
        status,
        message: 'O pedido excede o tamanho máximo permitido (8 KiB). Reduza o texto da mensagem.',
      };
    case 415:
      return {
        ok: false,
        status,
        message: 'Formato de pedido incompatível. Tente novamente ou utilize os canais alternativos.',
      };
    case 422:
      return {
        ok: false,
        status,
        message:
          kind === 'test_drive'
            ? 'Esta viatura já não se encontra disponível para pedidos de test-drive.'
            : 'A viatura selecionada não está elegível para este pedido.',
      };
    case 429: {
      const parsed = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : 60;
      const seconds = Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
      return {
        ok: false,
        status,
        retryAfterSeconds: seconds,
        message: `Limite de pedidos atingido. Aguarde ${seconds} segundos antes de tentar novamente ou utilize os canais alternativos.`,
      };
    }
    case 503:
    default:
      return {
        ok: false,
        status,
        isAmbiguous: true,
        message: 'O serviço está temporariamente indisponível. Os seus dados foram preservados — pode tentar novamente ou utilizar os canais alternativos.',
      };
  }
}
