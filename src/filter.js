export function extractKeywords(searches) {
  const words = new Set();
  for (const s of searches) {
    const parts = (s.keywords || '').toLowerCase().split(/\s+/);
    for (const w of parts) {
      if (w) words.add(w);
    }
  }
  return [...words];
}

export function titleFilter(jobs, searches) {
  const keywords = extractKeywords(searches);
  const kept = [];
  let skipped = 0;
  for (const job of jobs) {
    if (!job.title) { skipped++; continue; }
    const lower = job.title.toLowerCase();
    if (keywords.some(kw => lower.includes(kw))) {
      kept.push(job);
    } else {
      skipped++;
    }
  }
  console.log(`  Keywords: [${keywords.join(', ')}]`);
  console.log(`  Skipped ${skipped} titles with no keyword match`);
  return kept;
}

export function dedupeByJobId(jobs) {
  const seen = new Set();
  return jobs.filter(j => {
    if (seen.has(j.jobId)) return false;
    seen.add(j.jobId);
    return true;
  });
}
