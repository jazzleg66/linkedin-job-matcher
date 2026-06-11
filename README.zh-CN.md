# LinkedIn 职位匹配器

自动抓取 LinkedIn 24 小时内发布的目标岗位，用大模型根据你的简历打匹配分，高分岗位保存到 Obsidian（或任意目录），点击链接手动投递。

**不会自动投递简历**，符合 LinkedIn 温和使用规范。

---

## 功能

- 多搜索条件配置（关键词 × 地区 × 远程）
- 标题正则预筛，减少不相关岗位
- 跨天去重，每天只处理新岗位
- 自动抓取 JD 全文（主路径 + guest API 回退）
- LLM 打分（0–100）+ 匹配理由 + 顾虑
- 支持 DeepSeek / Kimi / GLM / OpenAI 等任意 OpenAI 兼容接口
- 结果输出为 Obsidian 友好的 Markdown，含可点击申请链接

---

## 安装

**前置：Node.js 18+**

```bash
# 1. 克隆或下载本项目
cd linkedin-job-matcher

# 2. 安装依赖
npm install

# 3. 安装 Playwright 浏览器
npx playwright install chromium
```

---

## 快速开始

### 第一步：配置文件

```bash
cp config.example.yaml config.yaml
```

编辑 `config.yaml`：
- `searches`：填入你的搜索关键词和目标城市
- `llm.base_url` + `llm.model`：选择你的大模型提供商（见下方示例）
- `llm.api_key`：填入 API 密钥（或设置环境变量 `LLM_API_KEY`）
- `scoring.cv_path`：你的简历路径（Markdown 格式，参考 `cv.example.md`）
- `output.dir`：结果保存目录（可以直接指向 Obsidian vault 子目录）

### 第二步：登录 LinkedIn

```bash
node index.js --setup
```

浏览器会自动打开 LinkedIn 登录页，手动完成登录，程序检测到登录成功后自动保存 session（最多等待 5 分钟）。

**重要：** session 文件保存在 `sessions/linkedin.json`，已被 .gitignore 排除，不会泄露账号信息。

### 第三步：运行

```bash
node index.js
```

程序会：
1. 按配置搜索 24 小时内的岗位
2. 标题预筛 + 跨天去重
3. 逐个抓取 JD 全文（随机延迟，温和请求）
4. LLM 逐岗位打分
5. 结果保存为 Markdown

---

## 大模型提供商配置示例

| 提供商 | base_url | model | 说明 |
|--------|----------|-------|------|
| DeepSeek（推荐）| `https://api.deepseek.com/v1` | `deepseek-chat` | 国内可用，成本极低 |
| Kimi | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` | 国内可用 |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` | 国内可用 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 需翻墙 |

---

## 命令行参数

| 参数 | 说明 |
|------|------|
| `--setup` | 打开浏览器登录 LinkedIn，保存 session |
| `--import-cookies <file>` | 从 Cookie-Editor 导出的 JSON 文件导入 cookies |
| `--dry-run` | 跳过 LLM 打分（测试用，只跑抓取阶段） |
| `--limit N` | 最多只处理 N 个岗位的 JD 抓取（测试用） |
| `--config <path>` | 指定 config 文件路径（默认 ./config.yaml） |

---

## 输出示例

```markdown
---
date: 2026-06-11
scraped: 87
matched: 6
threshold: 70
---

# 职位匹配结果 2026-06-11

## 高匹配岗位（≥70分）

| 分数 | 职位 | 公司 | 地点 | 发布 | 链接 |
|------|------|------|------|------|------|
| 92 | AI Product Manager | Acme Corp | Remote | 3h ago | [申请](https://...) |
| 85 | AI Solutions Lead | TechCo | Shanghai | 8h ago | [申请](https://...) |
```

---

## 常见问题

**Q: Session 过期怎么办？**
重新运行 `node index.js --setup` 登录即可。

**Q: 结果是 0 个岗位？**
- 检查 `config.yaml` 里的 `searches` 关键词是否正确
- 适当放宽 `title_filter.exclude` 的限制
- 把 `hours` 改成 48 看是否有更多结果

**Q: 如何指向 Obsidian vault？**
在 `config.yaml` 里把 `output.dir` 改成你的 vault 路径，例如：
```yaml
output:
  dir: "D:/Users/YourName/MyVault/@job-search"
```

---

## 免责声明

本工具仅供个人求职使用。使用者应：
- 使用自己的 LinkedIn 账号登录态
- 不做高频批量抓取（工具内置请求延迟）
- 不做自动投递

抓取行为可能与 LinkedIn 服务条款存在冲突，使用风险由用户自行承担。

---

## License

MIT
