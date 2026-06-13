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

          // Extract clean location — avoid mixing in status badges and time text
          let location = '';
          if (card) {
            const locEl = card.querySelector(
              '[class*="job-card-container__metadata-wrapper"] li,' +
              '[class*="job-card-container__metadata-item"],' +
              '[class*="artdeco-entity-lockup__caption"] li,' +
              '[class*="job-card__location"],' +
              '[class*="location"]'
            );
            if (locEl) location = locEl.textContent?.trim() || '';

            // If location still empty or too long (contains garbage), scan all small text nodes
            if (!location || location.length > 120) {
              const spans = card.querySelectorAll('span, li');
              for (const el of spans) {
                const t = el.textContent?.trim() || '';
                // Location-like: has comma or "Remote" or city name, short
                if (t.length > 2 && t.length < 80 && !el.querySelector('a') &&
                    (t.includes(',') || /remote/i.test(t) || /china|hong kong|shanghai|beijing|worldwide/i.test(t))) {
                  location = t;
                  break;
                }
              }
            }
          }

          // Detect remote from any element in the card
          let isRemote = /\(remote\)/i.test(location);
          if (!isRemote && card) {
            isRemote = /\(remote\)/i.test(card.textContent || '');
          }

          const timeEl = card?.querySelector('time');
          const posted = timeEl?.getAttribute('datetime') || timeEl?.textContent?.trim() || '';

          if (title) results.push({ title, company: company || '', location: location || '', link: link.href, posted, isRemote });
        });

        return results;
      });

      let added = 0;
      let remoteSkipped = 0;
      for (const job of extracted) {
        const linkClean = job.link.split('?')[0];
        if (seenLinks.has(linkClean)) continue;

        // Extract numeric jobId from URL (handles both /jobs/view/123/ and slug formats)
        const idMatch = linkClean.match(/\/jobs\/view\/(?:[^/]*-)?(\d{8,})/);
        if (!idMatch) continue;
        const jobId = idMatch[1];

        // When remote:true, only keep jobs that LinkedIn marks as (Remote)
        if (search.remote && !job.isRemote) {
          remoteSkipped++;
          continue;
        }

        seenLinks.add(linkClean);
        jobs.push({ ...job, link: linkClean, jobId, source: 'LinkedIn' });
        added++;
      }

      if (search.remote && remoteSkipped > 0) {
        console.log(`  (Skipped ${remoteSkipped} non-remote jobs)`);
      }

      console.log(`  Extracted ${extracted.length} cards, added ${added} new`);
    } catch (err) {
      console.log(`  Error (${search.location}): ${err.message}`);
    }

    await page.waitForTimeout(2000);
  }

  return jobs;
}
