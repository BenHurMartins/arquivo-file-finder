import React, { useEffect, useState } from 'react';

interface FolderNavigationProps {
  currentPath: string;
  loadDirectory: (path: string) => void;
  filterText: string;
  setFilterText: (text: string) => void;
  setError: (error: string) => void;
}

export default function FolderNavigation({
  currentPath,
  loadDirectory,
  filterText,
  setFilterText,
  setError,
}: FolderNavigationProps) {
  const [homePath, setHomePath] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.ipc?.invoke) return;

    const init = async () => {
      try {
        const homeDir = await window.ipc.invoke('get-home-directory');
        setHomePath(homeDir);
        await loadDirectory(homeDir);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load home directory',
        );
      } finally {
        setLoading(false);
      }
    };

    init();
  }, []);

  const canGoUp = !!currentPath;
  console.log('🚀 ~ FolderNavigation ~ canGoUp:', canGoUp);

  const handleGoUp = async () => {
    if (typeof window === 'undefined' || !window.ipc?.invoke || !currentPath)
      return;
    try {
      const parentPath = await window.ipc.invoke(
        'get-parent-directory',
        currentPath,
      );
      if (parentPath) loadDirectory(parentPath);
    } catch {
      // Ignore errors going up
    }
  };

  return (
    <div className="flex gap-2 mb-4 flex-wrap items-center">
      <button
        onClick={handleGoUp}
        disabled={!canGoUp || loading}
        className="px-4 py-2 rounded-lg bg-slate-600 hover:bg-slate-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
      >
        ↑
      </button>
      {homePath && (
        <button
          onClick={() => loadDirectory(homePath)}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-slate-600 hover:bg-slate-500 disabled:opacity-50 text-sm font-medium transition-colors"
        >
          🏠 Home
        </button>
      )}
      <input
        type="text"
        placeholder="Filter list..."
        value={filterText}
        onChange={(e) => setFilterText(e.target.value)}
        className="flex-1 min-w-[200px] px-4 py-2 rounded-lg bg-gray-800 border border-gray-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent text-sm"
      />
    </div>
  );
}
