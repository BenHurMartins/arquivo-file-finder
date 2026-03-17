import React, { useEffect, useState, useCallback } from 'react';

interface SearchResult {
  path: string;
  name: string;
  folder: string;
  score: number;
  excerpt: string;
  fileType: string;
  fileSize: number;
  indexedAt: string;
}

interface IndexProgress {
  current: number;
  total: number;
  fileName: string;
  status: 'extracting' | 'done' | 'error';
  errorMessage?: string;
}

interface IndexStats {
  totalDocs: number;
  lastIndexed: string | null;
  byType: Record<string, number>;
}

interface DocumentSearchProps {
  currentFolderPath: string;
}

function fileIcon(fileType: string): string {
  if (fileType === '.pdf') return '📄';
  if (['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif', '.webp'].includes(fileType))
    return '🖼️';
  return '📁';
}

function scoreBar(score: number) {
  const pct = Math.round(score * 100);
  const color =
    pct >= 70 ? 'bg-green-500' : pct >= 45 ? 'bg-yellow-500' : 'bg-slate-500';
  return (
    <div className="flex items-center gap-2 mt-1">
      <div className="flex-1 bg-gray-700 rounded-full h-1.5">
        <div className={`${color} h-1.5 rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-slate-400 w-10 text-right">{pct}%</span>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentSearch({ currentFolderPath }: DocumentSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [indexing, setIndexing] = useState(false);
  const [indexProgress, setIndexProgress] = useState<IndexProgress | null>(null);
  const [indexResult, setIndexResult] = useState<{ indexed: number; skipped: number; errors: number } | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);

  const [stats, setStats] = useState<IndexStats | null>(null);

  const loadStats = useCallback(async () => {
    if (typeof window === 'undefined' || !window.ipc?.invoke) return;
    try {
      const s = await window.ipc.invoke('get-index-stats');
      setStats(s as IndexStats);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Listen to indexing progress events
  useEffect(() => {
    if (typeof window === 'undefined' || !window.ipc?.on) return;
    const unsubscribe = window.ipc.on('index-progress', (...args: unknown[]) => {
      const progress = args[0] as IndexProgress;
      setIndexProgress(progress);
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const handleIndex = async () => {
    if (!currentFolderPath) return;
    setIndexing(true);
    setIndexError(null);
    setIndexResult(null);
    setIndexProgress(null);
    try {
      const result = (await window.ipc.invoke('index-folder', currentFolderPath)) as {
        total: number;
        indexed: number;
        skipped: number;
        errors: number;
      };
      setIndexResult({ indexed: result.indexed, skipped: result.skipped, errors: result.errors });
      await loadStats();
    } catch (err) {
      setIndexError(err instanceof Error ? err.message : 'Indexing failed');
    } finally {
      setIndexing(false);
      setIndexProgress(null);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = (await window.ipc.invoke('search-documents', query.trim(), 15)) as SearchResult[];
      setResults(res);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  const progressPercent =
    indexProgress && indexProgress.total > 0
      ? Math.round((indexProgress.current / indexProgress.total) * 100)
      : 0;

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-4 overflow-hidden">
      {/* Index panel */}
      <div className="bg-gray-800 rounded-lg border border-gray-700 p-4 flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-slate-100 text-sm">Document Index</h2>
          {stats && (
            <span className="text-xs text-slate-400">
              {stats.totalDocs} doc{stats.totalDocs !== 1 ? 's' : ''} indexed
              {stats.byType &&
                ' · ' +
                  Object.entries(stats.byType)
                    .map(([t, n]) => `${n} ${t}`)
                    .join(', ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleIndex}
            disabled={indexing || !currentFolderPath}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
          >
            {indexing ? 'Indexing…' : 'Index Current Folder'}
          </button>
          {!currentFolderPath && (
            <span className="text-xs text-slate-500">Select a folder first</span>
          )}
          {currentFolderPath && !indexing && (
            <span className="text-xs text-slate-400 truncate">{currentFolderPath}</span>
          )}
        </div>

        {indexing && indexProgress && (
          <div className="mt-3">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span className="truncate max-w-xs">
                {indexProgress.status === 'extracting' && `Extracting: ${indexProgress.fileName}`}
                {indexProgress.status === 'done' && `Done: ${indexProgress.fileName}`}
                {indexProgress.status === 'error' && `Error: ${indexProgress.fileName}`}
              </span>
              <span>
                {indexProgress.current}/{indexProgress.total}
              </span>
            </div>
            <div className="bg-gray-700 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {indexResult && !indexing && (
          <p className="mt-2 text-xs text-green-400">
            Indexed {indexResult.indexed} file{indexResult.indexed !== 1 ? 's' : ''}
            {indexResult.skipped > 0 && (
              <span className="text-slate-400"> · {indexResult.skipped} skipped (unchanged)</span>
            )}
            {indexResult.errors > 0 && (
              <span className="text-yellow-400"> · {indexResult.errors} error{indexResult.errors !== 1 ? 's' : ''}</span>
            )}
          </p>
        )}
        {indexError && <p className="mt-2 text-xs text-red-400">{indexError}</p>}
      </div>

      {/* Search panel */}
      <div className="bg-gray-800 rounded-lg border border-gray-700 flex flex-col overflow-hidden flex-1">
        <form onSubmit={handleSearch} className="p-4 border-b border-gray-700 flex gap-2 flex-shrink-0">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='e.g. "contract with Acme" or "tax invoice 2024"'
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-gray-700 border border-gray-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
          >
            {searching ? '…' : 'Search'}
          </button>
        </form>

        {searchError && (
          <div className="px-4 py-2 text-red-400 text-xs border-b border-gray-700 flex-shrink-0">
            {searchError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2">
          {!results.length && !searching && (
            <div className="p-6 text-center text-slate-500 text-sm">
              {stats?.totalDocs === 0
                ? 'Index a folder first, then search across your documents.'
                : 'Type a natural language query to find documents by content.'}
            </div>
          )}

          {results.length > 0 && (
            <ul className="space-y-2">
              {results.map((r) => (
                <li
                  key={r.path}
                  className="p-3 rounded-lg bg-gray-750 border border-gray-700 hover:border-gray-600 transition-colors"
                  title={r.path}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="mr-2">{fileIcon(r.fileType)}</span>
                      <span className="font-medium text-slate-100 text-sm">{r.name}</span>
                      <span className="ml-2 text-xs text-slate-500">{formatBytes(r.fileSize)}</span>
                    </div>
                    <span className="text-xs text-slate-500 flex-shrink-0">{r.fileType}</span>
                  </div>
                  {scoreBar(r.score)}
                  {r.excerpt && (
                    <p className="mt-2 text-xs text-slate-400 line-clamp-3 leading-relaxed">
                      {r.excerpt}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-600 truncate">{r.path}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
