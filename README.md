# LinkedIn Job Matcher

Automatically scrapes LinkedIn for jobs posted in the last 24 hours, scores them against your CV using an LLM, and saves high-scoring matches to Obsidian (or any directory) as clickable markdown links.

**No auto-apply.** You review the results and apply manually.

[中文文档 README.zh-CN.md](README.zh-CN.md)

---

## Features

- Configurable searches (keywords × location × remote flag)
- Title regex pre-filter to remove irrelevant jobs
- Cross-day deduplication — only processes new listings each run
- Full JD extraction with guest API fallback
- LLM scoring (0–100) with match reasons and concerns
- Works with DeepSeek / Kimi / GLM / OpenAI (any OpenAI-compatible API)
- Obsidian-friendly markdown output with apply links

---

## Requirements

- Node.js 18+
- A LinkedIn account

---

## Setup

```bash
# Install dependencies
npm install

# Install Playwright browser
npx playwright install chromium

# Copy and edit config
cp config.example.yaml config.yaml
# Edit config.yaml: fill in searches, LLM provider, CV path, output dir

# Login to LinkedIn (opens browser)
node index.js --setup
```

---

## Usage

```bash
# Run full pipeline
node index.js

# Test without LLM scoring
node index.js --dry-run

# Limit to first 5 jobs (for testing)
node index.js --limit 5 --dry-run

# Import cookies from Cookie-Editor extension
node index.js --import-cookies cookies.json
```

---

## LLM Providers

| Provider | base_url | model |
|----------|----------|-------|
| DeepSeek (recommended) | `https://api.deepseek.com/v1` | `deepseek-chat` |
| Kimi | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |
| Zhipu GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |

Set the API key in `config.yaml` under `llm.api_key`, or via environment variable `LLM_API_KEY`.

---

## Output

Results are saved as `jobs-YYYY-MM-DD.md` in your configured output directory. The file includes:
- A summary table sorted by score
- Per-job detail sections with match reasons and concerns
- Footnote sections for jobs where JD fetch or scoring failed

---

## Disclaimer

For personal job search use only. Use your own LinkedIn account session. The built-in request delays keep volume low. Auto-applying is not supported. Scraping may conflict with LinkedIn's Terms of Service — use at your own risk.

---

## License

MIT
