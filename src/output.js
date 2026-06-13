import ExcelJS from 'exceljs';
import { existsSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';

const HEADERS = [
  { header: '日期',     key: 'date',     width: 12 },
  { header: '分数',     key: 'score',    width: 8  },
  { header: '级别',     key: 'tier',     width: 12 },
  { header: '职位',     key: 'title',    width: 35 },
  { header: '公司',     key: 'company',  width: 25 },
  { header: '地点',     key: 'location', width: 20 },
  { header: '发布时间', key: 'posted',   width: 12 },
  { header: '匹配理由', key: 'reasons',  width: 40 },
  { header: '顾虑',     key: 'concerns', width: 40 },
  { header: '申请建议', key: 'advice',   width: 50 },
  { header: '链接',     key: 'link',     width: 10 },
  { header: '投递状态', key: 'status',   width: 12 },
  { header: '备注',     key: 'notes',    width: 25 },
];

const TIER_FILL = {
  '强烈推荐': { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } },
  '值得参考': { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEB9C' } },
  '不匹配':   null,
};

function getTier(score, threshold) {
  if (score >= threshold) return '强烈推荐';
  if (score >= 50) return '值得参考';
  return '不匹配';
}

function formatPosted(v) {
  if (!v) return '';
  if (v.includes('T')) {
    const h = Math.floor((Date.now() - new Date(v).getTime()) / 3600000);
    if (h < 1) return '<1h ago';
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }
  return v;
}

function setupSheet(ws) {
  ws.columns = HEADERS;
  const hr = ws.getRow(1);
  hr.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F3542' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  hr.height = 20;
  hr.commit();
}

export async function saveOutput(scoredJobs, cfg) {
  const threshold = cfg.scoring.threshold;
  const today = new Date().toISOString().slice(0, 10);

  const dir = resolve(cfg.output.dir);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const filepath = join(dir, cfg.output.filename || 'job-tracker.xlsx');

  const wb = new ExcelJS.Workbook();
  let ws;

  if (!existsSync(filepath)) {
    ws = wb.addWorksheet('Jobs');
    setupSheet(ws);
  } else {
    await wb.xlsx.readFile(filepath);
    ws = wb.getWorksheet('Jobs');
    if (!ws) {
      ws = wb.addWorksheet('Jobs');
      setupSheet(ws);
    }
  }

  const toAdd = scoredJobs
    .filter(j => j.score != null && j.score >= 50)
    .sort((a, b) => b.score - a.score);

  for (const job of toAdd) {
    const tier = getTier(job.score, threshold);
    const fill = TIER_FILL[tier];

    const row = ws.addRow([
      today,
      job.score,
      tier,
      job.title || '',
      job.company || '',
      job.location || '',
      formatPosted(job.posted),
      (job.reasons || []).join('; '),
      (job.concerns || []).join('; '),
      (job.advice || []).map((a, i) => `${i + 1}. ${a}`).join('\n'),
      { text: 'Apply', hyperlink: job.link || '' },
      '',
      '',
    ]);

    row.eachCell((cell, colNum) => {
      if (fill) cell.fill = fill;
      cell.alignment = { wrapText: true, vertical: 'top' };
      if (colNum === 11 && job.link) {
        cell.font = { color: { argb: 'FF0563C1' }, underline: true };
      }
    });

    row.commit();
  }

  await wb.xlsx.writeFile(filepath);
  return filepath;
}

export function printSummary(stats, scoredJobs, threshold) {
  console.log('\n' + '─'.repeat(50));
  console.log(`  Scraped:            ${stats.scraped}`);
  console.log(`  After title filter: ${stats.afterTitleFilter}`);
  console.log(`  New (unseen):       ${stats.newJobs}`);
  console.log(`  Scored:             ${stats.scored}`);
  console.log('─'.repeat(50));

  const top = [...scoredJobs]
    .filter(j => j.score != null)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  if (top.length === 0) return;

  console.log('\nTop jobs today:');
  for (const job of top) {
    const tag = job.score >= threshold ? ' ★' : '';
    const reason = job.reasons?.[0] ? `  → ${job.reasons[0]}` : '';
    const concern = job.concerns?.[0] ? `  ✗ ${job.concerns[0]}` : '';
    console.log(`\n  [${job.score}]${tag} ${job.title} @ ${job.company} (${job.location})`);
    if (reason) console.log(`     ${reason}`);
    if (concern) console.log(`     ${concern}`);
    if (job.advice?.length) {
      console.log('     申请建议:');
      for (const a of job.advice) console.log(`       · ${a}`);
    }
    console.log(`     ${job.link}`);
  }
  console.log('');
}
