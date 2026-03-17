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

export default function FavFolders({
  loadDirectory,
  currentPath,
}: {
  loadDirectory: (path: string) => void;
  currentPath: string;
}) {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesExpanded, setFavoritesExpanded] = useState(false);

  useEffect(() => {
    setFavorites(loadFavorites());
  }, []);

  useEffect(() => {
    if (favorites.length > 0) {
      loadDirectory(favorites[0]);
    }
  }, [favorites]);

  return (
    <div className="mb-4 bg-gray-800 rounded-lg border border-gray-700 ">
      <button
        onClick={() => setFavoritesExpanded(!favoritesExpanded)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-gray-700 transition-colors"
      >
        <span className="font-medium text-slate-100">
          ★ Favorites ({favorites.length})
        </span>
        <span className="text-slate-400 text-sm">
          {favoritesExpanded ? '▼' : '▶'}
        </span>
      </button>
      {favoritesExpanded && (
        <div className="border-t border-gray-700">
          {favorites.length === 0 ? (
            <div className="px-4 py-3 text-slate-500 text-sm">
              No favorite folders yet. Use the star on a folder to add it.
            </div>
          ) : (
            <ul className="divide-y divide-gray-700">
              {favorites.map((path) => (
                <li key={path}>
                  <button
                    onClick={() => loadDirectory(path)}
                    title={path}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-700 transition-colors text-sm font-mono ${
                      path === currentPath
                        ? 'bg-gray-700 text-amber-400'
                        : 'text-slate-300'
                    }`}
                  >
                    <span>📁</span>
                    <span className="flex-1 min-w-0 truncate">{path}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
