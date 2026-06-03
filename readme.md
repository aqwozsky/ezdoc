# ezdoc

Offline-first CLI tool to read, search, and query your local documentation using AI — no internet required.

Index your markdown, HTML, and PDF docs, then ask questions in natural language. Everything runs locally via [Ollama](https://ollama.com) + [ChromaDB](https://www.trychroma.com/).

## Prerequisites

- [Ollama](https://ollama.com) running locally (`ollama serve`)
- [ChromaDB](https://www.trychroma.com/) running locally on port 8000
- Node.js >= 20

Pull the required models:

```bash
ollama pull llama3              # or any chat model you prefer
ollama pull nomic-embed-text    # embedding model
```

Start ChromaDB:

```bash
chroma run --path ./chroma-data
# or with uvx:
uvx --from chromadb chroma run --path ./chroma-data --port 8000
```

## Install

### Quick install (recommended)

```bash
git clone https://github.com/aqwozsky/ezdoc.git
cd ezdoc
./install.sh
```

This will:
- Check Node.js >= 20 and npm
- Install dependencies & build
- Install to `~/.local/share/ezdoc`
- Create `ezdoc` command in `~/.local/bin`

If `~/.local/bin` is not in your PATH, add this to your `~/.zshrc` or `~/.bashrc`:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

Then reload: `source ~/.zshrc`

### Install via npm

```bash
npm install -g github:aqwozsky/ezdoc
```

This clones the repo and runs `prepare` to build automatically.

### Manual install

```bash
git clone https://github.com/aqwozsky/ezdoc.git
cd ezdoc
npm install
npm run build
npm link                    # makes `ezdoc` available globally
```

### Post-install setup

```bash
ezdoc install               # creates config directory and default config
```

### Uninstall

```bash
# If installed via install.sh:
rm -rf ~/.local/share/ezdoc ~/.local/bin/ezdoc

# If installed via npm:
npm uninstall -g ezdoc

# Remove user data (index, config, memory):
rm -rf ~/.ezdoc ~/.config/.ezdoc
```

## Quick Start

```bash
# 1. Index your docs
ezdoc init --path ~/my-docs

# 2. Ask a question
ezdoc ask "How do I configure the logging system?"

# 3. Add a single file
ezdoc add ~/my-docs/new-page.md

# 4. Fetch a doc from the web and index it
ezdoc fetch https://example.com/docs/api.md --index

# 5. Ask with a different model
ezdoc ask "Explain the architecture" --model mistral

# 6. Watch a directory for changes
ezdoc watch --path ~/my-docs
```

## Commands

| Command | Description |
|---------|-------------|
| `ezdoc init --path <dir> [--force]` | Index a documentation folder |
| `ezdoc ask <question> [--model <name>]` | Ask a question, optional model override |
| `ezdoc add <file>` | Add a single file to the index |
| `ezdoc fetch <url> [path] [--index]` | Download a doc from URL, optionally index it |
| `ezdoc watch [--path <dir>]` | Watch a directory and auto-index changes |
| `ezdoc update [--check] [--always <bool>]` | Check for or install updates |
| `ezdoc install` | Create config directory and default config |
| `ezdoc index status` | Show collection name, chunk count, docs path |
| `ezdoc index rebuild` | Wipe and re-index from the saved docs path |
| `ezdoc memory list` | Show conversation history |
| `ezdoc memory clear` | Clear all conversation history |
| `ezdoc config` | Show current config |
| `ezdoc config --set key=value` | Update a config value |

## Features

- **Fully offline** — runs entirely on your machine, no data leaves your system
- **RAG pipeline** — embed → retrieve → generate → cite sources
- **Smart answers** — tags each response: `[From docs]`, `[Mixed]`, or `[From knowledge]`
- **Streaming answers** — token-by-token output from Ollama
- **Multi-format** — Markdown, PDF, HTML support
- **Persistent memory** — conversation history saved to disk
- **Model override** — one-shot `--model` flag per query
- **Model validation** — warns if model is not pulled in Ollama
- **Semantic chunking** — sentence-aware with configurable overlap
- **Auto-update checker** — optionally checks for new versions on each run
- **Download docs** — `fetch` command downloads .md/.pdf/.html from URLs
- **Watch mode** — auto-index when files are added or changed
- **Configurable** — 12 settings via `ezdoc config`

## Updates

```bash
# Check if a newer version is available
ezdoc update --check

# Install the latest version (git pull + install.sh)
ezdoc update

# Enable/disable automatic update checks on startup
ezdoc update --always true
ezdoc update --always false
```

Updates are tracked via `version.ezdoc` in the repo. Auto-check runs silently in the background on each command (unless disabled).

## Configuration

```bash
ezdoc config           # show all settings
ezdoc config --set model=mistral
ezdoc config --set chromaDbUrl=http://192.168.1.50:8000
```

| Key | Default | Description |
|-----|---------|-------------|
| `model` | `llama3` | Ollama chat model |
| `embedModel` | `nomic-embed-text` | Ollama embedding model |
| `chunkSize` | `1024` | Max characters per chunk |
| `chunkOverlap` | `200` | Overlap between chunks |
| `embeddingConcurrency` | `2` | Parallel embedding requests |
| `topK` | `8` | Chunks retrieved per query |
| `ChromaDbUrl` | `http://localhost:8000` | ChromaDB server URL |
| `ollamaHost` | `http://localhost:11434` | Ollama server URL |
| `autoCheck` | `true` | Auto-check for updates on startup |
| `memoryPath` | `~/.ezdoc/memory.json` | Conversation history file |
| `docsPath` | set by `init` | Path to indexed docs |

Config file: `~/.ezdoc/config.json`

## Supported File Formats

| Format | Extension |
|--------|-----------|
| Markdown | `.md` |
| PDF | `.pdf` |
| HTML | `.html` |

## How It Works

```
Your docs (.md / .html / .pdf)
        │
        ▼
   Chunking (sentence-aware, overlapping)
        │
        ▼
   Embedding (Ollama + nomic-embed-text)
        │
        ▼
   ChromaDB vector store
        │
        ▼
   Your question → embed → retrieve top-K chunks → LLM generates answer
   ─────────────────────────────────────────────────────────────────────
   Answer tagged: [From docs] | [Mixed] | [From knowledge]
```

- **Chunking**: Sentence-boundary-aware with configurable overlap. Large segments fall back to word-level packing.
- **Retrieval**: Cosine-similarity search over the vector index.
- **Answer tags**: Each response starts with a source tag so you know where the info came from.

## Tech Stack

- TypeScript (strict mode, ESM)
- [Commander.js](https://github.com/tj/commander.js) — CLI framework
- [Ollama JS](https://github.com/ollama/ollama-js) — local LLM + embeddings
- [ChromaDB](https://www.trychroma.com/) — vector database
- [pdfjs-dist](https://github.com/mozilla/pdf.js) — PDF text extraction
- [chalk](https://github.com/chalk/chalk) — terminal colors
- [ora](https://github.com/sindresorhus/ora) — spinners

## License

MIT
