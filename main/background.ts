import path from 'path';
import fs from 'fs';
import fsPromises from 'fs/promises';

try {
  const envPath = path.resolve(process.cwd(), '.env');
  const envContent = fs.readFileSync(envPath, 'utf-8');
  for (const line of envContent.split('\n')) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) process.env[key] = value;
    }
  }
} catch {
  // .env not found or unreadable, use existing env
}

import { app, ipcMain } from 'electron';
import { indexFolder, searchDocuments, getIndexStats } from './indexer';
import serve from 'electron-serve';
import { createWindow } from './helpers';

// Log uncaught exceptions (e.g. onnxruntime worker thread crashes) without crashing the app
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err.message, err.stack);
});
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});

const isProd = process.env.NODE_ENV === 'production';

if (isProd) {
  serve({ directory: 'app' });
} else {
  app.setPath('userData', `${app.getPath('userData')} (development)`);
}

(async () => {
  await app.whenReady();

  const mainWindow = createWindow('main', {
    width: 1000,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  if (isProd) {
    await mainWindow.loadURL('app://./home');
  } else {
    const port = process.argv[2];
    await mainWindow.loadURL(`http://localhost:${port}/home`);
    mainWindow.webContents.openDevTools();
  }
})();

app.on('window-all-closed', () => {
  app.quit();
});

ipcMain.on('message', async (event, arg) => {
  event.reply('message', `${arg} World!`);
});

// Get user's home directory
ipcMain.handle('get-home-directory', async () => {
  return app.getPath('home');
});

// Get parent directory path
ipcMain.handle('get-parent-directory', async (_event, dirPath: string) => {
  const parent = path.dirname(dirPath);
  return parent === dirPath ? null : parent;
});

// List directory contents (folders and files)
ipcMain.handle(
  'list-directory',
  async (
    _event,
    dirPath: string,
  ): Promise<{ name: string; path: string; isDirectory: boolean }[]> => {
    try {
      const entries = await fsPromises.readdir(dirPath, {
        withFileTypes: true,
      });
      return entries.map((entry) => ({
        name: entry.name,
        path: path.join(dirPath, entry.name),
        isDirectory: entry.isDirectory(),
      }));
    } catch (err) {
      console.error('Error listing directory:', err);
      throw err;
    }
  },
);

const MAX_FILES = 100;

// Recursively list all files in a directory (max 1000)
async function listFilesRecursive(
  dirPath: string,
  results: string[] = [],
): Promise<string[]> {
  if (results.length >= MAX_FILES) return results;

  try {
    const entries = await fsPromises.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= MAX_FILES) break;

      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        await listFilesRecursive(fullPath, results);
      } else {
        results.push(fullPath);
      }
    }
  } catch (err) {
    console.error('Error reading directory:', dirPath, err);
  }
  return results;
}

ipcMain.handle(
  'list-files-recursive',
  async (_event, dirPath: string): Promise<string[]> => {
    try {
      return await listFilesRecursive(dirPath);
    } catch (err) {
      console.error('Error listing files recursively:', err);
      throw err;
    }
  },
);


ipcMain.handle('index-folder', async (event, folderPath: string) => {
  try {
    const result = await indexFolder(folderPath, (progress) => {
      event.sender.send('index-progress', progress);
    });
    return result;
  } catch (err) {
    console.error('Error indexing folder:', err);
    throw err;
  }
});

ipcMain.handle('search-documents', async (_event, query: string, limit?: number) => {
  try {
    return await searchDocuments(query, limit);
  } catch (err) {
    console.error('Error searching documents:', err);
    throw err;
  }
});

ipcMain.handle('get-index-stats', async () => {
  return getIndexStats();
});
