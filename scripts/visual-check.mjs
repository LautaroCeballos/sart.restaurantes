import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

/**
 * Smoke test visual: recorre las rutas principales, guarda capturas en /shots
 * y reporta errores de consola y si el visor 3D cayó al fallback.
 *
 * Uso: npm run dev (o preview) y después `node scripts/visual-check.mjs`.
 * BASE_URL=http://localhost:4322 node scripts/visual-check.mjs
 */

const BASE = process.env.BASE_URL ?? 'http://localhost:4321';
mkdirSync('shots', { recursive: true });

const browser = await chromium.launch();
const errors = [];

async function capture(path, name, options = {}) {
  const page = await browser.newPage({
    viewport: options.viewport ?? { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    isMobile: Boolean(options.mobile),
    hasTouch: Boolean(options.mobile),
  });

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${name}: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`${name}: pageerror ${error.message}`));

  const response = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);

  const state = await page.evaluate(() => {
    const viewer = document.querySelector('[data-hologram]');
    const canvas = viewer?.querySelector('canvas');
    return {
      status: document.title,
      holo: viewer?.dataset.holo ?? null,
      viewer: Boolean(viewer),
      canvasSize: canvas ? `${canvas.clientWidth}x${canvas.clientHeight}` : null,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      canvases: document.querySelectorAll('canvas').length,
    };
  });

  await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
  console.log(
    `${response?.status() ?? '???'}  ${name.padEnd(18)} ${JSON.stringify(state)}`,
  );
  await page.close();
}

await capture('/', 'landing-desktop');
await capture('/casa-mare?m=7', 'menu-desktop');
await capture('/casa-mare/prato/picanha-na-brasa?m=7', 'dish-desktop');
await capture('/casa-mare/mesas', 'mesas-desktop');

const mobile = { viewport: { width: 390, height: 844 }, mobile: true };
await capture('/', 'landing-mobile', mobile);
await capture('/casa-mare?m=7', 'menu-mobile', mobile);
await capture('/casa-mare/prato/moqueca-baiana?m=7', 'dish-mobile', mobile);

console.log('\nErrores de consola:', errors.length ? errors : 'ninguno');
await browser.close();
