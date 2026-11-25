export const publications = {
  draft: "Rascunho",
  published: "Publicado",
  archived: "Arquivado",
};
export const states = ["Disponível", "Reservado", "Vendido"];
export const publicationLabel = (v: string) =>
  publications[v as keyof typeof publications] ?? v;
export const changes = {
  INSERT: "Criação",
  UPDATE: "Alteração",
  DELETE: "Eliminação",
};
export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const money = (v: number) =>
  v.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
export const date = (v: string) =>
  new Date(v).toLocaleString("pt-PT", { timeZone: "Europe/Lisbon" });
export type Params = Record<string, string | undefined>;
export function pageOf(v?: string) {
  return /^\d{1,6}$/.test(v || "") ? Math.max(1, Number(v)) : 1;
}
