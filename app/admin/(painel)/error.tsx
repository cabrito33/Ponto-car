"use client";
export default function ErrorPanel({ reset }: { reset: () => void }) {
  return (
    <section role="alert">
      <h1>Área temporariamente indisponível</h1>
      <p>Não foi possível consultar os dados.</p>
      <button onClick={reset}>Tentar novamente</button>
    </section>
  );
}
