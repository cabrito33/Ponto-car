export const COMPARISON_LIMIT = 3;

export function toggleSelection(ids: string[], id: string, limit = Infinity): string[] {
  if (ids.includes(id)) return ids.filter(value => value !== id);
  return ids.length < limit ? [...ids, id] : ids;
}
