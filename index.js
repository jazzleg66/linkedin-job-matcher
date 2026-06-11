import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

import { loadConfig } from './src/config.js';
import { setupSession, importCookies } from './src/session.js';
import { searchJobs } from './src/search.js';
import { titleFilter, dedupeByJobId } from './src/filter.js';
import { filterSeen, updateSeen } from './src/seen.js';
import { fetchDetails } from './src/details.js';
import { scoreJobs } from './src/score.js';
import { generateMarkdown, saveOutput, printSummary } from './src/output.js';

const SESSION_PATH = './sessions/linkedin.json';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    setup: false,
    importCookies: null,
    dryRun: false,
    limit: null,
    configPath: './config.yaml',
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--setup') opts.setup = true;
    else if (args[i] === '--import-cookies') opts.importCookies = args[++i];
    else if (args[i] === '--dry-run') opts.dryRun = true;
    else if (args[i] === '--limit') opts.limit = parseInt(args[++i]);
    else if (args[i] === '--config') opts.configPath = args[++i];
  }

  return opts;
}

async function main() {
  const opts = parseArgs();

  // --- Setup mode ---
  if (opts.setup) {
    await setupSession();
    return;
  }

  // --- Cookie import mode ---
  if (opts.importCookies) {
    importCookies(opts.importCookies);
    return;
  }

  // --- Main pipeline ---
  const cfg = loadConfig(opts.configPath);

  // Load CV
  const cvPath = resolve(cfg.scoring.cv_path);
  if (!existsSync(cvPath)) {
    console.error(`\nCV file not found: ${cvPath}`);
    console.error('Set scoring.cv_path in config.yaml to point at your CV (markdown format).\n');
    process.exit(1);
  }
  const cv = readFileSync(cvPath, 'utf8');

  if (!existsSync(SESSION_PATH)) {
    console.error('\nNo LinkedIn session found. Run first:');
    console.error('  node index.js --setup\n');
    process.exit(1);
  }

  if (!cfg.llm.api_key && !opts.dryRun) {
    console.error('\nLLM API key not set. Either:');
    console.error('  - Add api_key to config.yaml under llm:');
    console.error('  - Or set env var: LLM_API_KEY=your_key\n');
    console.error('To skip scoring (test mode): add --dry-run\n');
    process.exit(1);
  }

  console.log(`\nLinkedIn Job Matcher — ${cfg.hours}h window | ${cfg.searches.length} searches`);
  if (opts.dryRun) console.log('  [DRY RUN — LLM scoring skipped]');

  const browser = await chromium.launch({ headless: false });
  let allJobs = [];

  try {
    const context = await browser.newContext({
      storageState: SESSION_PATH,
      userAgent: USER_AGENT,
    });
    const page = await context.newPage();

    // Stage 1: Search
    console.log('\n[1/4] Searching LinkedIn...');
    const rawJobs = await searchJobs(page, cfg);
    const deduped = dedupeByJobId(rawJobs);
    console.log(`  Total: ${deduped.length} unique jobs from ${cfg.searches.length} searches`);

    // Stage 2a: Title filter
    console.log('\n[2/4] Filtering by title...');
    const filtered = titleFilter(deduped, cfg.title_filter);
    console.log(`  Kept: ${filtered.length} / ${deduped.length} after title filter`);

    // Stage 2b: Seen filter
    const { newJobs, skipped, cache } = filterSeen(filtered);
    console.log(`  New:  ${newJobs.length} (skipped ${skipped} already seen)`);

    const stats = {
      searches: cfg.searches.length,
      scraped: deduped.length,
      afterTitleFilter: filtered.length,
      newJobs: newJobs.length,
      scored: 0,
    };

    // Stage 3: Fetch JDs
    console.log('\n[3/4] Fetching job descriptions...');
    const limit = opts.limit ?? cfg.scoring.max_jobs_per_run;
    const withJds = await fetchDetails(newJobs, page, context, cfg, limit);

    // Stage 4: LLM scoring
    let scoredJobs = withJds;
    if (!opts.dryRun) {
      console.log('\n[4/4] Scoring with LLM...');
      scoredJobs = await scoreJobs(withJds, cv, cfg);
    } else {
      scoredJobs = withJds.map(j => ({ ...j, score: null, reasons: [], concerns: [], scoreError: 'dry_run' }));
    }

    stats.scored = scoredJobs.filter(j => j.score != null).length;
    allJobs = scoredJobs;

    // Update seen cache
    updateSeen(cache, scoredJobs);

    // Output
    const matched = scoredJobs.filter(j => j.score != null && j.score >= cfg.scoring.threshold).length;
    const { md, date } = generateMarkdown(scoredJobs, stats, cfg);
    const filepath = saveOutput(md, date, cfg);

    printSummary(stats, matched);
    console.log(`\nSaved: ${filepath}`);
    if (matched > 0) {
      console.log(`\n${matched} job(s) matched threshold (≥${cfg.scoring.threshold}). Open the file to review and apply.\n`);
    } else {
      console.log('\nNo jobs matched the threshold today.\n');
    }
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error('\nFatal error:', err.message);
  process.exit(1);
});
