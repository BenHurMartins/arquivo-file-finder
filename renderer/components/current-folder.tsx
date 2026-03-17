import React, { useEffect, useState } from 'react';

const FAVORITES_KEY = 'doc-org-favorite-folders';

function loadFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = localStorage.getItem(FAVORITES_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export default function CurrentFolder({
  currentPath,
}: {
  currentPath: string;
}) {
  const [favorites, setFavorites] = useState<string[]>([]);

  useEffect(() => {
    setFavorites(loadFavorites());
  }, []);

  const isFavorite = currentPath && favorites.includes(currentPath);

  const toggleFavorite = () => {
    if (!currentPath) return;
    const next = isFavorite
      ? favorites.filter((p) => p !== currentPath)
      : [...favorites, currentPath];
    setFavorites(next);
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  };

  return (
    <div className="mb-4 p-3 bg-gray-800 rounded-lg font-mono text-sm text-slate-300 break-all flex items-center justify-between gap-3">
      <span className="flex-1 min-w-0 break-all">
        {currentPath || 'Loading...'}
      </span>
      {currentPath && (
        <button
          onClick={toggleFavorite}
          title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          className={`flex-shrink-0 p-1 rounded hover:bg-gray-700 transition-colors text-lg ${
            isFavorite ? 'text-amber-400' : 'text-slate-400'
          }`}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          {isFavorite ? '★' : '☆'}
        </button>
      )}
    </div>
  );
}
