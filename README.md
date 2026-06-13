# LinkedIn Job Matcher

Automatically scrapes LinkedIn for jobs posted in the last 24 hours, scores them against your CV using an LLM, and appends results to a single Excel tracker file.

**No auto-apply.** You review the results and apply manually.

[中文文档 README.zh-CN.md](README.zh-CN.md)

---

## Features

- Configurable searches (keywords × location × remote flag)
- Keyword auto-extraction from search config — no manual filter lists needed
- Cross-day deduplication — only processes new listings each run
- Full JD extraction with guest API fallback
- LLM scoring (0–100) with match reasons and concerns
- Actionable application advice for top-scoring jobs (≥ threshold)
- Excel output (`job-tracker.xlsx`) — color-coded, appends daily, preserves your notes
- Terminal summary of top 5 jobs after each run
- Works with DeepSeek / Kimi / GLM / OpenAI (any OpenAI-compatible API)

---

## Requirements

- Node.js 18+
- A LinkedIn account
- An LLM API key (DeepSeek recommended — cheap and China-accessible)

---

## Install Node.js

If you don't have Node.js installed:

1. Go to [https://nodejs.org](https://nodejs.org) and download the **LTS** version
2. Run the installer (keep all defaults)
3. Verify it worked — open a terminal and run:

```bash
node --version   # should print v18.x or higher
npm --version    # should print a version number
```

---

## Setup

```bash
# 1. Clone or download this project, then enter the directory
cd linkedin-job-matcher

# 2. Install dependencies
npm install

# 3. Install Playwright browser (required — do not skip)
npx playwright install chromium

# 4. Copy and edit config
cp config.example.yaml config.yaml
# Edit config.yaml: fill in searches, LLM provider, CV path, output dir

# 5. Login to LinkedIn (opens browser)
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

## How It Works

Each run goes through 5 stages:

1. **Search** — runs all configured searches, deduplicates by job ID
2. **Filter** — keeps jobs whose title contains any keyword from your searches; skips already-seen jobs
3. **Fetch JDs** — scrapes full job descriptions
4. **Score** — LLM rates each job 0–100 with reasons and concerns
5. **Advice** — for jobs scoring ≥ threshold, generates 3 actionable application tips

---

## Configuring Searches

Edit the `searches` section in `config.yaml`. Each entry is one LinkedIn search.

**Searching in multiple languages:** LinkedIn search is language-specific. To get both English and Chinese results, add separate entries:

```yaml
searches:
  - keywords: "AI Product Manager"
    location: "Shanghai, China"
    remote: false
  - keywords: "AI产品经理"
    location: "Shanghai, China"
    remote: false
```

The tool deduplicates across all searches, so no job appears twice.

**Modifying searches:** edit `config.yaml` directly. No need to re-run setup.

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

Results are saved to `job-tracker.xlsx` in your configured output directory.

- **First run:** creates the file with headers
- **Every run after:** appends new jobs to the bottom — existing rows (including your notes) are never modified
- **Color coding:** green = strong match (≥ threshold), yellow = worth considering (50–69), no fill = poor match (<50)
- **Columns:** Date | Score | Tier | Title | Company | Location | Posted | Match Reasons | Concerns | Application Advice | Link | Status | Notes

Fill in the **Status** and **Notes** columns yourself to track your applications.

---

## FAQ

**Q: Session expired — no jobs found?**
Re-run `node index.js --setup` to log in again.

**Q: Getting 0 results?**
- Check your `searches` keywords and location spelling
- Increase `hours` from 24 to 48 to cast a wider net
- Run with `--dry-run` first to verify the search step works

**Q: How do I change my searches?**
Edit the `searches` section in `config.yaml` and re-run. No other steps needed.

**Q: Can I search in both Chinese and English?**
Yes — add one entry per language. See [Configuring Searches](#configuring-searches) above.

**Q: Where should I point the output directory?**
Any folder you like. Example for Obsidian vault:
```yaml
output:
  dir: "D:/Users/YourName/MyVault/@job-search"
  filename: "job-tracker.xlsx"
```

---

## Disclaimer

For personal job search use only. Use your own LinkedIn account session. The built-in request delays keep volume low. Auto-applying is not supported. Scraping may conflict with LinkedIn's Terms of Service — use at your own risk.

---

## License

MIT
