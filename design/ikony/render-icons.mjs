// Jednorazowe generowanie ikon aplikacji z ikona.svg / ikona-pelna.svg przez
// Chrome headless; wyniki trafiają do repo. Uruchamiać z katalogu głównego:
//   node design/ikony/render-icons.mjs
// Inna ścieżka do przeglądarki: zmienna środowiskowa CHROME.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME =
  process.env.CHROME ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "google-chrome";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "ikony-"));

function render(svg, size, target) {
  const page = join(tmp, "icon.html");
  const shot = join(tmp, "out.png");
  writeFileSync(
    page,
    `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync(join(here, svg), "utf8")}`
  );
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--default-background-color=00000000",
      `--user-data-dir=${join(tmp, "profil")}`,
      `--window-size=${size},${size}`,
      `--screenshot=${shot}`,
      pathToFileURL(page).href,
    ],
    { stdio: "ignore", timeout: 30_000 }
  );
  copyFileSync(shot, join(root, target));
  console.log(`${target} (${size}×${size})`);
}

// Zaokrąglona z przezroczystymi rogami: Android („any”) i karta przeglądarki.
render("ikona.svg", 192, "public/icons/icon-192.png");
render("ikona.svg", 512, "public/icons/icon-512.png");
render("ikona.svg", 64, "app/icon.png");
// Pełne tło: maskable (system sam przycina kształt) i iOS (bez przezroczystości).
render("ikona-pelna.svg", 512, "public/icons/icon-maskable-512.png");
render("ikona-pelna.svg", 180, "app/apple-icon.png");
