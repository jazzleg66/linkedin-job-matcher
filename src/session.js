import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const SESSIONS_DIR = './sessions';
const LOGIN_URL = 'https://www.linkedin.com/login';

function isLoggedIn(url) {
  return url.startsWith('https://www.linkedin.com')
    && !url.includes('/login')
    && !url.includes('/checkpoint')
    && !url.includes('/authwall')
    && !url.includes('/flagship-web/login');
}

export async function setupSession() {
  if (!existsSync(SESSIONS_DIR)) mkdirSync(SESSIONS_DIR, { recursive: true });

  console.log('\nOpening LinkedIn login page...');
  console.log('Log in manually in the browser window.');
  console.log('Session will be saved automatically once login is detected (5 min timeout).\n');

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch {
    // some redirects throw; continue
  }
  await page.waitForTimeout(3000);
  console.log(`  Opened: ${page.url()}`);
  console.log('\nWaiting for login (5 min max)...\n');

  const deadline = Date.now() + 300000;
  let loggedIn = false;

  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    const url = page.url();
    console.log(`  URL: ${url}`);
    if (isLoggedIn(url)) { loggedIn = true; break; }
  }

  if (!loggedIn) {
    console.log('Timed out waiting for login. Run setup again when ready.');
    await browser.close();
    return;
  }

  await page.waitForTimeout(1500);
  console.log('\nLogin detected!');

  const sessionPath = join(SESSIONS_DIR, 'linkedin.json');
  await context.storageState({ path: sessionPath });
  console.log(`Session saved: ${sessionPath}`);

  await browser.close();
}

// Convert Cookie-Editor JSON export → Playwright storageState
export function importCookies(cookieFile) {
  if (!existsSync(SESSIONS_DIR)) mkdirSync(SESSIONS_DIR, { recursive: true });

  if (!existsSync(cookieFile)) {
    console.error(`File not found: ${cookieFile}`);
    process.exit(1);
  }

  const raw = JSON.parse(readFileSync(cookieFile, 'utf8'));
  const cookieArray = Array.isArray(raw) ? raw : (raw.cookies || []);

  const sameSiteMap = { no_restriction: 'None', lax: 'Lax', strict: 'Strict' };

  const cookies = cookieArray.map(c => ({
    name: c.name,
    value: c.value,
    domain: c.domain,
    path: c.path || '/',
    expires: c.expirationDate || c.expires || -1,
    httpOnly: c.httpOnly || false,
    secure: c.secure || false,
    sameSite: sameSiteMap[c.sameSite?.toLowerCase()] || 'Lax',
  }));

  const sessionPath = join(SESSIONS_DIR, 'linkedin.json');
  writeFileSync(sessionPath, JSON.stringify({ cookies, origins: [] }, null, 2));
  console.log(`Imported ${cookies.length} cookies → ${sessionPath}`);
}
