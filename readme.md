# EZDOC

> Offline-first CLI tool to read, search, and query your local documentation using AI — no internet required.

```bash
ezdoc ask "How do I create an enum in TypeScript?"
```

---

## What is EZDOC?

EZDOC is a command-line tool that lets you interact with your locally stored documentation using a local AI model. Point it at your docs folder, ask questions in plain language, and get answers — completely offline.

It uses a local LLM (via Ollama) to understand your questions and search through your documents to find the most relevant answers. Think of it as a personal AI assistant that only knows what you've given it.

---

## Features

- **Fully offline** — runs entirely on your machine, no data leaves your system
- **Local AI** — powered by Ollama, supports models like `llama3`, `mistral`, `deepseek-coder`
- **Persistent memory** — conversation history is saved to disk, so context carries across sessions
- **Multi-format support** — indexes Markdown (`.md`), PDF, and HTML files
- **Fast semantic search** — uses vector embeddings to find relevant docs, not just keyword matching
- **Simple CLI** — just type and ask, no complex setup per query
- **Optional API mode** — can be extended to use a remote API instead of Ollama _(coming soon)_

---

## Installation

> Requires [Node.js](https://nodejs.org) v18+ and [Ollama](https://ollama.ai) installed locally.

```bash
npm install -g ezdoc
```

Pull the required Ollama models:

```bash
ollama pull llama3
ollama pull nomic-embed-text
```

---

## Quick Start

**1. Initialize EZDOC in your docs folder:**

```bash
ezdoc init --path ./my-docs
```

This will index all `.md`, `.pdf`, and `.html` files in the folder. For large documentation sets (50–100GB), this may take a while — run it once and it persists.

**2. Ask a question:**

```bash
ezdoc ask "How do I create an enum in TypeScript?"
```

**3. Ask a follow-up (memory is persistent):**

```bash
ezdoc ask "Can I use const enums instead?"
```

EZDOC remembers your previous questions and answers across sessions.

---

## CLI Commands

| Command                   | Description                                |
| ------------------------- | ------------------------------------------ |
| `ezdoc init --path <dir>` | Index a documentation folder               |
| `ezdoc ask "<question>"`  | Ask a question                             |
| `ezdoc memory list`       | View saved conversation history            |
| `ezdoc memory clear`      | Clear all conversation history             |
| `ezdoc index status`      | Show index info (file count, last updated) |
| `ezdoc index rebuild`     | Rebuild the document index from scratch    |
| `ezdoc config`            | View or edit configuration                 |

---

## How It Works

```
Your Question
     │
     ▼
[Embedding Model]  ──→  Vector similarity search
                               │
                               ▼
                     [Most relevant doc chunks]
                               │
                               ▼
               [Local LLM] + [Conversation Memory]
                               │
                               ▼
                           Answer
```

1. When you run `ezdoc init`, all documents are split into chunks and converted to vector embeddings stored locally (via ChromaDB).
2. When you ask a question, it's embedded the same way and matched against your doc chunks.
3. The top matching chunks are passed to your local LLM as context.
4. The LLM generates an answer grounded in your documentation.
5. The conversation is saved to disk for future context.

---

## Configuration

EZDOC stores its config at `~/.ezdoc/config.json`.

```json
{
  "model": "llama3",
  "embedModel": "nomic-embed-text",
  "chunkSize": 1024,
  "topK": 8,
  "memoryPath": "~/.ezdoc/memory.json",
  "indexPath": "~/.ezdoc/index",
  "apiMode": false
}
```

| Key          | Description                              | Default                |
| ------------ | ---------------------------------------- | ---------------------- |
| `model`      | Ollama model to use for answers          | `llama3`               |
| `embedModel` | Ollama model for embeddings              | `nomic-embed-text`     |
| `chunkSize`  | Token size per document chunk            | `1024`                 |
| `topK`       | Number of doc chunks retrieved per query | `8`                    |
| `memoryPath` | Where conversation history is saved      | `~/.ezdoc/memory.json` |
| `apiMode`    | Use remote API instead of Ollama         | `false`                |

---

## Supported File Formats

| Format   | Extension |
| -------- | --------- |
| Markdown | `.md`     |
| PDF      | `.pdf`    |
| HTML     | `.html`   |

More formats coming soon.

---

## Memory

EZDOC saves conversation history persistently at `~/.ezdoc/memory.json`. This means:

- Follow-up questions carry context from previous sessions
- You can pick up where you left off days later
- Clear it anytime with `ezdoc memory clear`

---

## Tech Stack

| Layer            | Technology                        |
| ---------------- | --------------------------------- |
| Language         | TypeScript                        |
| CLI Framework    | _(TBD — e.g. Commander.js / Ink)_ |
| Local LLM        | Ollama                            |
| Vector Database  | ChromaDB                          |
| Embedding Model  | nomic-embed-text                  |
| Document Parsing | custom parsers per format         |

---

## Roadmap

- [x] Core `ask` command with RAG pipeline
- [x] Persistent memory (file-based)
- [x] Markdown, PDF, HTML support
- [ ] Interactive TUI mode
- [ ] `ezdoc chat` — multi-turn conversation mode
- [ ] Remote API support (OpenAI-compatible)
- [ ] Plugin system for custom document parsers
- [ ] Watch mode — auto-reindex when files change

---

## License

MIT
