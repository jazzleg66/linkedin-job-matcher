import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';

function escPipe(s) {
  return (s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
}

function formatDate(isoOrRelative) {
  if (!isoOrRelative) return '';
  // If it looks like an ISO datetime, show relative
  if (isoOrRelative.includes('T')) {
    const diff = Date.now() - new Date(isoOrRelative).getTime();
    const h = Math.floor(diff / 3600000);
    if (h < 1) return '<1h ago';
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }
  return isoOrRelative;
}

export function generateMarkdown(scoredJobs, stats, cfg) {
  const today = new Date().toISOString().slice(0, 10);
  const threshold = cfg.scoring.threshold;

  const matched = scoredJobs.filter(j => j.score != null && j.score >= threshold);
  const belowThreshold = scoredJobs.filter(j => j.score != null && j.score < threshold);
  const noJd = scoredJobs.filter(j => j.jd == null && j.jdError === 'not_found');
  const scoreFailed = scoredJobs.filter(j => j.score == null && j.jdError !== 'not_found');

  matched.sort((a, b) => b.score - a.score);

  const lines = [];

  // Frontmatter
  lines.push('---');
  lines.push(`date: ${today}`);
  lines.push(`searches: ${stats.searches}`);
  lines.push(`scraped: ${stats.scraped}`);
  lines.push(`after_title_filter: ${stats.afterTitleFilter}`);
  lines.push(`new_jobs: ${stats.newJobs}`);
  lines.push(`scored: ${stats.scored}`);
  lines.push(`matched: ${matched.length}`);
  lines.push(`threshold: ${threshold}`);
  lines.push('tags: [job-search]');
  lines.push('---');
  lines.push('');
  lines.push(`# 职位匹配结果 ${today}`);
  lines.push('');

  if (matched.length === 0) {
    lines.push(`> 今日无高匹配岗位（阈值 ${threshold} 分）`);
  } else {
    // Summary table
    lines.push(`## 高匹配岗位（≥${threshold}分）`);
    lines.push('');
    lines.push('| 分数 | 职位 | 公司 | 地点 | 发布 | 链接 |');
    lines.push('|------|------|------|------|------|------|');
    for (const job of matched) {
      lines.push(`| ${job.score} | ${escPipe(job.title)} | ${escPipe(job.company)} | ${escPipe(job.location)} | ${escPipe(formatDate(job.posted))} | [申请](${job.link}) |`);
    }
    lines.push('');

    // Detail sections
    lines.push('## 详情');
    lines.push('');
    for (const job of matched) {
      lines.push(`### ${job.score} — ${job.title} @ ${job.company}`);
      lines.push('');
      if (job.reasons?.length) {
        lines.push(`**匹配理由**`);
        for (const r of job.reasons) lines.push(`- ${r}`);
      }
      if (job.concerns?.length) {
        lines.push('');
        lines.push(`**顾虑**`);
        for (const c of job.concerns) lines.push(`- ${c}`);
      }
      lines.push('');
      lines.push(`**地点:** ${job.location} | **发布:** ${formatDate(job.posted)}`);
      lines.push('');
      lines.push(`[申请链接](${job.link})`);
      lines.push('');
      lines.push('---');
      lines.push('');
    }
  }

  // Below-threshold note
  if (belowThreshold.length > 0) {
    lines.push(`## 低匹配岗位（<${threshold}分，仅供参考）`);
    lines.push('');
    lines.push('| 分数 | 职位 | 公司 | 地点 |');
    lines.push('|------|------|------|------|');
    belowThreshold.sort((a, b) => b.score - a.score);
    for (const job of belowThreshold) {
      lines.push(`| ${job.score} | ${escPipe(job.title)} | ${escPipe(job.company)} | ${escPipe(job.location)} |`);
    }
    lines.push('');
  }

  // Footnotes
  if (noJd.length > 0) {
    lines.push('## 未获取到 JD（已跳过打分）');
    lines.push('');
    for (const job of noJd) {
      lines.push(`- [${job.title} @ ${job.company}](${job.link})`);
    }
    lines.push('');
  }

  if (scoreFailed.length > 0) {
    lines.push('## 评分失败');
    lines.push('');
    for (const job of scoreFailed) {
      lines.push(`- [${job.title} @ ${job.company}](${job.link}) — ${job.scoreError || ''}`);
    }
    lines.push('');
  }

  return { md: lines.join('\n'), date: today };
}

export function saveOutput(md, date, cfg) {
  const dir = resolve(cfg.output.dir);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const filename = (cfg.output.filename || 'jobs-{date}.md').replace('{date}', date);
  const filepath = join(dir, filename);

  writeFileSync(filepath, md, 'utf8');
  return filepath;
}

export function printSummary(stats, matched) {
  console.log('\n' + '─'.repeat(50));
  console.log(`  Scraped:           ${stats.scraped}`);
  console.log(`  After title filter: ${stats.afterTitleFilter}`);
  console.log(`  New (unseen):       ${stats.newJobs}`);
  console.log(`  Scored:             ${stats.scored}`);
  console.log(`  Matched:            ${matched}`);
  console.log('─'.repeat(50));
}
