function randomDelay(min, max) {
  return min + Math.random() * (max - min);
}

function stripHtml(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchViaGuestApi(context, jobId) {
  try {
    const response = await context.request.get(
      `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${jobId}`,
      { timeout: 15000 }
    );
    if (!response.ok()) return null;

    const html = await response.text();
    const match = html.match(/class="show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (match) {
      const text = stripHtml(match[1]);
      if (text.length >= 200) return text;
    }

    // Broader fallback: grab any substantial text block
    const bodyMatch = html.match(/<div[^>]*class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    if (bodyMatch) {
      const text = stripHtml(bodyMatch[1]);
      if (text.length >= 200) return text;
    }
  } catch {
    // silent
  }
  return null;
}

export async function fetchDetails(jobs, page, context, cfg, limit) {
  const toFetch = limit ? jobs.slice(0, limit) : jobs;
  const results = [];
  let sessionDead = false;

  console.log(`\nFetching JD for ${toFetch.length} jobs...`);

  for (let i = 0; i < toFetch.length; i++) {
    const job = toFetch[i];

    if (sessionDead) {
      results.push({ ...job, jd: null, jdError: 'session_dead' });
      continue;
    }

    process.stdout.write(`  [${i + 1}/${toFetch.length}] ${job.title.slice(0, 50)}... `);

    try {
      await page.goto(`https://www.linkedin.com/jobs/view/${job.jobId}/`, {
        waitUntil: 'domcontentloaded',
        timeout: 20000,
      });
      await page.waitForTimeout(3000);

      const currentUrl = page.url();
      if (/\/(login|authwall|checkpoint)/.test(currentUrl)) {
        console.log('\n  Session expired mid-run. Stopping detail fetch.');
        sessionDead = true;
        results.push({ ...job, jd: null, jdError: 'session_dead' });
        continue;
      }

      // Try clicking "See more" to expand description
      try {
        await page.click('.jobs-description__footer-button, [aria-label*="see more"]', { timeout: 2000 });
        await page.waitForTimeout(500);
      } catch {
        // not always present
      }

      // Primary DOM extraction
      let jd = await page.evaluate(() => {
        const selectors = [
          '#job-details',
          '.jobs-description__content',
          '.jobs-box__html-content',
          '[class*="jobs-description"]',
          '.description__text',
          '.show-more-less-html__markup',
          '[data-test-id="job-details"]',
          'article',
        ];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el) {
            const text = el.innerText?.trim();
            if (text && text.length >= 200) return text;
          }
        }
        // Last resort: grab any large text block
        const allDivs = document.querySelectorAll('div');
        for (const div of allDivs) {
          if (div.children.length < 20) {
            const text = div.innerText?.trim();
            if (text && text.length >= 500 && text.length < 20000) return text;
          }
        }
        return null;
      });

      // Fallback: guest API
      if (!jd) {
        jd = await fetchViaGuestApi(context, job.jobId);
        if (jd) process.stdout.write('(guest-api) ');
      }

      if (jd) {
        process.stdout.write(`OK (${jd.length} chars)\n`);
        results.push({ ...job, jd });
      } else {
        process.stdout.write('NO JD\n');
        results.push({ ...job, jd: null, jdError: 'not_found' });
      }
    } catch (err) {
      process.stdout.write(`ERROR: ${err.message.slice(0, 60)}\n`);
      results.push({ ...job, jd: null, jdError: err.message });
    }

    // Random delay between requests
    if (i < toFetch.length - 1) {
      const delay = randomDelay(cfg.delays.min_ms, cfg.delays.max_ms);
      await page.waitForTimeout(delay);
    }
  }

  return results;
}
