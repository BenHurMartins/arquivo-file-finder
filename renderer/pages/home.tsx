import React, { useState } from 'react';
import Head from 'next/head';
import FavFolders from '../components/fav-folders';
import CurrentFolder from '../components/current-folder';
import { DirectoryEntry } from '../types';
import FolderNavigation from '../components/folder-navigation';
import FolderList from '../components/folder-list';
import Files from '../components/files';
import DocumentSearch from '../components/document-search';

type Tab = 'browse' | 'search';

export default function HomePage() {
  const [currentPath, setCurrentPath] = useState<string>('');
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterText, setFilterText] = useState<string>('');
  const [activeTab, setActiveTab] = useState<Tab>('browse');
  console.log('🚀 ~ HomePage ~ activeTab:', activeTab);

  const loadDirectory = async (path: string) => {
    if (typeof window === 'undefined' || !window.ipc?.invoke) return;

    setLoading(true);
    setError(null);
    try {
      const result = await window.ipc.invoke('list-directory', path);
      setEntries(result);
      setCurrentPath(path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load directory');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <React.Fragment>
      <Head>
        <title>Arquivo</title>
      </Head>
      <div className="min-h-screen bg-gray-900 text-white p-6">
        <div className="w-full pt-10">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-slate-100">Doc Org</h1>
            <div className="flex gap-1 bg-gray-800 rounded-lg p-1 border border-gray-700">
              <button
                onClick={() => setActiveTab('browse')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'browse'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Browse
              </button>
              <button
                onClick={() => setActiveTab('search')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'search'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Search Documents
              </button>
            </div>
          </div>

          <div className="flex gap-4 max-h-[calc(100vh-160px)] overflow-hidden">
            {/* Left nav — always visible for folder selection */}
            <nav className="flex flex-col gap-4 max-w-md flex-shrink-0 overflow-y-auto">
              <FavFolders
                loadDirectory={loadDirectory}
                currentPath={currentPath}
              />
              <CurrentFolder currentPath={currentPath} />
              <FolderNavigation
                {...{
                  loadDirectory,
                  filterText,
                  setFilterText,
                  setError,
                  currentPath,
                }}
              />
              {error && (
                <div className="mb-4 p-4 bg-red-900/50 border border-red-700 rounded-lg text-red-200">
                  {error}
                </div>
              )}
              <FolderList
                {...{ loadDirectory, entries, loading, error, filterText }}
              />
            </nav>

            {/* Right panel — changes based on active tab */}
            {activeTab === 'browse' ? (
              <Files folderPath={currentPath} />
            ) : (
              <DocumentSearch currentFolderPath={currentPath} />
            )}
          </div>
        </div>
      </div>
    </React.Fragment>
  );
}
