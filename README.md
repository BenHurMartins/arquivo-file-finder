# Arquivo

A personal document archive for macOS. Index your PDFs and images once, then find any document using plain language — "contract with company X", "payment receipt march 2023", "visa application".

---

## Download — v1.0.0

| Platform | File |
|----------|------|
| macOS Apple Silicon (M1/M2/M3) | [Arquivo-1.0.0-arm64.dmg](https://github.com/BenHurMartins/arquivo-file-finder/releases/download/1.0.0/Arquivo-1.0.0-arm64.dmg) |
| macOS Intel (x64) | [Arquivo-1.0.0.dmg](https://github.com/BenHurMartins/arquivo-file-finder/releases/download/1.0.0/Arquivo-1.0.0.dmg) |

> Not sure which to pick? Click the Apple menu → **About This Mac**. If it says "Apple M1/M2/M3" use arm64. If it says "Intel" use x64.

Full release notes: https://github.com/BenHurMartins/arquivo-file-finder/releases/tag/1.0.0

---

## How it works

Arquivo has two modes accessible via tabs at the top:

### Browse

Navigate your filesystem folder by folder. Select a folder from the left panel to see its contents on the right. Use the favourites panel to pin frequently accessed folders.

### Search Documents

Find documents by their content using full-text search.

1. **Index** — select a folder, click "Index Current Folder". Arquivo will crawl it recursively, extract text from every PDF and image (via OCR), and store everything in a local SQLite database.
2. **Search** — type anything in plain language. Arquivo strips filler words and searches the extracted content using FTS5 with BM25 ranking. Results show a relevance score and a text excerpt from the matching area of the document.

---

## Requirements

- **Node.js** v18 or later
- **Yarn** v1.x (`npm install -g yarn`)
- **macOS** (tested on Apple Silicon)

---

## Running in development

```bash
# 1. Clone or download the project
cd /path/to/arquivo

# 2. Install dependencies
yarn install

# 3. Start the app
yarn dev
```

The app window opens automatically. Dev tools are open by default in development mode.

> **First index**: the first time you index a folder that contains images, Tesseract will download the English and Portuguese language models (~15 MB total). This happens once and is cached.

---

## Building for production

```bash
yarn build
```

The packaged `.app` is output to the `dist/` folder.

---

## Supported file types

| Type                                                | How text is extracted                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `.pdf`                                              | Text layer extracted via PDF.js — works for any PDF with selectable text |
| `.png` `.jpg` `.jpeg` `.gif` `.bmp` `.tiff` `.webp` | OCR via Tesseract.js (Portuguese + English)                              |

> **Scanned PDFs** (image-only, no text layer) are not supported yet. They will be indexed with empty content and won't appear in search results.

---

## Where data is stored

All data stays on your machine. Nothing is sent to any external service.

| What                      | Where                                                |
| ------------------------- | ---------------------------------------------------- |
| Document index (SQLite)   | `~/Library/Application Support/arquivo/doc-index.db` |
| Tesseract language models | `~/Library/Application Support/arquivo/models/`      |

In development mode the folder is `arquivo (development)` instead of `arquivo`.

---

## Re-indexing

Arquivo skips files that haven't changed since the last index (checked via file modification time). To force a full re-index of a file, modify it or delete the database at the path above.

---

## Search tips

You can type in Portuguese or English. Filler words are automatically stripped.

| Query                                  | What Arquivo searches for              |
| -------------------------------------- | -------------------------------------- |
| `contrato Acme 2023`                   | `contrato` OR `Acme` OR `2023`         |
| `onde está meu contrato com a empresa` | `contrato` OR `empresa`                |
| `comprovante pagamento INSS`           | `comprovante` OR `pagamento` OR `INSS` |
| `Canada visa application`              | `Canada` OR `visa` OR `application`    |

Results are ranked by BM25 — documents where the terms appear more frequently and in closer proximity rank higher.

---

## Project structure

```
arquivo/
├── main/
│   ├── background.ts       # Electron main process, IPC handlers
│   ├── indexer.ts          # PDF/image extraction, SQLite indexing, FTS5 search
│   └── preload.ts          # Exposes IPC to renderer
├── renderer/
│   ├── pages/
│   │   └── home.tsx        # Main page with Browse / Search tabs
│   └── components/
│       ├── document-search.tsx   # Search tab UI
│       ├── files.tsx             # File list in Browse tab
│       ├── fav-folders.tsx       # Pinned folders panel
│       ├── folder-navigation.tsx # Up / Home navigation
│       └── folder-list.tsx       # Subfolder list
├── nextron.config.js       # Webpack externals for native modules
└── electron-builder.yml    # Build configuration
```

---

## Tech stack

| Layer          | Technology                                                                      |
| -------------- | ------------------------------------------------------------------------------- |
| App framework  | [Nextron](https://github.com/saltyshiomix/nextron) (Electron + Next.js)         |
| UI             | React + Tailwind CSS                                                            |
| PDF extraction | [PDF.js](https://mozilla.github.io/pdf.js/) (`pdfjs-dist` v3, legacy CJS build) |
| OCR            | [Tesseract.js](https://tesseract.projectnaptha.com/) v7                         |
| Database       | SQLite via `better-sqlite3` with FTS5 full-text search                          |
