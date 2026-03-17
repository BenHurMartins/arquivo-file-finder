import React from 'react';
import { DirectoryEntry } from '../types';

interface FolderListProps {
  loadDirectory: (path: string) => void;
  entries: DirectoryEntry[];
  loading: boolean;
  error: string | null;
  filterText: string;
}

export default function FolderList({
  loadDirectory,
  entries,
  loading,
  error,
  filterText,
}: FolderListProps) {
  const handleFolderClick = (entry: DirectoryEntry) => {
    if (entry.isDirectory) {
      loadDirectory(entry.path);
    }
  };
  return (
    <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-y-auto max-h-[60vh]">
      {loading ? (
        <div className="p-8 text-center text-slate-400">Loading...</div>
      ) : entries.length === 0 && !error ? (
        <div className="p-8 text-center text-slate-400">
          This folder is empty
        </div>
      ) : (
        (() => {
          const filtered = entries.filter(
            (entry) =>
              !filterText.trim() ||
              entry.name
                .toLowerCase()
                .includes(filterText.trim().toLowerCase()),
          );
          return filtered.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              No matches for &quot;{filterText}&quot;
            </div>
          ) : (
            <ul className="divide-y divide-gray-700">
              {filtered
                .sort((a, b) => {
                  // Folders first, then alphabetically
                  if (a.isDirectory !== b.isDirectory) {
                    return a.isDirectory ? -1 : 1;
                  }
                  return a.name.localeCompare(b.name, undefined, {
                    sensitivity: 'base',
                  });
                })
                .map((entry) => (
                  <li key={entry.path}>
                    <button
                      onClick={() => handleFolderClick(entry)}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-700 transition-colors ${
                        entry.isDirectory
                          ? 'cursor-pointer'
                          : 'cursor-default opacity-60'
                      }`}
                      disabled={!entry.isDirectory}
                    >
                      <span className="text-xl" role="img" aria-hidden>
                        {entry.isDirectory ? '📁' : '📄'}
                      </span>
                      <span className="font-medium text-slate-100">
                        {entry.name}
                      </span>
                      {!entry.isDirectory && (
                        <span className="text-xs text-slate-500">(file)</span>
                      )}
                    </button>
                  </li>
                ))}
            </ul>
          );
        })()
      )}
    </div>
  );
}
