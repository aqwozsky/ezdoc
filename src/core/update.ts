import { readFileSync, existsSync } from "node:fs";
import { loadConfig, saveConfig, ezdocVersionFile } from "../utils/config.js";
import chalk from "chalk";

const GITHUB_RAW =
  "https://raw.githubusercontent.com/BarisTheDeveloper/ezdoc/main/version.ezdoc";

// Source version file (bundled with the code)
const BUNDLED_VERSION_FILE = new URL("../../version.ezdoc", import.meta.url)
  .pathname;

// ---------------------------------------------------------------------------
// Read local version — checks ~/.ezdoc/ first, then bundled file
// ---------------------------------------------------------------------------

export function getLocalVersion(): string {
  try {
    if (existsSync(ezdocVersionFile)) {
      return readFileSync(ezdocVersionFile, "utf-8").trim();
    }
  } catch { /* fall through */ }

  try {
    if (existsSync(BUNDLED_VERSION_FILE)) {
      return readFileSync(BUNDLED_VERSION_FILE, "utf-8").trim();
    }
  } catch { /* fall through */ }

  return "0.0.0";
}

// ---------------------------------------------------------------------------
// Fetch remote version from GitHub
// ---------------------------------------------------------------------------

export async function fetchRemoteVersion(): Promise<string | null> {
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 3000);

  try {
    const res = await fetch(GITHUB_RAW, { signal: ctrl.signal });
    if (!res.ok) return null;
    const text = await res.text();
    return text.trim();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// ---------------------------------------------------------------------------
// Compare versions ("1.1.0" vs "1.2.0")
// ---------------------------------------------------------------------------

export function isUpdateAvailable(
  current: string,
  latest: string,
): boolean {
  const [c1 = 0, c2 = 0, c3 = 0] = current.split(".").map(Number);
  const [l1 = 0, l2 = 0, l3 = 0] = latest.split(".").map(Number);
  return (
    l1 > c1 ||
    (l1 === c1 && l2 > c2) ||
    (l1 === c1 && l2 === c2 && l3 > c3)
  );
}

// ---------------------------------------------------------------------------
// Check + notify
// ---------------------------------------------------------------------------

export async function checkForUpdate(): Promise<void> {
  const remote = await fetchRemoteVersion();
  if (!remote) return;

  const local = getLocalVersion();
  if (isUpdateAvailable(local, remote)) {
    console.log(
      chalk.yellow(
        `\n⚠ Update available: ${local} → ${remote}`,
      ),
    );
    console.log(
      chalk.dim(`  Run: ezdoc update`),
    );
    console.log(
      chalk.dim(`  Or disable: ezdoc update --always false\n`),
    );
  }
}

// ---------------------------------------------------------------------------
// Auto-check toggle
// ---------------------------------------------------------------------------

export function setAutoCheck(enabled: boolean): void {
  const config = loadConfig();
  saveConfig({ ...config, autoCheck: enabled });
  console.log(
    chalk.green(
      `✓ Auto-check ${enabled ? "enabled" : "disabled"}`,
    ),
  );
}
