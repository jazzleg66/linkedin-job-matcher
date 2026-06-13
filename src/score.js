const MAX_JD_CHARS = 6000;

function buildPrompt(cv, job, language, keywords) {
  const isZh = language === 'zh';
  const kwLine = keywords && keywords.length
    ? (isZh ? `目标搜索关键词：[${keywords.join(', ')}]` : `Target search keywords: [${keywords.join(', ')}]`)
    : '';

  const systemZh = `你是一位严格的求职匹配评估专家。根据候选人简历评估职位匹配度。
只输出 JSON，不要输出任何其他文字。格式：
{"score": <0-100 整数>, "reasons": ["匹配理由1", "理由2"], "concerns": ["顾虑1"]}

${kwLine}
评分时，职位标题/描述与目标关键词越精准匹配，得分越高（例如 "AI Product Manager" 优于 "AI Engineer"）。

评分标准：
- 90+：高度匹配（技能、经验、方向全部吻合，标题关键词精准）
- 70-89：较好匹配（核心技能匹配，有部分差距）
- 50-69：部分匹配（方向相关但差距明显，或标题只有宽泛关键词如 "AI"）
- 50以下：不匹配

原则：宁可偏严，资历要求不符和技术栈偏差须扣分。

== 候选人简历 ==
${cv}`;

  const systemEn = `You are a strict job-matching evaluator. Assess how well a candidate's CV matches a job posting.
Output ONLY valid JSON, no other text. Format:
{"score": <integer 0-100>, "reasons": ["reason1", "reason2"], "concerns": ["concern1"]}

${kwLine}
When scoring, give higher scores to roles whose title/description closely matches these keywords (e.g. "AI Product Manager" scores higher than "AI Engineer" even if the candidate has AI skills).

Scoring:
- 90+: Excellent match (skills, experience, and direction fully aligned; title keywords precise)
- 70-89: Good match (core skills match, minor gaps)
- 50-69: Partial match (relevant direction but significant gaps, or only broad keywords like "AI" in title)
- Below 50: Poor match

Be strict: penalize mismatched seniority, tech stack gaps, and keyword misalignment.

== Candidate CV ==
${cv}`;

  const userMsg = `== Job Posting ==
Title: ${job.title} | Company: ${job.company} | Location: ${job.location}

== Job Description ==
${(job.jd || '').slice(0, MAX_JD_CHARS)}`;

  return {
    system: isZh ? systemZh : systemEn,
    user: userMsg,
  };
}

function parseScore(text) {
  // Try direct parse
  try {
    const parsed = JSON.parse(text);
    return sanitize(parsed);
  } catch {
    // Extract first JSON block
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return sanitize(JSON.parse(match[0]));
      } catch {
        // fall through
      }
    }
  }
  return null;
}

function sanitize(obj) {
  const score = Math.max(0, Math.min(100, parseInt(obj.score ?? 0)));
  return {
    score,
    reasons: Array.isArray(obj.reasons) ? obj.reasons : [],
    concerns: Array.isArray(obj.concerns) ? obj.concerns : [],
  };
}

async function callLLM(cfg, messages, useJsonMode) {
  const body = {
    model: cfg.llm.model,
    temperature: 0.2,
    messages,
  };
  if (useJsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(`${cfg.llm.base_url}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.llm.api_key || ''}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw Object.assign(new Error(`LLM API ${res.status}`), { status: res.status, body: err });
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

export async function scoreJob(cv, job, cfg, keywords = []) {
  if (!job.jd) return { ...job, score: null, reasons: [], concerns: [], scoreError: 'no_jd' };

  const { system, user } = buildPrompt(cv, job, cfg.llm.language, keywords);
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];

  let content = '';
  try {
    content = await callLLM(cfg, messages, true);
  } catch (err) {
    if (err.status >= 400 && err.status < 500) {
      // Provider may not support json_object mode — retry without it
      try {
        content = await callLLM(cfg, messages, false);
      } catch (err2) {
        return { ...job, score: null, reasons: [], concerns: [], scoreError: err2.message };
      }
    } else {
      // Network / 5xx — one retry
      try {
        await new Promise(r => setTimeout(r, 3000));
        content = await callLLM(cfg, messages, true);
      } catch (err2) {
        return { ...job, score: null, reasons: [], concerns: [], scoreError: err2.message };
      }
    }
  }

  const result = parseScore(content);
  if (!result) {
    return { ...job, score: null, reasons: [], concerns: [], scoreError: `parse_failed: ${content.slice(0, 100)}` };
  }

  return { ...job, ...result };
}

export async function scoreJobs(jobs, cv, cfg, keywords = []) {
  const results = [];
  console.log(`\nScoring ${jobs.length} jobs with LLM...`);

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    process.stdout.write(`  [${i + 1}/${jobs.length}] ${job.title.slice(0, 50)}... `);

    const scored = await scoreJob(cv, job, cfg, keywords);

    if (scored.score != null) {
      process.stdout.write(`score: ${scored.score}\n`);
    } else {
      process.stdout.write(`failed (${scored.scoreError || 'unknown'})\n`);
    }

    results.push(scored);
  }

  return results;
}
