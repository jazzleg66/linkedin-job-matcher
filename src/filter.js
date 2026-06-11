export function buildFilter(titleFilterCfg) {
  const includePatterns = (titleFilterCfg.include || []).map(p => new RegExp(p, 'i'));
  const excludePatterns = (titleFilterCfg.exclude || []).map(p => new RegExp(p, 'i'));

  return function shouldInclude(title) {
    if (!title) return false;
    for (const re of includePatterns) {
      if (re.test(title)) return true;
    }
    for (const re of excludePatterns) {
      if (re.test(title)) return false;
    }
    return true;
  };
}

export function titleFilter(jobs, titleFilterCfg) {
  const shouldInclude = buildFilter(titleFilterCfg);
  return jobs.filter(j => shouldInclude(j.title));
}

export function dedupeByJobId(jobs) {
  const seen = new Set();
  return jobs.filter(j => {
    if (seen.has(j.jobId)) return false;
    seen.add(j.jobId);
    return true;
  });
}
