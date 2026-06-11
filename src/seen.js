import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

const SEEN_PATH = './data/seen.json';
const RETENTION_DAYS = 30;

function load() {
  if (!existsSync(SEEN_PATH)) return {};
  try {
    return JSON.parse(readFileSync(SEEN_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function prune(cache) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  return Object.fromEntries(
    Object.entries(cache).filter(([, v]) => v.firstSeen >= cutoffStr)
  );
}

export function filterSeen(jobs) {
  const cache = prune(load());
  const newJobs = jobs.filter(j => !cache[j.jobId]);
  const skipped = jobs.length - newJobs.length;
  return { newJobs, skipped, cache };
}

export function updateSeen(cache, scoredJobs) {
  const today = new Date().toISOString().slice(0, 10);

  for (const job of scoredJobs) {
    cache[job.jobId] = {
      firstSeen: today,
      title: job.title,
      score: job.score ?? null,
    };
  }

  const dir = dirname(SEEN_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(SEEN_PATH, JSON.stringify(cache, null, 2));
}
