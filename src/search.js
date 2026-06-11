export async function searchJobs(page, cfg) {
  const jobs = [];
  const seconds = cfg.hours * 3600;
  const seenLinks = new Set();
  let sessionDead = false;

  for (const search of cfg.searches) {
    if (sessionDead) break;

    let url = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(search.keywords)}&location=${encodeURIComponent(search.location)}&f_TPR=r${seconds}`;
    if (search.remote) url += '&f_WT=2';

    console.log(`  Searching "${search.keywords}" in ${search.location}${search.remote ? ' (remote)' : ''}...`);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(2500);

      const currentUrl = page.url();
      if (currentUrl.includes('/login') || currentUrl.includes('/authwall') || currentUrl.includes('/checkpoint')) {
        console.log('  LinkedIn session expired. Run: node index.js --setup');
        sessionDead = true;
        break;
      }

      try {
        await page.waitForSelector('a[href*="/jobs/view/"], [class*="job-card"]', { timeout: 10000 });
      } catch {
        console.log('  Selector wait timed out, continuing...');
      }
      await page.evaluate(() => window.scrollBy(0, 800));
      await page.waitForTimeout(2000);

      const extracted = await page.evaluate(() => {
        const results = [];
        const seen = new Set();
        const jobLinks = document.querySelectorAll('a[href*="/jobs/view/"]');

        jobLinks.forEach(link => {
          const href = link.href?.split('?')[0];
          if (!href || seen.has(href)) return;
          seen.add(href);

          const card = link.closest('li') || link.closest('[class*="job-card"]') || link.parentElement;

          const title = link.textContent?.trim()
            || card?.querySelector('[class*="title"]')?.textContent?.trim();

          const company = card?.querySelector('[class*="company-name"], [class*="subtitle"]')?.textContent?.trim();
          const location = card?.querySelector('[class*="location"], [class*="caption"], [class*="metadata"]')?.textContent?.trim();

          const timeEl = card?.querySelector('time');
          const posted = timeEl?.getAttribute('datetime') || timeEl?.textContent?.trim() || '';

          if (title) results.push({ title, company: company || '', location: location || '', link: link.href, posted });
        });

        return results;
      });

      let added = 0;
      for (const job of extracted) {
        const linkClean = job.link.split('?')[0];
        if (seenLinks.has(linkClean)) continue;

        // Extract numeric jobId from URL
        const idMatch = linkClean.match(/\/jobs\/view\/(\d+)/);
        if (!idMatch) continue;
        const jobId = idMatch[1];

        // Drop jobs where remote was requested but location doesn't say Remote
        if (search.remote && !/\(remote\)/i.test(job.location)) continue;

        seenLinks.add(linkClean);
        jobs.push({ ...job, link: linkClean, jobId, source: 'LinkedIn' });
        added++;
      }

      console.log(`  Extracted ${extracted.length} cards, added ${added} new`);
    } catch (err) {
      console.log(`  Error (${search.location}): ${err.message}`);
    }

    await page.waitForTimeout(2000);
  }

  return jobs;
}
