#!/usr/bin/env bash
set -euo pipefail

# ──────────────────────────────────────────────────────────
# ezdoc — Offline-first AI documentation assistant
# Installer v1.1.0
# ──────────────────────────────────────────────────────────

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

EZDOC_DIR="$HOME/.local/share/ezdoc"
BIN_DIR="$HOME/.local/bin"
SCRIPT_NAME="ezdoc"

# ──────────────────────────────────────────────────────────
# Banner
# ──────────────────────────────────────────────────────────

echo ""
echo -e "${CYAN}${BOLD}╔══════════════════════════════════════╗${NC}"
echo -e "${CYAN}${BOLD}║         ezdoc v1.1.0 Installer       ║${NC}"
echo -e "${CYAN}${BOLD}║   Offline AI Documentation Assistant ║${NC}"
echo -e "${CYAN}${BOLD}╚══════════════════════════════════════╝${NC}"
echo ""

# ──────────────────────────────────────────────────────────
# 1. Check prerequisites
# ──────────────────────────────────────────────────────────

echo -e "${BOLD}[1/6]${NC} Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo -e "${RED}✗ Node.js is not installed.${NC}"
    echo -e "  Install it via your package manager:"
    echo -e "  ${YELLOW}sudo pacman -S nodejs npm${NC}   (Arch/CachyOS)"
    echo -e "  ${YELLOW}sudo apt install nodejs npm${NC}  (Debian/Ubuntu)"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
    echo -e "${RED}✗ Node.js >= 20 required (found: $(node -v))${NC}"
    exit 1
fi
echo -e "  ${GREEN}✓${NC} Node.js $(node -v)"

if ! command -v npm &> /dev/null; then
    echo -e "${RED}✗ npm is not installed.${NC}"
    exit 1
fi
echo -e "  ${GREEN}✓${NC} npm $(npm -v)"

# ──────────────────────────────────────────────────────────
# 2. Create directories
# ──────────────────────────────────────────────────────────

echo ""
echo -e "${BOLD}[2/6]${NC} Creating directories..."

mkdir -p "$EZDOC_DIR"
mkdir -p "$BIN_DIR"

echo -e "  ${GREEN}✓${NC} $EZDOC_DIR"
echo -e "  ${GREEN}✓${NC} $BIN_DIR"

# ──────────────────────────────────────────────────────────
# 3. Copy project files
# ──────────────────────────────────────────────────────────

echo ""
echo -e "${BOLD}[3/6]${NC} Copying project files..."

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -f "$SCRIPT_DIR/package.json" ]; then
    echo -e "${RED}✗ package.json not found. Run this script from the ezdoc repo root.${NC}"
    exit 1
fi

# Copy everything except node_modules, .git, and test files
# dist/ is included — if missing, we'll build below
rsync -a --exclude='node_modules' --exclude='.git' --exclude='tests' --exclude='.ezdoc' "$SCRIPT_DIR/" "$EZDOC_DIR/" 2>/dev/null || {
    shopt -s extglob
    cp -r "$SCRIPT_DIR"/* "$EZDOC_DIR/" 2>/dev/null || true
}

echo -e "  ${GREEN}✓${NC} Files copied to $EZDOC_DIR"

# Copy version.ezdoc to ~/.ezdoc/ for version tracking
mkdir -p "$HOME/.ezdoc"
cp "$SCRIPT_DIR/version.ezdoc" "$HOME/.ezdoc/version.ezdoc" 2>/dev/null || true

# ──────────────────────────────────────────────────────────
# 4. Install dependencies & build (if needed)
# ──────────────────────────────────────────────────────────

echo ""
echo -e "${BOLD}[4/6]${NC} Installing dependencies..."

cd "$EZDOC_DIR"

# Use --ignore-scripts to prevent prepare from running during install
npm install --omit=dev --ignore-scripts 2>&1 | tail -1

echo ""
echo -e "${BOLD}[5/6]${NC} Building..."

# Check if dist already exists from a pre-build (rsync copied it)
if [ -f "$EZDOC_DIR/dist/index.js" ]; then
    echo -e "  ${GREEN}✓${NC} Already built (using pre-built dist/)"
else
    # Install dev deps temporarily for build
    npm install --include=dev --ignore-scripts 2>&1 | tail -1
    npx tsc 2>&1
    # Add shebang
    node -e "const fs=require('fs');const f='dist/index.js';const c=fs.readFileSync(f,'utf8');fs.writeFileSync(f,'#!/usr/bin/env node\n'+c.replace('#!/usr/bin/env node\n',''))" 2>/dev/null
    # Remove dev deps after build
    npm prune --production 2>&1 | tail -1
fi

echo -e "  ${GREEN}✓${NC} Build complete"

# ──────────────────────────────────────────────────────────
# 6. Create launcher script in PATH
# ──────────────────────────────────────────────────────────

echo ""
echo -e "${BOLD}[6/6]${NC} Creating launcher..."

cat > "$BIN_DIR/$SCRIPT_NAME" << LAUNCHER
#!/usr/bin/env bash
exec node "$EZDOC_DIR/dist/index.js" "\$@"
LAUNCHER

chmod +x "$BIN_DIR/$SCRIPT_NAME"

echo -e "  ${GREEN}✓${NC} $BIN_DIR/$SCRIPT_NAME"

# ──────────────────────────────────────────────────────────
# PATH check
# ──────────────────────────────────────────────────────────

if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
    echo ""
    echo -e "${YELLOW}${BOLD}⚠  $BIN_DIR is not in your PATH${NC}"
    echo ""
    echo -e "  Add this to your ${CYAN}~/.bashrc${NC} or ${CYAN}~/.zshrc${NC}:"
    echo ""
    echo -e "    ${BOLD}export PATH=\"\$HOME/.local/bin:\$PATH\"${NC}"
    echo ""
fi

# ──────────────────────────────────────────────────────────
# Done
# ──────────────────────────────────────────────────────────

echo ""
echo -e "${GREEN}${BOLD}╔══════════════════════════════════════╗${NC}"
echo -e "${GREEN}${BOLD}║       ezdoc installed! 🎉            ║${NC}"
echo -e "${GREEN}${BOLD}╚══════════════════════════════════════╝${NC}"
echo ""
echo -e "  ${BOLD}Next steps:${NC}"
echo -e "  1. Reload your shell: ${CYAN}source ~/.zshrc${NC} (or ~/.bashrc)"
echo -e "  2. Start Ollama:      ${CYAN}ollama serve${NC}"
echo -e "  3. Pull models:       ${CYAN}ollama pull llama3 && ollama pull nomic-embed-text${NC}"
echo -e "  4. Start ChromaDB:    ${CYAN}chroma run --path ~/.chroma-data${NC}"
echo -e "  5. Index your docs:   ${CYAN}ezdoc init --path ~/my-docs${NC}"
echo -e "  6. Ask a question:    ${CYAN}ezdoc ask \"Your question here\"${NC}"
echo ""
