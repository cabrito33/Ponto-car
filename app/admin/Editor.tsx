"use client";
import { useState, useRef, useEffect } from "react";
import { save } from "./save";
import {
  groups,
  labels,
  options,
  limits,
  flags,
  optional,
} from "@/lib/vehicle-form";
import { publications, publicationLabel } from "@/lib/admin-ui";
import type { Tables } from "@/lib/supabase/database.types";
export function Editor({
  id,
  vehicle,
  features,
  selected,
}: {
  id: string;
  vehicle?: Tables<"vehicles">;
  features: string[];
  selected: string[];
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <form
      method="post"
      onSubmit={async (e) => {
        e.preventDefault();
        if (saving.current) return;
        const el = e.currentTarget.elements.namedItem(
          "publication",
        ) as HTMLSelectElement | null;
        const state = new FormData(e.currentTarget).get("estado");
        if (
          vehicle &&
          (el?.value !== vehicle.publication || state !== vehicle.estado) &&
          !window.confirm(
            "Confirmar os estados " +
              String(state) +
              " e " +
              publicationLabel(el?.value ?? vehicle.publication) +
              "?",
          )
        )
          return;
        const form = new FormData(e.currentTarget);
        saving.current = true;
        setPending(true);
        try {
          const result = await save(form);
          if (result.id) {
            window.location.assign(
              "/admin/viaturas/" + result.id + "/editar?guardado=1",
            );
            return;
          }
          setError(result.error || "Não foi possível guardar.");
        } catch {
          setError("Não foi possível guardar. Verifique a ligação.");
        }
        saving.current = false;
        setPending(false);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={vehicle?.updated_at ?? ""} />
      {Object.entries(groups).map(([group, keys]) => (
        <fieldset key={group}>
          <legend>{group}</legend>
          <div className="admin-grid">
            {keys.map((k) => {
              const value = vehicle?.[k as keyof typeof vehicle];
              const props = {
                name: k,
                defaultValue: String(value ?? ""),
                required: !optional.includes(k),
              };
              return (
                <label key={k}>
                  {labels[k]}
                  {flags.includes(k) ? (
                    <input
                      type="checkbox"
                      name={k}
                      defaultChecked={value === true}
                    />
                  ) : options[k] ? (
                    <select
                      {...props}
                      defaultValue={String(value ?? options[k][0])}
                    >
                      {options[k].map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : limits[k] ? (
                    <input
                      {...props}
                      type="number"
                      min={limits[k][0]}
                      max={limits[k][1]}
                      step={k.startsWith("preco") ? "0.01" : 1}
                    />
                  ) : ["descricao", "historico_manutencao"].includes(k) ? (
                    <textarea {...props} maxLength={5000} />
                  ) : (
                    <input {...props} maxLength={160} />
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <fieldset>
        <legend>Equipamento</legend>
        <div className="admin-grid">
          {[...new Set([...selected, ...features])].map((f) => (
            <label key={f}>
              <input
                type="checkbox"
                name="existing"
                value={f}
                defaultChecked={selected.includes(f)}
              />
              {f}
            </label>
          ))}
        </div>
        <label>
          Novos equipamentos, um por linha
          <textarea name="equipment" maxLength={10100} />
        </label>
      </fieldset>
      {vehicle && (
        <fieldset>
          <legend>Publicação</legend>
          <p>Endereço · /stock/{vehicle.slug}</p>
          <label>
            Estado de publicação
            <select name="publication" defaultValue={vehicle.publication}>
              {Object.entries(publications)
                .filter(
                  ([k]) =>
                    vehicle.publication !== "archived" || k !== "published",
                )
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </label>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="message">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || !ready}>
        {pending
          ? "A guardar…"
          : vehicle
            ? "Guardar alterações"
            : "Guardar rascunho"}
      </button>
    </form>
  );
}
