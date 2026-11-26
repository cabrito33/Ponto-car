import { states, publications, uuid } from "./admin-ui";
export const groups = {
  Identificação: ["marca", "modelo", "versao", "ano", "mes"],
  "Características técnicas": [
    "combustivel",
    "caixa",
    "potencia",
    "cilindrada",
    "emissoes",
    "km",
    "cor",
    "segmento",
    "portas",
    "lugares",
  ],
  "Informação comercial": [
    "preco",
    "preco_anterior",
    "estado",
    "garantia_meses",
    "historico_manutencao",
    "iva_dedutivel",
    "livro_revisoes",
    "destaque",
  ],
  Descrição: ["descricao"],
};
export const labels: Record<string, string> = {
  marca: "Marca",
  modelo: "Modelo",
  versao: "Versão",
  ano: "Ano",
  mes: "Mês",
  combustivel: "Combustível",
  caixa: "Caixa de velocidades",
  potencia: "Potência (cv)",
  cilindrada: "Cilindrada (cc)",
  emissoes: "Emissões (g/km)",
  km: "Quilometragem",
  cor: "Cor",
  segmento: "Segmento",
  portas: "Portas",
  lugares: "Lugares",
  preco: "Preço (€)",
  preco_anterior: "Preço anterior (€)",
  estado: "Estado comercial",
  garantia_meses: "Garantia (meses)",
  historico_manutencao: "Histórico de manutenção",
  iva_dedutivel: "IVA dedutível",
  livro_revisoes: "Livro de revisões",
  destaque: "Em destaque",
  descricao: "Descrição",
  publication: "Publicação",
};
export const options: Record<string, string[]> = {
  estado: states,
  caixa: ["Manual", "Automática"],
  combustivel: ["Gasolina", "Diesel", "Híbrido", "Elétrico", "GPL"],
};
export const limits: Record<string, [number, number]> = {
  ano: [1886, 2200],
  mes: [1, 12],
  portas: [1, 32767],
  lugares: [1, 32767],
  km: [0, 2147483647],
  potencia: [1, 2147483647],
  cilindrada: [0, 2147483647],
  emissoes: [0, 2147483647],
  garantia_meses: [0, 32767],
  preco: [0, 9999999999.99],
  preco_anterior: [0, 9999999999.99],
};
export const flags = ["iva_dedutivel", "destaque", "livro_revisoes"];
export const optional = [
  "versao",
  "potencia",
  "cilindrada",
  "emissoes",
  "garantia_meses",
  "historico_manutencao",
  "preco_anterior",
  "descricao",
];
export function parseVehicle(form: FormData) {
  const id = String(form.get("id")),
    revision = String(form.get("revision") ?? ""),
    publication = String(form.get("publication") ?? "draft");
  if (
    !uuid.test(id) ||
    (revision && (!/^[1-9][0-9]*$/.test(revision) || !Number.isSafeInteger(Number(revision)))) ||
    !Object.hasOwn(publications, publication) ||
    (!revision && publication !== "draft")
  )
    throw Error("Identificação ou publicação inválida.");
  const fields: Record<string, string | number | boolean | null> = {
    publication,
  };
  for (const key of Object.values(groups).flat()) {
    const value = String(form.get(key) ?? "").trim();
    if (flags.includes(key)) {
      fields[key] = value === "on";
      continue;
    }
    if (!value && !optional.includes(key))
      throw Error("Preencha o campo " + labels[key] + ".");
    if (limits[key]) {
      if (!value) {
        fields[key] = null;
        continue;
      }
      const [min, max] = limits[key],
        n = Number(value);
      if (
        !(key.startsWith("preco") ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(
          value,
        ) ||
        !Number.isFinite(n) ||
        n < min ||
        n > max
      )
        throw Error("Valor inválido em " + labels[key] + ".");
      fields[key] = n;
    } else {
      if (
        value.length >
          (["descricao", "historico_manutencao"].includes(key) ? 5000 : 160) ||
        (options[key] && !options[key].includes(value))
      )
        throw Error("Valor inválido em " + labels[key] + ".");
      fields[key] = key === "historico_manutencao" && !value ? null : value;
    }
  }
  fields.slug =
    (String(fields.marca) + "-" + String(fields.modelo))
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 100)
      .replace(/-$/, "") || "viatura";
  fields.slug += "-" + id;
  const equipment = [
    ...new Set(
      [
        ...form.getAll("existing").map(String),
        ...String(form.get("equipment") ?? "").split("\n"),
      ]
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
  if (equipment.length > 100 || equipment.some((v) => v.length > 100))
    throw Error("Verifique a lista de equipamentos.");
  return { target: id, revision, fields, equipment };
}
