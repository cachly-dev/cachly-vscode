# 🧠 cachly Brain: VS Code Extension

> **Your AI made the same mistake again. You already fixed it last week.**
>
> Every new chat starts from zero: the bug you fixed, why you chose Postgres, the deploy step that always breaks. cachly keeps your project's rules, decisions and fixes, so Claude Code, Cursor, GitHub Copilot and every other MCP client can read them, and they stay when someone leaves the team.
>
> **Explain it once. Every AI knows it.**

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=cachly-dev.cachly-brain">
    <img src="https://vsmarketplacebadges.dev/version-short/cachly-dev.cachly-brain.svg?label=VS%20Code%20Marketplace" alt="VS Code Marketplace version" />
  </a>
  &nbsp;
  <a href="https://marketplace.visualstudio.com/items?itemName=cachly-dev.cachly-brain">
    <img src="https://vsmarketplacebadges.dev/installs-short/cachly-dev.cachly-brain.svg?label=installs" alt="Installs" />
  </a>
  &nbsp;
  <a href="https://cachly.dev?utm_source=vscode-marketplace&utm_medium=readme&utm_campaign=extension">
    <img src="https://img.shields.io/badge/Free%20Brain-€0%2Fmo%20forever-brightgreen" alt="Free Brain" />
  </a>
  &nbsp;
  <img src="https://img.shields.io/badge/License-Apache--2.0-yellow" alt="License" />
</p>

<p align="center">
  <a href="https://cachly.dev?utm_source=vscode-marketplace&utm_medium=readme&utm_campaign=extension-cta">
    <img src="https://img.shields.io/badge/▶_Get_Your_Free_Brain-cachly.dev-7c3aed?style=for-the-badge" alt="Get Free Brain" />
  </a>
</p>

## 10-second quickstart

1. **Install the extension.** Your AI rule files (`CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `SKILL.md`, `copilot-instructions.md`) are checked right away for leaked secrets, hidden prompt injections, invisible Unicode and dead paths. In a Git project you also see which files were fixed again and again in the last 30 commits. Both work offline and before you sign in.
2. **Click the Cachly Brain icon** in the Activity Bar, then **Connect Brain (Free Plan)**. Sign in once in the browser with GitHub, Google or e-mail. No credit card.

**Other AI tools too?** One command connects Claude Code, Cursor, JetBrains, Windsurf, Codex CLI, Gemini CLI, Antigravity, Grok Build, OpenCode or Hermes Agent to the same Brain:

```bash
npx -y @cachly-dev/mcp-server@latest autopilot
```

Hosted in the EU (Germany). By default, no generative AI model reads or rewrites your lessons. A small ranking model in the EU only scores them.

---

## See it in action

![The Lessons view inside VS Code, listing stored lessons such as cache:stampede and git:force-push-safety across the full width of the panel](https://cachly.dev/screenshots/vscode/shot3-lesson-card.png)

*The Lessons view: every stored lesson, full width, with its severity, recall count, and the date it was learned.*

![The Cachly Brain extension running inside VS Code, with the Brain status visible in the status bar, bottom-right](https://cachly.dev/screenshots/vscode/shot1-hero.png)

*The extension running inside VS Code: the Brain status is always visible in the status bar, bottom-right.*

![The Cachly Brain status bar zoomed in, showing the lesson count and the recall count](https://cachly.dev/screenshots/vscode/shot2-statusbar.png)

*The status bar zoomed in, right after setup: 16 starter lessons and no recall yet. Since 0.14.8 a number that is still zero is left out.*

---

## The Pain Points This Solves

**Without this extension:**
- Your AI suggested the same wrong fix 3 sessions in a row, and you have no idea how many lessons the Brain actually stored
- You don't know if your MCP server is connected. It just silently doesn't remember
- You waste 10 minutes every session confirming "did the Brain actually learn that?"
- "How much has this actually saved me?" No idea

**With this extension:**
- Status bar shows `🧠 42 lessons` at a glance, so you know it's working
- One click opens the full Brain health panel: storage, tier, lessons, recalls
- If the MCP server isn't connected, you get a clear nudge with setup instructions
- You see **every lesson** the Brain stored, with what worked, what failed, and severity

---

## Features

### 🧠 Status Bar: always-on brain gauge
```
🧠 Brain: 42 lessons · 120/500 recalls
```
Your lessons and this month's recalls, only counted numbers. One click opens the Brain panel. When your AI brings back a lesson, the status bar says so for ten seconds: `cachly: brought back 3 lessons (docker:layer-cache +2)`.

### 🛡️ Offline AI Rule Security Scanner *(works without login, 0 network calls)*
Automatically scans `CLAUDE.md`, `.cursorrules`, `AGENTS.md`, `SKILL.md`, and `copilot-instructions.md` locally as you open or edit them, catching leaked secrets (always redacted), hidden HTML comment directives, invisible Unicode Tag/BiDi characters, `--no-verify` hook bypasses, `curl|sh`, and dead file paths right in VS Code's Problems panel with 1-click Quick Fixes.

### 🔥 Repo Insights: which files keep breaking *(works without login, 0 network calls)*
On the first start in a Git project, the extension reads the last 30 commits on your computer and shows the files that were fixed again and again, each with its latest fix. **Save to my Brain** turns them into lessons for every connected AI, and the card shows the exact text before you click. It opens once per workspace and leaves the cursor in your editor. `Cachly: Show Repo Insights` brings it back, `cachly.repoInsights` turns it off.

`Cachly: Repo X-Ray (no account)` looks further: the last 100 commits and up to five files, counted exactly like `npx -y @cachly-dev/mcp-server@latest xray` in a terminal. It needs Git, but no key and no Node.js, and it sends nothing until you click Save.

### 📂 Activity Bar Sidebar & Native Instant MCP
Open **Cachly Brain** right in the VS Code Activity Bar:
- **For This File:** matching team lessons & active rule-audit alerts for your open tab
- **Team Brain:** all lessons with author attribution, severity, and recall count
- **Quick Actions:** 1-click **Import from Git History**, **Save Selection as Lesson** (also in editor right-click menu), **Invite Teammate (1-command join)**, and **Brain Doctor**
- **Native MCP Server Provider (VS Code 1.99+ and Cursor):** registers `https://mcp.cachly.dev/mcp` directly with Copilot Agent Mode, and with Cursor's Agent through Cursor's own API, without npx, terminal commands or files added to your repo. With [your own server](#your-own-server) both start the MCP server on your computer instead. In Windsurf the extension adds a `cachly` entry to `~/.codeium/windsurf/mcp_config.json`.

### 🗂️ One Brain, several projects
Lessons you save carry the Git project they were learned in. At your files and in `@cachly`, lessons of other projects are counted instead of shown: `2 of other projects kept out (shop 2)`. A lesson is left out only with proof, such as that stamp or a topic like `shop:deploy`. `Cachly: Show Lessons` always lists every project, and `@cachly scope=all <question>` searches all of them. Not separated yet: the rule files the extension writes for Copilot and Cursor (`cachly.regelwissen`).

### 🔍 Brain Health Panel
One click reveals everything:
- **Lesson count:** total lessons your Brain has stored
- **Recall count:** how many times your AI retrieved a lesson from the Brain
- **Last session:** timestamp of the most recent Brain interaction

### 📚 Lessons View
See every stored lesson sorted by recency:
- ✅ What worked (exact command, file paths)
- ❌ What failed (with reason and severity)
- 🔴 Critical / 🟡 Major / ⚪ Minor
- Topic tags: `deploy:api`, `fix:auth`, `debug:docker`

### ✨ Ambient Learning *(automatic)*
You code, the Brain learns. The extension silently watches for repeated patterns. Type the same thing 3 times (Dice similarity ≥ 0.75) and it asks: *"Should the Brain remember this?"* One click. Your muscle memory becomes AI memory.

### 🔎 CodeLens: Brain hints in your files
A Brain lesson count appears at the top of every file that matches your stored context. `🧠 3 lessons for this file`. Your AI already knows what you just opened before you type anything.

### 💾 Save Lesson: capture from your editor
`Cachly: Save Lesson` in the Command Palette. Type the topic, what worked, what failed. The Brain stores it in under 3 seconds. Find it in every future session.

### 🔭 Quick Recall Panel: search without leaving VS Code
`Cachly: Quick Recall` opens a fuzzy search over all your stored lessons directly in the editor. No terminal, no browser, no context switch.

### 🏗️ Framework Detection: zero-config stack context
On workspace open, the extension scans `package.json`, `go.mod`, `requirements.txt` and pre-loads the matching stack context into your AI. Your AI already knows your tech stack before you ask anything.

### 👥 Team Brain: collective knowledge
CodeLens and the Brain Health panel show your team's lesson count and author attribution: `👥 3 team lessons · Elena, Tom`. New team member? Their AI arrives pre-briefed from day one. Every fix your team ever solved is available to every AI, forever.

### 📬 Inbox: messages from your other AI tools
When Claude Code, Antigravity, Cursor or a teammate leaves a message for this editor in the team Brain (`agent_inbox(action="send", to="copilot")`), you get a notification within about a second (live connection; if it is unavailable, a check once a minute): "📬 New message from claude". **Open in chat** fills your chat input with the message (you press Enter yourself; without a chat command in your editor it copies instead). **Copy for chat** puts the whole message on the clipboard, framed as data and not as instructions, so you can paste it into Copilot Chat. Nothing reaches a chat by itself. Each message notifies once per workspace. Turn it off with `cachly.postfach.hinweis`; with `cachly.quietMode` it shows in the status bar instead of a popup.

### 🔁 One memory for every AI tool
A lesson saved in one tool is recalled by the others, because they all read the same Brain. `npx -y @cachly-dev/mcp-server@latest autopilot` detects Claude Code, Cursor, GitHub Copilot, Windsurf, Cline, Continue.dev, Zed, Codex CLI, Gemini CLI, Google Antigravity, Grok Build, OpenCode and Hermes Agent and writes the MCP config for all of them at once.

### 🔧 One click when a key is rejected
The status bar says what is wrong (unknown key, removed key, wrong Brain ID). One click fixes it with a new sign-in, or with the Brain ID that belongs to your key.

### 💾 Keep your trial Brain
Once a trial Brain holds 5 lessons, the Brain panel offers **Save to free account**. One sign-in moves the Brain and its lessons into your account.

### 🚀 One-Click Sign-in & Setup
Click **Connect Brain** in the Cachly Brain sidebar and sign in once in the browser (GitHub, Google or e-mail). The Free plan needs no credit card.

---

## Tools your AI gets

Copilot Agent Mode and Cursor talk to the hosted server and get these 24 tools:

| Area | Tools |
|------|-------|
| Session | `session_start` (briefing), `session_end`, `session_handoff` |
| Lessons | `learn_from_attempts`, `smart_recall`, `recall_best_solution`, `causal_trace`, `brain_predict`, `brain_search` |
| Notes and context | `remember_context`, `recall_context`, `forget_context`, `list_remembered` |
| Team | `team_learn`, `team_recall`, `agent_inbox` (messages between AI tools) |
| Cache | `cache_get`, `cache_set`, `semantic_search` |
| Roadmap | `roadmap_add`, `roadmap_list`, `roadmap_next`, `roadmap_update` |
| Health | `brain_doctor` |

The local server (`.mcp.json` for Claude Code, Windsurf and every other tool) lists 28 entries: the 24 above, `autopilot`, `brain_from_git` and `index_project` (they read files on your machine) and `cachly_tool`, which runs 97 further tools by name. The full catalog is in the [MCP server README](https://github.com/cachly-dev/cachly-mcp#readme).

---

## With vs. Without the Extension

| Situation | Without extension | With extension |
|-----------|-------------------|----------------|
| Is my Brain actually working? | No idea | `🧠 42 lessons ✅` in status bar |
| Did the AI just learn something? | Check terminal logs | Panel updates live |
| How often was a lesson reused? | Invisible | Recall count in the health panel |
| MCP server disconnected | Silent failure | Clear nudge + fix instructions |
| What has my AI learned? | Can't see it | Full lessons list in editor |
| Brain storage full? | Surprise error | Warning in panel |
| Quick lesson search | Open terminal | In-editor quick recall |

---

## Who This Is For

- **GitHub Copilot + VS Code users:** make Copilot actually remember across sessions
- **Developers with multiple active projects:** one Brain per project, all visible in one panel
- **Teams using cachly:** each member sees their own Brain health
- **Anyone using the cachly MCP server:** the extension is the companion UI

---

## Commands

| Command | What it does |
|---------|-------------|
| `Cachly: Show Brain Health` | Open the full health panel with stats, storage, recalls |
| `Cachly: Show Lessons` | Browse all stored lessons with severity + topic tags |
| `Cachly: Recall Lessons for This File` | Surface Brain lessons relevant to your active file |
| `Cachly: Save Lesson` | Capture any solution or insight directly from the editor |
| `Cachly: Show Repo Insights` | Show which files were fixed again and again in the last 30 commits (local) |
| `Cachly: Repo X-Ray (no account)` | The same for the last 100 commits, with the counting of `cachly xray` (local, no key) |
| `Cachly: Refresh Brain` | Manually trigger a Brain sync |
| `Cachly: Setup Brain` | Run the guided setup and sign-in |
| `Cachly: Link Account` | Connect an existing cachly account to this VS Code instance |

---

## Extension Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `cachly.apiKey` | empty | API key from [cachly.dev](https://cachly.dev) (auto-set by `npx -y @cachly-dev/mcp-server@latest autopilot`) |
| `cachly.instanceId` | empty | Brain instance ID (auto-set by `npx -y @cachly-dev/mcp-server@latest autopilot`) |
| `cachly.apiUrl` | `https://api.cachly.dev` | Address of your own server, if you run one (see [Your own server](#your-own-server)) |
| `cachly.refreshInterval` | `300` | Auto-refresh interval in seconds |
| `cachly.quietMode` | `false` | Suppress proactive popups while keeping status bar and Brain panel active |
| `cachly.repoInsights` | `true` | On the first start in a Git project, show once which files were fixed again and again |
| `cachly.ambientLearning` | `true` | Enable automatic pattern detection and lesson prompts |
| `cachly.codeLens` | `true` | Show Brain lesson hints at the top of matching files |
| `cachly.postfach.hinweis` | `true` | Notify when another AI tool or a teammate leaves a message for this editor (checked once a minute) |
| `cachly.postfach.name` | empty | Inbox name this window reads. Empty: `copilot` in VS Code, `cursor` in Cursor, `windsurf` in Windsurf |
| `cachly.telemetry.enabled` | `false` | Share usage statistics (see Privacy) |

### Your own server

You run cachly yourself? Set `cachly.apiUrl` in your user settings to its address, for example `https://brain.example.com`. The extension, the hooks for Claude Code and Copilot, the Git hook, the CI files and the MCP server then use this address instead of the cachly cloud.

- **Projects that are already set up** switch to the new address by themselves.
- **Only your user settings count.** If just a project, a workspace file or a dev container names the server, cachly sends nothing and asks you. Otherwise a cloned repository could redirect your API key.
- **`http://`** works only for `localhost` and private networks, for example `http://192.168.1.20:8080`. If an address cannot work, cachly sends nothing and tells you.
- **Other tools you connected with `npx`:** run the command again with your address: `npx -y @cachly-dev/mcp-server@latest autopilot --api-url https://brain.example.com`.

---

## Privacy

**Usage statistics are off by default.** The extension sends a usage event only if you turn on `cachly.telemetry.enabled` and telemetry is on in VS Code (`telemetry.telemetryLevel` is `all`). Turning either one off takes effect at once.

An event holds its name (for example `vscode_setup_completed`), sometimes a keyword for the result, the extension version, your editor and its version, your Brain ID and your API key, so it is counted for your account. Never file names, file contents or code.

This setting covers the extension only. The cachly MCP server that your AI tools start and the Claude Code hooks report their own usage events. To turn those off, set the environment variable `CACHLY_NO_TELEMETRY=1`.

Details: [Privacy policy](https://cachly.dev/legal/privacy).

---

## Pricing

The extension is **free**. It connects to your cachly Brain:

| Plan | Price | People | What you get |
|------|-------|--------|--------------|
| **Free** | €0 | 1 person | 1 Brain, 50 active lessons, 500 recalls a month |
| **Solo** | €9.90/month | 1 person | Up to 3 Brains |
| **Team** | €15 per seat/month | from 2 seats | Up to 10 Brains |
| **Business** | €29 per seat/month | from 10 seats | Up to 25 Brains, SSO |

Prices include 19 % VAT. Free needs a sign-in, but no credit card. Solo and Team start with 14 days free, no card needed. Business starts with 7 days for €0 and needs a card. Current plans and limits: [cachly.dev/pricing](https://cachly.dev/pricing?utm_source=vscode-marketplace&utm_medium=readme&utm_campaign=extension-pricing).

✅ All plans: **German servers · GDPR-compliant**

---

## The Full cachly Ecosystem

| Tool | What it does |
|------|-------------|
| **This extension** | Brain panel inside VS Code |
| **[`npx -y @cachly-dev/mcp-server@latest autopilot`](https://www.npmjs.com/package/@cachly-dev/mcp-server)** | One-command setup for all editors |
| **[`@cachly-dev/mcp-server`](https://www.npmjs.com/package/@cachly-dev/mcp-server)** | The Brain backend. Works in Claude Code, Cursor, GitHub Copilot, Windsurf, Cline, Continue.dev, Zed, Codex CLI, Gemini CLI, Google Antigravity, Grok Build and OpenCode |
| **[`@cachly-dev/openclaw`](https://www.npmjs.com/package/@cachly-dev/openclaw)** | Cut LLM costs with semantic caching |
| **[`@cachly-dev/cli`](https://www.npmjs.com/package/@cachly-dev/cli)** | Terminal CLI for Brain management |

**Supported editors (via MCP server):** GitHub Copilot · Claude Code · Cursor · Windsurf · Cline · Continue.dev · Zed · Codex CLI · Gemini CLI · Google Antigravity · Grok Build · OpenCode

---

## More from the makers of cachly

- **[cachly.dev](https://cachly.dev)**: shared memory for AI coding tools. Explain it once, every AI knows it.
- **[openben.dev](https://openben.dev)**: Ben, search reranking on ordinary CPU cores, without a GPU.
- **[opencachedb.dev](https://opencachedb.dev)**: openCacheDB, one engine for your event and usage data.

---

## Guides & Blog

- **[How to give GitHub Copilot persistent memory](https://cachly.dev/blog)**: VS Code + cachly setup
- **[Windsurf persistent memory](https://cachly.dev/blog/windsurf-persistent-memory)**: full walkthrough
- **[Cline MCP memory](https://cachly.dev/blog/cline-mcp-memory)**: stop re-explaining everything
- **[cachly.dev/docs](https://cachly.dev/docs/ai-memory)**: Full documentation

---

## Links

- 🌐 [cachly.dev](https://cachly.dev?utm_source=vscode-marketplace&utm_medium=readme&utm_campaign=extension): Dashboard & free Brain signup
- 📦 [MCP Server on npm](https://www.npmjs.com/package/@cachly-dev/mcp-server): The Brain backend
- 📖 [Docs](https://cachly.dev/docs/ai-memory): Full documentation
- 💬 [GitHub Issues](https://github.com/cachly-dev/cachly-vscode/issues): Bug reports & feature requests
- ⭐ [Star on GitHub](https://github.com/cachly-dev/cachly-vscode): If this saves you time, a star means a lot!

---

<p align="center">
  <a href="https://cachly.dev?utm_source=vscode-marketplace&utm_medium=readme&utm_campaign=extension-bottom">
    <strong>→ Get your free Brain at cachly.dev: no credit card, no expiry</strong>
  </a>
</p>
