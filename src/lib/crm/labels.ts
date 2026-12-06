export const STAGE_LABELS: Record<string, string> = {
  new: 'Novo',
  contacted: 'Contactado',
  negotiating: 'Em negociação',
  proposal: 'Proposta apresentada',
  won: 'Concluído (ganho)',
  lost: 'Perdido',
};

export const STAGE_ORDER = ['new', 'contacted', 'negotiating', 'proposal', 'won', 'lost'] as const;
export const OPEN_STAGES = ['new', 'contacted', 'negotiating', 'proposal'] as const;
export const ALLOWED_STAGE_TRANSITIONS: Record<string, readonly string[]> = {
  new: ['contacted', 'lost'],
  contacted: ['negotiating', 'proposal', 'lost'],
  negotiating: ['proposal', 'lost'],
  proposal: ['negotiating', 'won', 'lost'],
  won: [],
  lost: [],
};
export const LOSS_REASONS = ['no_response', 'no_interest', 'price', 'unavailable', 'other'] as const;
export const LOSS_REASON_LABELS: Record<string, string> = {
  no_response: 'Sem resposta',
  no_interest: 'Sem interesse',
  price: 'Preço',
  unavailable: 'Viatura indisponível',
  other: 'Outro',
};
export const INTERACTION_KINDS = ['call', 'email', 'whatsapp', 'visit', 'note'] as const;
export const COMMERCIAL_INTERACTION_KINDS = ['call', 'email', 'whatsapp', 'visit'] as const;
export const INTERACTION_KIND_LABELS: Record<string, string> = {
  incoming_request: 'Pedido recebido',
  call: 'Chamada',
  email: 'Email',
  whatsapp: 'WhatsApp',
  visit: 'Visita',
  note: 'Nota interna',
};
export const INTERACTION_DIRECTIONS = ['inbound', 'outbound', 'internal'] as const;
export const INTERACTION_DIRECTION_LABELS: Record<string, string> = {
  inbound: 'Recebido',
  outbound: 'Efetuado',
  internal: 'Interna',
};
export const INTERACTION_OUTCOMES = ['reached', 'attempted'] as const;
export const INTERACTION_OUTCOME_LABELS: Record<string, string> = {
  reached: 'Contacto efetivo',
  attempted: 'Sem resposta',
};
export const REQUEST_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export const REQUEST_KINDS = ['general', 'vehicle_info', 'trade_in', 'test_drive'] as const;
export const ORIGINS = ['site', 'whatsapp', 'phone', 'email', 'walk_in', 'referral', 'other'] as const;
export const TASK_KINDS = ['follow_up', 'review_trade_in', 'schedule_test_drive', 'other'] as const;
export const TASK_STATUSES = ['open', 'done', 'cancelled'] as const;
export const TEST_DRIVE_STATUSES = ['requested', 'confirmed', 'completed', 'cancelled'] as const;

export const REQUEST_KIND_LABELS: Record<string, string> = {
  general: 'Contacto geral',
  vehicle_info: 'Informação de viatura',
  trade_in: 'Retoma',
  test_drive: 'Test-drive',
};

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: 'Pendente',
  accepted: 'Aceite',
  rejected: 'Rejeitado',
};

export const ORIGIN_LABELS: Record<string, string> = {
  site: 'Site',
  whatsapp: 'WhatsApp',
  phone: 'Telefone',
  email: 'Email',
  walk_in: 'Stand',
  referral: 'Referência',
  other: 'Outro',
};

export const TASK_KIND_LABELS: Record<string, string> = {
  follow_up: 'Seguimento',
  review_trade_in: 'Avaliar retoma',
  schedule_test_drive: 'Agendar test-drive',
  other: 'Outra',
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  open: 'Aberta',
  done: 'Concluída',
  cancelled: 'Cancelada',
};

export const TEST_DRIVE_STATUS_LABELS: Record<string, string> = {
  requested: 'Pedido',
  confirmed: 'Confirmado',
  completed: 'Realizado',
  cancelled: 'Cancelado',
};

export function formatLisbonDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  }).format(date);
}
