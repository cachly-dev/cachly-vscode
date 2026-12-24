# 🧠 cachly Brain: VS Code Extension

> **Explain it once. Every AI knows it.**  
> The bug you fixed. Why you chose Postgres. The deploy step that always breaks, and everything your teammates learned. cachly keeps your project's rules, decisions and fixes, so they stay when someone leaves the team and every AI tool reads them. Claude and ChatGPT remember your preferences; cachly keeps what your project has learned.
>
> **Instant value from second 1, even before signing in.** Open any repo with `CLAUDE.md`, `.cursorrules`, `AGENTS.md`, `SKILL.md` or `copilot-instructions.md` and the built-in offline scanner highlights leaked secrets, hidden prompt injections, invisible Unicode and dead paths with zero network calls.
>
> **Free forever for solo projects.** Sign in once in the browser (GitHub, Google or e-mail). The Free plan includes 1 Brain and 500 recalls/month with no credit card. Paid Team (€15/seat, from 2 seats) starts with 14 days free, no card needed. Business (€29/seat, SSO) starts with a 7-day trial and needs a card. Hosted in the EU (Germany). By default, no generative AI model reads or rewrites your lessons. A small ranking model in the EU only scores them.

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=cachly-dev.cachly-brain">
    <!-- Version NICHT eintippen: hier stand v0.9.7, waehrend die Erweiterung
         bei 0.12.4 war. Eine Zahl an zwei Orten laeuft auseinander, und eine
         drei Nebenversionen alte Zahl liest sich wie ein verlassenes Projekt.
         Diese Badges holen die Zahl beim Marketplace.

         NICHT shields.io benutzen: dessen visual-studio-marketplace-Badges
         sind abgekuendigt. Sie antworten mit HTTP 200 und zeigen dann das Wort
         "retired" an — am 17.08.2026 abgerufen und genau so gesehen. Ein
         Statuscode ist kein Beleg dafuer, dass etwas Sinnvolles im Bild steht.
         vsmarketplacebadges.dev liefert die echte Zahl (gepruefte Antwort:
         v0.12.3, also der veroeffentlichte Stand). -->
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

---

## See it in action

![The Lessons view inside VS Code, listing stored lessons such as cache:stampede and git:force-push-safety across the full width of the panel](https://cachly.dev/screenshots/vscode/shot3-lesson-card.png)

*The Lessons view: every stored lesson, full width, with its severity, recall count, and the date it was learned.*

![The Cachly Brain extension running inside VS Code, with the Brain status visible in the status bar, bottom-right](https://cachly.dev/screenshots/vscode/shot1-hero.png)

*The extension running inside VS Code: the Brain status is always visible in the status bar, bottom-right.*

![The Cachly Brain status bar zoomed in, showing the lesson count and the recall count](https://cachly.dev/screenshots/vscode/shot2-statusbar.png)

*The status bar zoomed in: `Brain: 16 lessons · 0/500 recalls`, the honest state of a freshly set up Brain seeded with the starter lesson set, not an error.*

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
🧠 Brain: 42 lessons · 120 recalls
```
Visible every second you're coding. Click to open the full panel. Zero effort, zero noise.

### 🛡️ Offline AI Rule Security Scanner *(works without login, 0 network calls)*
Automatically scans `CLAUDE.md`, `.cursorrules`, `AGENTS.md`, `SKILL.md`, and `copilot-instructions.md` locally as you open or edit them, catching leaked secrets (always redacted), hidden HTML comment directives, invisible Unicode Tag/BiDi characters, `--no-verify` hook bypasses, `curl|sh`, and dead file paths right in VS Code's Problems panel with 1-click Quick Fixes.

### 📂 Activity Bar Sidebar & Native Instant MCP
Open **Cachly Brain** right in the VS Code Activity Bar:
- **For This File:** matching team lessons & active rule-audit alerts for your open tab
- **Team Brain:** all lessons with author attribution, severity, and recall count
- **Quick Actions:** 1-click **Import from Git History**, **Save Selection as Lesson** (also in editor right-click menu), **Invite Teammate (1-command join)**, and **Brain Doctor**
- **Native MCP Server Provider (VS Code 1.99+ and Cursor):** registers `https://mcp.cachly.dev/mcp` directly with Copilot Agent Mode, and with Cursor's Agent through Cursor's own API, without npx, terminal commands or files added to your repo. In Windsurf the extension adds a `cachly` entry to `~/.codeium/windsurf/mcp_config.json`.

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
Click **Connect Brain** in the Cachly Brain sidebar: sign in once in the browser (GitHub, Google or e-mail), free plan with no credit card. Team starts with 14 days free, no card needed; Business starts with a 7-day trial and needs a card.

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

## Setup in 20 seconds

**Step 1: Install this extension** from the Marketplace. Your AI rule files (`CLAUDE.md`, `.cursorrules`, `AGENTS.md`) are scanned offline right away.

**Step 2: Open the Cachly Brain icon** in the Activity Bar and click **Connect Brain (Free Plan)**.

**Step 3, optional (other AI tools):** Connect Claude Code, Cursor, JetBrains, Windsurf, Codex CLI, Gemini CLI, Antigravity, Grok Build, OpenCode or Hermes Agent to the exact same EU Brain anytime with `npx -y @cachly-dev/mcp-server@latest autopilot`.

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

The canonical command-to-capability map for this extension is generated from
[`../../CACHLY_CAPABILITIES.json`](../../CACHLY_CAPABILITIES.json) and rendered in
[`../../docs/generated/surface-parity.md`](../../docs/generated/surface-parity.md).

| Command | What it does |
|---------|-------------|
| `Cachly: Show Brain Health` | Open the full health panel with stats, storage, recalls |
| `Cachly: Show Lessons` | Browse all stored lessons with severity + topic tags |
| `Cachly: Recall Lessons for This File` | Surface Brain lessons relevant to your active file |
| `Cachly: Save Lesson` | Capture any solution or insight directly from the editor |
| `Cachly: Refresh Brain` | Manually trigger a Brain sync |
| `Cachly: Setup Brain` | Run the guided setup and sign-in |
| `Cachly: Link Account` | Connect an existing cachly account to this VS Code instance |

---

## Extension Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `cachly.apiKey` | empty | API key from [cachly.dev](https://cachly.dev) (auto-set by `npx -y @cachly-dev/mcp-server@latest autopilot`) |
| `cachly.instanceId` | empty | Brain instance ID (auto-set by `npx -y @cachly-dev/mcp-server@latest autopilot`) |
| `cachly.refreshInterval` | `300` | Auto-refresh interval in seconds |
| `cachly.quietMode` | `false` | Suppress proactive popups while keeping status bar and Brain panel active |
| `cachly.ambientLearning` | `true` | Enable automatic pattern detection and lesson prompts |
| `cachly.codeLens` | `true` | Show Brain lesson hints at the top of matching files |
| `cachly.postfach.hinweis` | `true` | Notify when another AI tool or a teammate leaves a message for this editor (checked once a minute) |
| `cachly.postfach.name` | empty | Inbox name this window reads. Empty: `copilot` in VS Code, `cursor` in Cursor, `windsurf` in Windsurf |

---

## Pricing

The extension is **free forever**. It connects to your cachly Brain:

| Plan | Price | People |
|------|-------|--------|
| **Free** | €0 | 1 person, one Brain, 500 recalls a month |
| **Solo** | €9.90/month | 1 person |
| **Team** | €15 per seat/month | from 2 seats |
| **Business** | €29 per seat/month | from 10 seats, with SSO |

Current plans and limits: [cachly.dev/pricing](https://cachly.dev/pricing).

✅ All plans: **German servers · GDPR-compliant · No credit card for Free**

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
- 💬 [GitHub Issues](https://github.com/cachly-dev/sdk-vscode/issues): Bug reports & feature requests
- ⭐ [Star on GitHub](https://github.com/cachly-dev/sdk-vscode): If this saves you time, a star means a lot!

---

<p align="center">
  <a href="https://cachly.dev?utm_source=vscode-marketplace&utm_medium=readme&utm_campaign=extension-bottom">
    <strong>→ Get your free Brain at cachly.dev: no credit card, no expiry</strong>
  </a>
</p>
