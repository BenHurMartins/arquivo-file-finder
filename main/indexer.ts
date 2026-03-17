import path from 'path';
import fs from 'fs';
import fsPromises from 'fs/promises';
import Database from 'better-sqlite3';
import { app } from 'electron';

const SUPPORTED_IMAGE_EXTS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.bmp',
  '.tiff',
  '.tif',
  '.webp',
];
const SUPPORTED_PDF_EXT = '.pdf';
const SUPPORTED_EXTS = [SUPPORTED_PDF_EXT, ...SUPPORTED_IMAGE_EXTS];

// Lazy-loaded heavy modules
let pdfjsLib: typeof import('pdfjs-dist') | null = null;
let tesseractWorker: {
  recognize: (p: string) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<void>;
} | null = null;

// ─── Database ────────────────────────────────────────────────────────────────

function getDbPath(): string {
  return path.join(app.getPath('userData'), 'doc-index.db');
}

function openDb(): Database.Database {
  const db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      path      TEXT UNIQUE NOT NULL,
      name      TEXT NOT NULL,
      folder    TEXT,
      content   TEXT,
      file_type TEXT,
      file_size INTEGER,
      file_mtime INTEGER,
      indexed_at TEXT NOT NULL
    );
    CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
      name, content,
      content='documents',
      content_rowid='id',
      tokenize='unicode61'
    );
  `);
  return db;
}

// ─── Text extraction ──────────────────────────────────────────────────────────

async function loadPdfJs() {
  if (!pdfjsLib) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');
    pdfjsLib!.GlobalWorkerOptions.workerSrc = '';
  }
  return pdfjsLib!;
}

async function extractTextFromPdf(filePath: string): Promise<string> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(fs.readFileSync(filePath));
  const doc = await pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const textContent = await page.getTextContent();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pages.push(
      textContent.items
        .map((item: any) => ('str' in item ? item.str : ''))
        .join(' '),
    );
  }
  return pages.join('\n');
}

async function getOrCreateTesseractWorker() {
  if (!tesseractWorker) {
    const { createWorker } = await import('tesseract.js');
    tesseractWorker = await createWorker('por+eng');
  }
  return tesseractWorker;
}

async function extractTextFromImage(filePath: string): Promise<string> {
  const worker = await getOrCreateTesseractWorker();
  const { data } = await worker.recognize(filePath);
  return data.text ?? '';
}

export async function terminateTesseract() {
  if (tesseractWorker) {
    await tesseractWorker.terminate();
    tesseractWorker = null;
  }
}

// ─── Indexing ─────────────────────────────────────────────────────────────────

export type IndexProgress = {
  current: number;
  total: number;
  fileName: string;
  status: 'extracting' | 'done' | 'error';
  errorMessage?: string;
};

export type IndexResult = {
  total: number;
  indexed: number;
  skipped: number;
  errors: number;
};

async function findSupportedFiles(dirPath: string): Promise<string[]> {
  const results: string[] = [];
  async function walk(dir: string) {
    let entries: fs.Dirent[];
    try {
      entries = await fsPromises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (
        SUPPORTED_EXTS.includes(path.extname(entry.name).toLowerCase())
      ) {
        results.push(fullPath);
      }
    }
  }
  await walk(dirPath);
  return results;
}

export async function indexFolder(
  folderPath: string,
  onProgress: (progress: IndexProgress) => void,
): Promise<IndexResult> {
  const files = await findSupportedFiles(folderPath);
  const db = openDb();

  // Migration: add file_mtime if missing
  try {
    db.exec('ALTER TABLE documents ADD COLUMN file_mtime INTEGER');
  } catch {
    /* already exists */
  }

  const existingStmt = db.prepare(
    'SELECT id, file_mtime FROM documents WHERE path = ?',
  );

  // FTS sync helpers
  const ftsInsert = db.prepare(`
    INSERT INTO documents_fts(rowid, name, content) VALUES (?, ?, ?)
  `);
  const ftsDelete = db.prepare(`
    INSERT INTO documents_fts(documents_fts, rowid, name, content) VALUES ('delete', ?, ?, ?)
  `);

  let indexed = 0;
  let skipped = 0;
  let errors = 0;

  for (let i = 0; i < files.length; i++) {
    const filePath = files[i];
    const fileName = path.basename(filePath);
    const folder = path.dirname(filePath);
    const stats = fs.statSync(filePath);
    const mtime = stats.mtimeMs;

    // Skip unchanged files
    const existing = existingStmt.get(filePath) as
      | { id: number; file_mtime: number | null }
      | undefined;
    if (existing && existing.file_mtime === mtime) {
      skipped++;
      onProgress({
        current: i + 1,
        total: files.length,
        fileName,
        status: 'done',
      });
      continue;
    }

    onProgress({
      current: i + 1,
      total: files.length,
      fileName,
      status: 'extracting',
    });

    let content = '';
    const ext = path.extname(filePath).toLowerCase();
    try {
      if (ext === SUPPORTED_PDF_EXT) {
        content = await extractTextFromPdf(filePath);
      } else if (SUPPORTED_IMAGE_EXTS.includes(ext)) {
        content = await extractTextFromImage(filePath);
      }
    } catch (err) {
      console.error(
        `[indexer] extraction failed — ${fileName}:`,
        err instanceof Error ? err.message : err,
      );
      errors++;
      onProgress({
        current: i + 1,
        total: files.length,
        fileName,
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    try {
      // If re-indexing, remove old FTS entry first
      if (existing) {
        const old = db
          .prepare('SELECT name, content FROM documents WHERE id = ?')
          .get(existing.id) as { name: string; content: string } | undefined;
        if (old) ftsDelete.run(existing.id, old.name, old.content ?? '');
      }

      const result = db
        .prepare(
          `
        INSERT OR REPLACE INTO documents (path, name, folder, content, file_type, file_size, file_mtime, indexed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
        )
        .run(
          filePath,
          fileName,
          folder,
          content,
          ext,
          stats.size,
          mtime,
          new Date().toISOString(),
        );

      const docId = result.lastInsertRowid as number;
      ftsInsert.run(docId, fileName, content ?? '');

      indexed++;
      onProgress({
        current: i + 1,
        total: files.length,
        fileName,
        status: 'done',
      });
    } catch (err) {
      console.error(
        `[indexer] DB error — ${fileName}:`,
        err instanceof Error ? err.message : err,
      );
      errors++;
      onProgress({
        current: i + 1,
        total: files.length,
        fileName,
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }

  db.close();
  await terminateTesseract();
  return { total: files.length, indexed, skipped, errors };
}

// ─── Search ───────────────────────────────────────────────────────────────────

// Strip common stopwords so FTS5 gets meaningful terms
const STOPWORDS = new Set([
  // English
  'where', 'is', 'my', 'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for',
  'and', 'or', 'with', 'from', 'find', 'show', 'get', 'can', 'i', 'me', 'have',
  'has', 'was', 'are', 'be', 'been', 'that', 'this', 'it', 'do', 'did', 'about',
  // Portuguese
  'onde', 'esta', 'meu', 'minha', 'meus', 'minhas', 'o', 'os', 'as',
  'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos',
  'nas', 'ao', 'aos', 'pelo', 'pela', 'pelos', 'pelas', 'em', 'por',
  'para', 'com', 'sem', 'sob', 'sobre', 'que', 'se', 'nao', 'sim', 'mais', 'mas',
  'como', 'quando', 'qual', 'quais', 'quanto', 'quem', 'seu', 'sua', 'seus', 'suas',
  'ele', 'ela', 'eles', 'elas', 'eu', 'tu', 'voce', 'nos', 'voces',
  'lhe', 'foi', 'ser', 'ter', 'tem', 'tinha', 'ver', 'buscar',
  'encontrar', 'mostrar', 'preciso', 'quero', 'tenho',
]);

function buildFtsQuery(naturalQuery: string): string {
  const terms = naturalQuery
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

  console.log('🚀 ~ buildFtsQuery ~ terms:', terms);
  if (terms.length === 0) return naturalQuery;
  // FTS5 OR query — any term matching scores higher via BM25
  return terms.join(' OR ');
}

function extractExcerpt(content: string, query: string, maxLen = 300): string {
  if (!content) return '';
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const lower = content.toLowerCase();
  let bestIdx = 0;
  let bestScore = 0;
  for (let i = 0; i < content.length - 100; i += 50) {
    const chunk = lower.substring(i, i + 200);
    const score = words.filter((w) => chunk.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  const start = Math.max(0, bestIdx - 20);
  const raw = content
    .substring(start, start + maxLen)
    .replace(/\s+/g, ' ')
    .trim();
  return start > 0 ? `…${raw}…` : `${raw}…`;
}

export type SearchResult = {
  path: string;
  name: string;
  folder: string;
  score: number;
  excerpt: string;
  fileType: string;
  fileSize: number;
  indexedAt: string;
};

export async function searchDocuments(
  query: string,
  limit = 15,
): Promise<SearchResult[]> {
  const db = openDb();
  const ftsQuery = buildFtsQuery(query);

  try {
    const rows = db
      .prepare(
        `
      SELECT d.path, d.name, d.folder, d.content, d.file_type, d.file_size, d.indexed_at,
             bm25(documents_fts) AS rank
      FROM documents_fts
      JOIN documents d ON d.id = documents_fts.rowid
      WHERE documents_fts MATCH ?
      ORDER BY rank
      LIMIT ?
    `,
      )
      .all(ftsQuery, limit) as Array<{
      path: string;
      name: string;
      folder: string;
      content: string;
      file_type: string;
      file_size: number;
      indexed_at: string;
      rank: number;
    }>;

    return rows.map((row) => ({
      path: row.path,
      name: row.name,
      folder: row.folder ?? '',
      // BM25 returns negative values — invert and normalise to 0-1 for display
      score: Math.min(1, Math.abs(row.rank) / 10),
      excerpt: extractExcerpt(row.content, query),
      fileType: row.file_type,
      fileSize: row.file_size,
      indexedAt: row.indexed_at,
    }));
  } catch (err) {
    console.error(
      '[search] FTS query failed:',
      err instanceof Error ? err.message : err,
    );
    return [];
  } finally {
    db.close();
  }
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export type IndexStats = {
  totalDocs: number;
  lastIndexed: string | null;
  byType: Record<string, number>;
};

export async function getIndexStats(): Promise<IndexStats> {
  try {
    const db = openDb();
    const row = db
      .prepare(
        'SELECT COUNT(*) as count, MAX(indexed_at) as last FROM documents',
      )
      .get() as { count: number; last: string | null };
    const typeRows = db
      .prepare(
        'SELECT file_type, COUNT(*) as count FROM documents GROUP BY file_type',
      )
      .all() as Array<{ file_type: string; count: number }>;
    db.close();
    const byType: Record<string, number> = {};
    for (const r of typeRows) byType[r.file_type] = r.count;
    return { totalDocs: row.count, lastIndexed: row.last, byType };
  } catch {
    return { totalDocs: 0, lastIndexed: null, byType: {} };
  }
}
