import { readFileSync, existsSync } from 'fs';
import { parse } from 'yaml';
import { resolve } from 'path';

const REQUIRED = [
  ['searches'],
  ['llm', 'base_url'],
  ['llm', 'model'],
  ['scoring', 'cv_path'],
];

function get(obj, ...keys) {
  return keys.reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function loadConfig(configPath = './config.yaml') {
  const absPath = resolve(configPath);
  if (!existsSync(absPath)) {
    console.error(`\nConfig file not found: ${absPath}`);
    console.error('Copy config.example.yaml to config.yaml and fill in your settings.\n');
    process.exit(1);
  }

  const raw = readFileSync(absPath, 'utf8');
  const cfg = parse(raw);

  for (const keyPath of REQUIRED) {
    if (get(cfg, ...keyPath) == null) {
      console.error(`\nMissing required config field: ${keyPath.join('.')}`);
      console.error(`Check config.yaml — refer to config.example.yaml for the full schema.\n`);
      process.exit(1);
    }
  }

  if (!Array.isArray(cfg.searches) || cfg.searches.length === 0) {
    console.error('\nconfig.yaml: "searches" must be a non-empty list.\n');
    process.exit(1);
  }

  // API key: env var takes precedence over config file
  if (process.env.LLM_API_KEY) {
    cfg.llm.api_key = process.env.LLM_API_KEY;
  }

  // period → hours
  const PERIOD_HOURS = { day: 24, week: 168, month: 720 };
  const period = (cfg.period || 'day').toLowerCase();
  if (!PERIOD_HOURS[period]) {
    console.error(`\nInvalid period "${period}" in config.yaml. Use: day / week / month\n`);
    process.exit(1);
  }
  cfg.hours = PERIOD_HOURS[period];
  cfg.period = period;

  // Defaults
  cfg.llm.language ??= 'zh';
  cfg.scoring.threshold ??= 70;
  // max_jobs_per_run: if not set, fetch all jobs
  cfg.output ??= {};
  cfg.output.dir ??= './output';
  cfg.output.filename ??= 'jobs-{date}.md';
  cfg.delays ??= {};
  cfg.delays.min_ms ??= 2000;
  cfg.delays.max_ms ??= 5000;
  cfg.title_filter ??= {};
  cfg.title_filter.include ??= [];
  cfg.title_filter.exclude ??= [];

  return cfg;
}
