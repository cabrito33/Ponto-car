import 'server-only';
import type { PostgrestError } from '@supabase/supabase-js';
import type { CrmClient } from './queries';
import {
  COMMERCIAL_INTERACTION_KINDS,
  INTERACTION_KINDS,
  INTERACTION_OUTCOMES,
  LOSS_REASONS,
  ORIGINS,
  TASK_KINDS,
} from './labels';

export function isCrmId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export class CrmCommandError extends Error {
  constructor(public readonly code: string, public readonly status: number) {
    super(code);
  }
}

function invalid(): never {
  throw new CrmCommandError('invalid', 400);
}

function id(value: unknown): string {
  return isCrmId(value) ? value : invalid();
}

function nullableId(value: unknown) {
  return value === null ? sqlText(null) : id(value);
}

// Generated RPC args omit PostgreSQL's support for explicitly nullable text/UUID.
function sqlText(value: string | null): string {
  return value as string;
}

function flag(value: unknown): boolean {
  return typeof value === 'boolean' ? value : invalid();
}

function origin(value: unknown): string {
  return ORIGINS.find(item => item === value) ?? invalid();
}

function revision(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : invalid();
}

function boundedText(value: unknown, limit: number): string {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f\u007f]/.test(value)) invalid();
  return value.trim();
}

function multilineText(value: unknown, limit: number): string {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) invalid();
  return value.trim();
}

function oneOf<T extends readonly string[]>(value: unknown, allowed: T): T[number] {
  return (allowed as readonly string[]).includes(value as string) ? (value as T[number]) : invalid();
}

function isoTimestamp(value: unknown): string {
  if (typeof value !== 'string' || value.length > 64 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    invalid();
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) invalid();
  return new Date(ms).toISOString();
}

function channels(body: Record<string, unknown>) {
  const email = boundedText(body.email, 254);
  const phone = boundedText(body.phone, 32).replace(/[ ().-]/g, '').replace(/^00/, '+');
  if ((!email && !phone) || (email && !/^[^@\s]+@[^@\s]+$/.test(email)) ||
      (phone && !/^(?:\+|00)[1-9]\d{1,14}$/.test(phone.replace(/[\s().-]/g, '')))) invalid();
  return { p_email: sqlText(email || null), p_phone: sqlText(phone || null) };
}

function contact(body: Record<string, unknown>) {
  const name = boundedText(body.name, 120);
  if (!name) invalid();
  return { ...channels(body), p_name: name, p_allow_shared: flag(body.allowShared) };
}

function owner(value: unknown, actor: string) {
  return value === 'self' ? actor : nullableId(value);
}

function unwrap<T>(result: { data: T; error: PostgrestError | null; status: number }): T {
  const error = result.error;
  if (!error) return result.data;
  if (error.code === '42501' || result.status === 401 || result.status === 403) {
    throw new CrmCommandError('forbidden', 403);
  }
  switch (error.code) {
    case '40001': throw new CrmCommandError('revision', 409);
    case '23505': {
      // The current RPCs share a SQLSTATE for collisions and business duplicates.
      const codes: Record<string, string> = {
        'CRM contact candidate requires an explicit decision': 'shared',
        'CRM open equivalent opportunity requires explicit confirmation': 'equivalent',
      };
      throw new CrmCommandError(codes[error.message] ?? 'operation_conflict', 409);
    }
    case '23P01': throw new CrmCommandError('schedule_conflict', 409);
    case '55000': {
      const codes: Record<string, string> = {
        'CRM conservation hold': 'hold',
        'CRM vehicle is unavailable': 'vehicle_unavailable',
        'CRM test-drive is not yet realizable': 'not_realizable',
      };
      throw new CrmCommandError(codes[error.message] ?? 'unavailable', 409);
    }
    case 'P0002':
    case '23503': throw new CrmCommandError('unavailable', 409);
    case '22023':
    case '23514': {
      const codes: Record<string, string> = {
        'CRM effective contact interaction required': 'effective_contact_required',
        'CRM test-drive requires a future time': 'future_time_required',
        'CRM assignee must be an active administrator': 'assignee_unavailable',
      };
      throw new CrmCommandError(codes[error.message] ?? 'invalid', 400);
    }
    default: throw new CrmCommandError('retry', 503);
  }
}

export async function findCrmCandidates(client: CrmClient, body: Record<string, unknown>) {
  return unwrap(await client.rpc('crm_find_contacts', channels(body)));
}

export async function runCrmCommand(client: CrmClient, actor: string, body: Record<string, unknown>) {
  switch (body.action) {
    case 'find':
      return findCrmCandidates(client, body);
    case 'create_contact':
      return unwrap(await client.rpc('crm_create_manual', {
        ...contact(body), p_operation_id: id(body.operation), p_origin: origin(body.origin),
        p_vehicle_id: nullableId(body.vehicle),
      }));
    case 'edit_contact':
      return unwrap(await client.rpc('crm_edit_contact', {
        ...contact(body), p_contact_id: id(body.contact), p_expected_revision: revision(body.revision),
      }));
    case 'create_opportunity':
      return unwrap(await client.rpc('crm_create_opportunity', {
        p_contact_id: id(body.contact), p_operation_id: id(body.operation), p_origin: origin(body.origin),
        p_vehicle_id: nullableId(body.vehicle), p_owner_id: owner(body.owner, actor),
        p_allow_equivalent: flag(body.allowEquivalent),
      }));
    case 'edit_opportunity':
      return unwrap(await client.rpc('crm_edit_opportunity', {
        p_opportunity_id: id(body.opportunity), p_expected_revision: revision(body.revision),
        p_vehicle_id: nullableId(body.vehicle), p_owner_id: owner(body.owner, actor),
      }));
    case 'accept_request':
      return unwrap(await client.rpc('crm_accept_request', {
        p_request_id: id(body.request), p_contact_id: nullableId(body.contact),
        p_opportunity_id: nullableId(body.opportunity), p_allow_shared: flag(body.allowShared),
      }));
    case 'reject_request':
      if (body.confirmed !== true) invalid();
      return unwrap(await client.rpc('crm_reject_request', { p_request_id: id(body.request) }));
    case 'transition_opportunity': {
      const stage = oneOf(body.stage, ['contacted', 'negotiating', 'proposal', 'won', 'lost'] as const);
      const lossReason = stage === 'lost' ? oneOf(body.lossReason, LOSS_REASONS) : (body.lossReason == null ? null : invalid());
      const confirmWon = flag(body.confirmWon);
      if (confirmWon !== (stage === 'won')) invalid();
      return unwrap(await client.rpc('crm_transition_opportunity', {
        p_opportunity_id: id(body.opportunity),
        p_expected_revision: revision(body.revision),
        p_stage: stage,
        p_loss_reason: sqlText(lossReason),
        p_confirm_won: confirmWon,
      }));
    }
    case 'record_interaction': {
      const kind = oneOf(body.kind, INTERACTION_KINDS);
      const text = multilineText(body.body ?? '', 2000);
      let direction: string;
      let outcome: string | null;
      if (kind === 'note') {
        if (body.direction !== 'internal' || body.outcome != null || !text) invalid();
        direction = 'internal';
        outcome = null;
      } else {
        oneOf(kind, COMMERCIAL_INTERACTION_KINDS);
        direction = oneOf(body.direction, ['inbound', 'outbound'] as const);
        outcome = oneOf(body.outcome, INTERACTION_OUTCOMES);
      }
      return unwrap(await client.rpc('crm_record_interaction', {
        p_operation_id: id(body.operation),
        p_opportunity_id: id(body.opportunity),
        p_expected_revision: revision(body.revision),
        p_kind: kind,
        p_direction: direction,
        p_outcome: sqlText(outcome),
        p_body: sqlText(text || null),
        p_occurred_at: isoTimestamp(body.occurredAt),
      }));
    }
    case 'create_task': {
      const title = boundedText(body.title, 120);
      if (!title) invalid();
      if (body.assignee === null) invalid();
      return unwrap(await client.rpc('crm_create_task', {
        p_operation_id: id(body.operation),
        p_opportunity_id: id(body.opportunity),
        p_expected_revision: revision(body.revision),
        p_kind: oneOf(body.kind, TASK_KINDS),
        p_title: title,
        p_due_at: isoTimestamp(body.dueAt),
        p_assignee_id: owner(body.assignee, actor),
      }));
    }
    case 'edit_task': {
      const title = boundedText(body.title, 120);
      if (!title) invalid();
      if (body.assignee === null) invalid();
      return unwrap(await client.rpc('crm_edit_task', {
        p_task_id: id(body.task),
        p_expected_revision: revision(body.revision),
        p_title: title,
        p_due_at: isoTimestamp(body.dueAt),
        p_assignee_id: owner(body.assignee, actor),
      }));
    }
    case 'resolve_task': {
      if (body.confirmed !== true) invalid();
      return unwrap(await client.rpc('crm_resolve_task', {
        p_task_id: id(body.task),
        p_expected_revision: revision(body.revision),
        p_status: oneOf(body.status, ['done', 'cancelled'] as const),
      }));
    }
    case 'update_test_drive': {
      const status = oneOf(body.status, ['confirmed', 'completed', 'cancelled'] as const);
      const scheduledAt = status === 'confirmed'
        ? isoTimestamp(body.scheduledAt)
        : (body.scheduledAt == null ? null : invalid());
      return unwrap(await client.rpc('crm_update_test_drive', {
        p_request_id: id(body.request),
        p_expected_revision: revision(body.revision),
        p_status: status,
        p_scheduled_at: sqlText(scheduledAt),
      }));
    }
    default: return invalid();
  }
}
