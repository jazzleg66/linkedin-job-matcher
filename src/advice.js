const MAX_JD_CHARS = 3000;

function buildPrompt(cv, job) {
  const system = `你是求职准备教练。根据候选人简历、职位信息和已识别的差距，给出3条具体可执行的申请准备建议。

要求：
- 针对"已识别顾虑"中的具体差距，不要给泛泛建议（如"提升AI技能"）
- 帮助候选人在申请材料或面试中弥补差距
- 每条建议一句话，直接可操作

只输出 JSON，格式：{"advice": ["建议1", "建议2", "建议3"]}

== 候选人简历 ==
${cv}`;

  const user = `== 职位 ==
${job.title} @ ${job.company} | ${job.location}

== 已识别顾虑 ==
${(job.concerns || []).map((c, i) => `${i + 1}. ${c}`).join('\n') || '无'}

== 职位描述 ==
${(job.jd || '').slice(0, MAX_JD_CHARS)}`;

  return { system, user };
}

function parseAdvice(text) {
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed.advice)) return parsed.advice;
  } catch { /* fall through */ }
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed.advice)) return parsed.advice;
    } catch { /* fall through */ }
  }
  return [];
}

async function callLLM(cfg, system, user) {
  const res = await fetch(`${cfg.llm.base_url}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.llm.api_key || ''}`,
    },
    body: JSON.stringify({
      model: cfg.llm.model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`LLM API ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

export async function generateAdvice(jobs, cv, cfg) {
  const threshold = cfg.scoring.threshold;
  const topJobs = jobs.filter(j => j.score != null && j.score >= threshold);
  if (topJobs.length === 0) return jobs;

  console.log(`\nGenerating advice for ${topJobs.length} top job(s)...`);

  const jobMap = new Map(jobs.map(j => [j.jobId, { ...j }]));

  for (const job of topJobs) {
    process.stdout.write(`  [${job.score}] ${job.title} @ ${job.company}... `);
    try {
      const { system, user } = buildPrompt(cv, job);
      const content = await callLLM(cfg, system, user);
      const advice = parseAdvice(content);
      jobMap.get(job.jobId).advice = advice;
      process.stdout.write('done\n');
    } catch (err) {
      process.stdout.write(`failed (${err.message})\n`);
    }
  }

  return [...jobMap.values()];
}
