'use client';

import { createContext, useContext, useState } from 'react';
import Link from 'next/link';
import { COMPARISON_LIMIT, toggleSelection } from '@/lib/selection';

type Selection = {
  favorites: string[];
  comparison: string[];
  toggleFavorite: (id: string) => void;
  toggleComparison: (id: string) => void;
  clear: () => void;
};
const SelectionContext = createContext<Selection | null>(null);

export function CarSelectionProvider({ children }: { children: React.ReactNode }) {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [comparison, setComparison] = useState<string[]>([]);
  return <SelectionContext.Provider value={{
    favorites, comparison,
    toggleFavorite: id => setFavorites(ids => toggleSelection(ids, id)),
    toggleComparison: id => setComparison(ids => toggleSelection(ids, id, COMPARISON_LIMIT)),
    clear: () => { setFavorites([]); setComparison([]); },
  }}>{children}</SelectionContext.Provider>;
}

export function useCarSelection() {
  const value = useContext(SelectionContext);
  if (!value) throw new Error('CarSelectionProvider is required');
  return value;
}

export function SelectionLink() {
  const { favorites, comparison } = useCarSelection();
  return <Link href="/selecionadas" className="block py-2 text-sm text-text underline">
    Favoritos ({favorites.length}) · Comparação ({comparison.length}/{COMPARISON_LIMIT})
  </Link>;
}
