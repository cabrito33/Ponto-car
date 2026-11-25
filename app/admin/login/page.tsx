import { supabaseConfig } from "@/lib/supabase/config";
import { login } from "../actions";

export const dynamic = "force-dynamic";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  let enabled = false;
  try {
    if (process.env.CATALOG_MODE === "supabase") {
      supabaseConfig();
      enabled = true;
    }
  } catch {
    /* configuration unavailable */
  }
  const { erro } = await searchParams;
  return (
    <section className="container mx-auto max-w-md px-6 py-24 space-y-6">
      <h1 className="text-3xl font-display font-bold">Acesso administrativo</h1>
      {enabled ? (
        <form action={login} className="space-y-4">
          {erro && (
            <p role="alert">
              Não foi possível iniciar uma sessão administrativa.
            </p>
          )}
          <label className="block">
            Email
            <input
              className="block w-full rounded bg-bg-2 p-3"
              name="email"
              type="email"
              autoComplete="username"
              required
            />
          </label>
          <label className="block">
            Palavra-passe
            <input
              className="block w-full rounded bg-bg-2 p-3"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button className="rounded bg-brand px-4 py-3 text-white">
            Entrar
          </button>
        </form>
      ) : (
        <p>A autenticação administrativa está desativada neste ambiente.</p>
      )}
    </section>
  );
}
