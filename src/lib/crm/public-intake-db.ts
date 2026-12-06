import 'server-only';
import { createHmac } from 'node:crypto';
import { Pool } from 'pg';
import type { IntakeRequest } from './public-intake';

const role = 'crm_public_intake';
const loopback = new Set(['localhost', '127.0.0.1']);

export function intakeConfig() {
  const env = process.env;
  const vercel = env.VERCEL === '1';
  const test = !vercel && env.PONTOCAR_EPHEMERAL_TEST === '1';
  const site = URL.parse(env.CRM_PUBLIC_INTAKE_ORIGIN ?? '');
  const database = URL.parse(env.CRM_PUBLIC_INTAKE_DB_URL ?? '');
  const secret = env.CRM_PUBLIC_INTAKE_HMAC_KEY;
  if (!site || !database || !secret || !/^[0-9a-f]{64}$/i.test(secret) || site.origin !== env.CRM_PUBLIC_INTAKE_ORIGIN ||
      database.protocol !== 'postgresql:' || database.pathname !== '/postgres' || !database.password ||
      database.search || database.hash) return null;

  const user = decodeURIComponent(database.username);
  if (test) {
    if (site.protocol !== 'http:' || !loopback.has(site.hostname) || !loopback.has(database.hostname) ||
        !database.port || user !== role + '.pooler-dev' || !env.CRM_PUBLIC_INTAKE_DB_CA) return null;
  } else if (!vercel || site.protocol !== 'https:' ||
      !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(database.hostname) || database.port !== '6543' ||
      !new RegExp('^' + role + '\\.[a-z0-9]{20}$').test(user)) return null;

  return {
    site,
    secret: new Uint8Array(Buffer.from(secret, 'hex')),
    connection: {
      user,
      password: decodeURIComponent(database.password),
      host: database.hostname,
      port: Number(database.port),
      database: 'postgres',
      ssl: { rejectUnauthorized: true, ca: env.CRM_PUBLIC_INTAKE_DB_CA },
    },
  };
}

export function isPublicIntakeEnabled(): boolean {
  return (
    process.env.CATALOG_MODE === 'supabase' &&
    process.env.CRM_PUBLIC_INTAKE_ENABLED === 'true' &&
    intakeConfig() !== null
  );
}

type IntakeConfig = NonNullable<ReturnType<typeof intakeConfig>>;
type SubmissionResult = { outcome: 'received' | 'conflict' | 'invalid_vehicle' | 'limited' | 'unavailable'; retry_after: number | null };
let pool: Pool | undefined;

export async function submitIntake(config: IntakeConfig, key: string, network: string, request: IntakeRequest) {
  if (!pool) {
    pool = new Pool({
      ...config.connection,
      max: 1,
      connectionTimeoutMillis: 2500,
      query_timeout: 4500,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
    });
    pool.on('error', () => {
      // pg discards the idle connection. Errors may contain driver or SQL details.
    });
  }
  const hmac = (purpose: string, value: string) =>
    createHmac('sha256', config.secret).update('crm-intake/v1/' + purpose + '\0' + value).digest();
  const email = request.email?.toLowerCase() ?? null;
  const result = await pool.query<SubmissionResult>(
    'select outcome, retry_after from crm_intake.submit($1::jsonb,$2::bytea,$3::bytea,$4::bytea,$5::bytea,$6::bytea)',
    [
      JSON.stringify(request),
      hmac('key', key.toLowerCase()),
      hmac('payload', JSON.stringify({ ...request, email })),
      hmac('network', network),
      email ? hmac('email', email) : null,
      request.phone ? hmac('phone', request.phone) : null,
    ],
  );
  return result.rows[0];
}
