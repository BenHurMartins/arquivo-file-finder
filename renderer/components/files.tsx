import React, { useEffect, useState } from 'react';

interface FilesProps {
  folderPath: string;
}

export default function Files({ folderPath }: FilesProps) {
  const [files, setFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.ipc?.invoke) return;
    if (!folderPath) {
      setFiles([]);
      return;
    }

    const fetchFiles = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await window.ipc.invoke('list-files-recursive', folderPath);
        setFiles(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to list files');
        setFiles([]);
      } finally {
        setLoading(false);
      }
    };

    fetchFiles();
  }, [folderPath]);

  const getRelativePath = (filePath: string) => {
    if (!folderPath) return filePath;
    const normalized = filePath.replace(/\\/g, '/');
    const normalizedFolder = folderPath.replace(/\\/g, '/').replace(/\/$/, '');
    return normalized.startsWith(normalizedFolder + '/')
      ? normalized.slice(normalizedFolder.length + 1)
      : filePath;
  };

  return (
    <div className="flex-1 min-w-0 bg-gray-800 rounded-lg border border-gray-700 overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-gray-700 font-medium text-slate-100">
        {files.length > 0 ? `${files.length} files` : 'Files'}
      </div>

      <div className="flex-1 overflow-auto p-2">
        {loading ? (
          <div className="p-6 text-center text-slate-400 text-sm">Loading files...</div>
        ) : error ? (
          <div className="p-4 text-red-400 text-sm">{error}</div>
        ) : !folderPath ? (
          <div className="p-6 text-center text-slate-500 text-sm">Select a folder to list files</div>
        ) : files.length === 0 ? (
          <div className="p-6 text-center text-slate-500 text-sm">No files in this folder</div>
        ) : (
          <ul className="space-y-1 font-mono text-sm">
            {files.map((filePath) => (
              <li
                key={filePath}
                className="px-3 py-1.5 rounded hover:bg-gray-700 text-slate-300 truncate"
                title={filePath}
              >
                📄 {getRelativePath(filePath)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
