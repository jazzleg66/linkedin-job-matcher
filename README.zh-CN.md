# LinkedIn 职位匹配器

自动抓取 LinkedIn 24 小时内发布的目标岗位，用大模型根据你的简历打匹配分，结果追加到同一个 Excel 文件，点击链接手动投递。

**不会自动投递简历。**

---

## 功能

- 多搜索条件配置（关键词 × 地区 × 远程）
- 关键词自动提取，无需手动维护过滤规则
- 跨天去重，每天只处理新岗位
- 自动抓取 JD 全文（主路径 + guest API 回退）
- LLM 打分（0–100）+ 匹配理由 + 顾虑
- 高分岗位（≥ 阈值）自动生成 3 条针对性申请建议
- Excel 输出（`job-tracker.xlsx`）— 颜色分层、每日追加、不覆盖你的备注
- 每次跑完在终端打印 top 5 摘要
- 支持 DeepSeek / Kimi / GLM / OpenAI 等任意 OpenAI 兼容接口

---

## 前置要求

- Node.js 18+
- LinkedIn 账号
- 大模型 API Key（推荐 DeepSeek，国内可用且成本极低）

---

## 第零步：安装 Node.js

如果你还没有安装 Node.js：

1. 打开 [https://nodejs.org](https://nodejs.org)，下载 **LTS** 版本
2. 运行安装包，一路默认，安装完成
3. 打开终端（Windows 搜索"命令提示符"或"PowerShell"），验证安装：

```bash
node --version   # 应该输出 v18.x 或更高
npm --version    # 应该输出版本号
```

如果报错"不是内部命令"，关掉终端重新打开再试一次。

---

## 安装

```bash
# 1. 下载项目（点击 GitHub 页面右上角 Code → Download ZIP，解压后进入文件夹）
#    或者如果你有 git：
#    git clone <项目地址>

# 2. 进入项目目录
cd linkedin-job-matcher

# 3. 安装依赖
npm install

# 4. 安装 Playwright 浏览器（必须，不要跳过）
npx playwright install chromium
```

---

## 快速开始

### 第一步：准备简历

在项目目录里找到 `cv.md`，用任意文本编辑器打开，替换成你自己的简历内容。

不会写 Markdown？把简历内容丢给 ChatGPT 或 Claude，说"帮我把这份简历转成 Markdown 格式"，复制结果粘贴进去保存即可。

### 第二步：配置文件

```bash
cp config.example.yaml config.yaml
```

打开 `config.yaml`，修改以下内容：

```yaml
searches:
  - keywords: "AI Product Manager"   # 搜索关键词
    location: "Shanghai, China"       # 目标城市
    remote: false                     # 是否只看远程

llm:
  base_url: "https://api.deepseek.com/v1"
  model: "deepseek-chat"
  api_key: "你的API Key"

scoring:
  cv_path: "./cv.md"
  threshold: 70          # 强烈推荐的分数线

output:
  dir: "C:/Users/你的用户名/Desktop/求职"   # 结果保存文件夹
  filename: "job-tracker.xlsx"
```

### 第三步：登录 LinkedIn

```bash
node index.js --setup
```

浏览器自动打开 LinkedIn 登录页，手动完成登录，检测到登录成功后自动关闭并保存 session。

> Session 文件保存在 `sessions/linkedin.json`，已被 .gitignore 排除，不会泄露账号信息。

### 第四步：运行

```bash
node index.js
```

完成后打开你配置的文件夹，找到 `job-tracker.xlsx` 查看结果。

---

## 搜索配置说明

**同时搜索中英文职位：** LinkedIn 的搜索是语言独立的，搜"AI Product Manager"不会返回"AI产品经理"的结果。如果需要两者，添加两条搜索：

```yaml
searches:
  - keywords: "AI Product Manager"
    location: "Shanghai, China"
    remote: false
  - keywords: "AI产品经理"
    location: "Shanghai, China"
    remote: false
  - keywords: "AI Product Manager"
    location: "Worldwide"
    remote: true
```

工具会自动跨所有搜索去重，同一岗位不会出现两次。

**修改搜索条件：** 直接编辑 `config.yaml` 的 `searches` 部分，不需要重新 setup。

---

## Pipeline 流程

每次运行经过 5 个阶段：

1. **搜索** — 按配置跑所有搜索，按 jobId 去重
2. **过滤** — 标题含任意搜索关键词的岗位保留；跳过已见过的岗位
3. **抓取 JD** — 逐个抓取职位全文描述
4. **LLM 打分** — 对照你的简历给每个岗位打分，输出匹配理由和顾虑
5. **申请建议** — 对 ≥ 阈值的岗位生成 3 条可操作的申请准备建议

---

## 大模型提供商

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
| `--dry-run` | 跳过 LLM 打分（测试用） |
| `--limit N` | 最多处理 N 个岗位的 JD 抓取 |
| `--config <path>` | 指定 config 文件路径（默认 ./config.yaml） |

---

## Excel 输出说明

| 列 | 说明 |
|----|------|
| 日期 | 本次运行日期 |
| 分数 | LLM 打分（0–100） |
| 级别 | 强烈推荐 / 值得参考 / 不匹配 |
| 职位 / 公司 / 地点 | 岗位基本信息 |
| 匹配理由 | LLM 认为匹配的原因 |
| 顾虑 | LLM 识别的差距 |
| 申请建议 | 针对顾虑的具体准备建议（仅强烈推荐岗位） |
| 链接 | 点击直达 LinkedIn 岗位页 |
| 投递状态 | 自己填：待投 / 已投 / 面试中 等 |
| 备注 | 自己填，不会被工具覆盖 |

颜色：绿色 = 强烈推荐（≥ 阈值），黄色 = 值得参考（50–69），无色 = 不匹配（< 50）

---

## 常见问题

**Q: Session 过期了怎么办？**
重新运行 `node index.js --setup` 登录即可。

**Q: 搜到 0 个岗位？**
- 检查 `searches` 里的关键词和城市拼写
- 把 `hours` 从 24 改成 48，扩大时间范围
- 先跑 `--dry-run` 确认搜索阶段是否正常

**Q: 如何同时搜索中英文职位？**
在 `searches` 里加两条，一条英文关键词，一条中文关键词。见上方[搜索配置说明](#搜索配置说明)。

**Q: 如何修改搜索条件？**
直接编辑 `config.yaml` 的 `searches` 部分，保存后下次运行生效。

**Q: Excel 文件保存在哪？**
`config.yaml` 里 `output.dir` 指定的文件夹下，文件名为 `output.filename`（默认 `job-tracker.xlsx`）。

---

## 免责声明

本工具仅供个人求职使用。使用者应使用自己的 LinkedIn 账号，不做高频批量抓取（工具内置请求延迟），不做自动投递。抓取行为可能与 LinkedIn 服务条款存在冲突，使用风险由用户自行承担。

---

## License

MIT
