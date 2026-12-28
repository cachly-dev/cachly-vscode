# Changelog – Cachly Brain VS Code Extension

---

## [0.14.8] - 2026-12-28

### Security

- **Text from others stays plain text in messages.** VS Code turns `[text](command:...)` inside a message into a link that runs a command when you click it. Lessons and inbox messages are written by everyone who can write to your Brain, and their text was shown as it came. Now it can no longer become a link. The same goes for compiler errors and file names from the project.

### New

- **Repo Insights: the first start in a Git project now shows something about your project.** The extension reads the last 30 commits on your computer and shows once which files were fixed again and again, for example "3 recurring trouble spots found in your repo". One click saves them as lessons in your Brain, and the card shows the exact text first. The scan needs no sign-in and no network, and its result leaves your computer only if you click. While the card is open, the setup message waits until the next start. `Cachly: Show Repo Insights` brings the card back, the setting `cachly.repoInsights` turns it off.
- **`Cachly: Repo X-Ray (no account)`** reads the last 100 commits on your computer and shows up to five files that were fixed again and again. It counts exactly like `npx -y @cachly-dev/mcp-server@latest xray` in a terminal. It needs Git, but no key and no Node.js, and it sends nothing until you click Save.
- **You see when your Brain helps.** When your AI brings back a lesson, the status bar says so for ten seconds, for example `cachly: brought back 3 lessons (docker:layer-cache +2)`. The extension reads this from the recall counters of your 50 most used lessons at each refresh, every 5 minutes by default. A recall by a teammate counts too.
- **One hint, once.** The message after your first setup, or a message at your first hit, has a button "Open Brain panel". It comes once per installation, whichever happens first: not again in a second window, not together with the Repo Insights card, the setup message or the welcome message, and not by itself in `cachly.quietMode`.
- **Lessons of other projects stay out at your files.** With one Brain for several projects, lessons of all of them turned up there. Lessons you save in VS Code now carry the Git project they were learned in. "For This File", CodeLens, the warning when you open a file, "Recall Lessons for This File", Project Memory and `@cachly` leave out lessons of other projects and say how many, for example `2 of other projects kept out (shop 2)`. A lesson is left out only with proof, by the same rule as in the cachly MCP server 0.14.85. `Cachly: Show Lessons` always lists every project, and `@cachly scope=all <question>` searches all of them. Not separated yet: the rule files for Copilot and Cursor (`cachly.regelwissen`), because the server writes that text.

### Changed

- **The status bar shows only what was counted,** for example `Brain: 65 lessons · 12/500 recalls`. A number that is still zero is left out. The tooltip says in one sentence what the numbers mean, and names your project when lessons of other projects are left out.
- **One click opens the Brain panel at once,** with the last known numbers. Before, nothing happened until the server had answered.
- **Setup ends with one message.** With GitHub or a test Brain it used to be two.

### Fixed

- **Lessons you saved before signing in reach your Brain right after setup.** Before, they could wait up to five minutes.
- **Unlimited plans: recalls are labeled "this month".** The Brain panel called them "all-time", but the server counts them per month.

---

## [0.14.7] - 2026-12-26

### Security and privacy

- **Usage statistics are off until you turn them on.** The extension used to send usage events without asking, even with telemetry switched off in VS Code. Now it sends them only if telemetry is on in VS Code and you turn on the new setting `cachly.telemetry.enabled`. Turning either one off takes effect at once, and a project cannot turn it on for you. The cachly MCP server and the Claude Code hooks have a switch of their own: the environment variable `CACHLY_NO_TELEMETRY=1`.
- **If you turn usage events on,** they now also cover the setup offer, the browser sign-in (started, finished, failed and why) and the first recall that found something. No file names, no code.
- **Self-hosted: your API key, prompts and commits now go only to your server.** With your own address in `cachly.apiUrl`, six parts still used the cachly cloud. All six are fixed:
  - **The Claude Code and Copilot hooks** sent every prompt and your API key to `api.cachly.dev`.
  - **The Git hook** sent your API key, the commit message and the file names there at every commit.
  - **The CI files** sent your API key and the text of the pull request there. They now contain `api-url`.
  - **Copilot and Cursor** sent your API key to `mcp.cachly.dev`. With your own server, they now start the cachly tools on your computer, and these talk only to your server.
  - **A typo in the address, or `http://` in your own network,** made the extension use `api.cachly.dev` without a warning. `http://` now works for `localhost` and private networks. If an address cannot work, nothing is sent and the status bar says "check server address".
  - **An address that only your project names** (in `.vscode/settings.json`, a workspace file or a dev container) has not counted since 0.14.3, and everything went to `api.cachly.dev` without a warning. The extension still does not use it, because a cloned repository could redirect your API key. But now it sends nothing until you decide.
- **Self-hosted: projects that are already set up are fixed by themselves.** At the next start, the extension puts your address into their hooks, CI files and MCP files and tells you which files it changed. If they are in Git, commit the change. **To be safe, create a new API key on your server:** the old one may have reached the cachly cloud.
- **Safer inbox messages:** more invisible characters, look-alike brackets and fake system tags are removed or made harmless before a message reaches your chat.

### New

- **New view "Cachly · Project Memory" in the sidebar:** it checks your account, the project and memory access with a real test recall, and shows the lessons it found. "Repair connection" fixes the first step that fails. "Use in agent context" puts the lessons into your AI chat. Nothing is sent by itself.
- **You see when your Brain helps:** Claude Code shows one line when cachly brings back a lesson, for example `✓ Cachly Memory (2026-12-03 · docker:layer-cache +2)`.
- **Prompts in Japanese, Korean and Chinese bring back lessons** in Claude Code and Copilot. Before, the hooks found nothing for them.
- **Your critical rules come back after `/compact`** in Claude Code, in front of the briefing.
- **New rule files tell your AI to save a correction right away**, so it is shown at the start of every later session.

### Easier setup

- **Browser sign-in waits 30 minutes instead of 10**, as long as the code is valid. If it ends without success, the message says why and offers "Try again".
- **Trial Brain: "Link account" stays in the status bar** from the first lesson until you link an account. The pop-up is gone.
- **Link Account with a key in the folder settings:** one click removes that key and linking goes on. Before, it stopped there.
- **The setup message comes back at the next start** until setup is done. A window without a folder gets one hint with an "Open Folder" button.
- **Shorter Marketplace page** with current plan limits and working links to the public repository.

### Fixed

- **A full disk or a second window no longer leaves half a file** in `.claude/settings.json`, the hook files and the Git hook.
- **Your files stay as you wrote them.** `.claude/settings.json` with comments is no longer rewritten without them, and text such as `"Bash(echo [x,])"` keeps its comma. Files with a byte order mark are read instead of being reported as broken.
- **Your own start command, `env` and fields on the cachly entry in `.mcp.json` stay.**
- **No double hooks** when you added your own hook to the cachly group in `.claude/settings.json`.
- **Offline lessons arrive exactly once.** When a trial Brain was replaced while the queue was being sent, lessons could arrive twice. A lesson saved during sending could get lost.
- **A replaced trial Brain stays replaced.** At startup, the ID of the deleted Brain could be written back into `.vscode/settings.json`. Lessons then stayed on your computer.
- **New Git hooks keep file names with umlauts and commas.**
- **The Git hook follows the project to a new Brain.** Before, new commits still went to the old one.
- **"Invite Teammate" works with your own server:** the copied command contains its address.

---

## [0.14.6] - 2026-12-14

- **Saving after your access ended is no longer called "offline":** the lesson stays on your computer, the message says that reading still works, and one click links your account or signs you in. Before, it read "queued offline, will retry automatically" and never worked.
- **The extension now sets up the cachly tools in Cursor and Windsurf:** Cursor ignores the VS Code MCP provider, so the extension registers the hosted server through Cursor's own API (no config file). Windsurf reads only `~/.codeium/windsurf/mcp_config.json`, so the extension adds a `cachly` entry there (no API key in it, other servers and an existing `cachly` entry stay as they are). Restart Windsurf to load it.
- **A rejected key now says why, with one click to fix it:** the status bar, a notification and the Brain panel distinguish unknown key, removed key, expired key, moved trial Brain and wrong Brain ID. Before, every 401 or 403 read "expired or revoked". "Reconnect" starts the sign-in directly. For a wrong Brain ID, "Fix Brain ID" switches the workspace to the Brain stored next to your key.
- **Keys bound to one Brain can finish setup:** they used to end in "Sign out & reconnect".
- **Trial Brain:** from 5 lessons on, the Brain panel shows "Save your Trial Brain (X lessons learned)" with a one-click link to a free account.
- **Inbox messages arrive within about a second:** the extension now keeps a live connection to the cachly inbox stream, so a message another AI tool or a teammate leaves for this editor shows up at once instead of up to a minute later. If the stream is unavailable (HTTP 404 or 429, no network), it falls back to the old once-a-minute check and reconnects on its own with a growing delay (5 s up to 5 min).
- **New button "Open in chat" on inbox notifications:** it fills your chat input with the framed message; you press Enter yourself. Messages tagged as a handoff read "New handoff from ...". If your editor does not know the chat command, the text goes to the clipboard and the status bar says so. "Copy for chat" and "Dismiss" stay.
- Nothing is sent to a chat by itself.

---

## [0.14.5] – 2026-12-08

- **GitHub Copilot now gets the session briefing and per-prompt lessons:** the extension writes `.github/hooks/cachly-ambient.json`. VS Code does not read the Claude hooks by default, so installs from the Marketplace alone had none in Copilot.

---

## [0.14.4] – 2026-12-08 — *"Native GitHub Copilot Agent Mode MCP"*

- **Fixed native GitHub Copilot MCP registration:** Declared `contributes.mcpServerDefinitionProviders` (`cachly.brain.remoteMcp`) in `package.json` so VS Code 1.99+ Copilot Agent Mode actually registers `https://mcp.cachly.dev/mcp` instead of silently throwing and dropping the provider.

---

## [0.14.3] – 2026-12-08 — *"Security, stability & onboarding hardening"*

- **Fixed hang on untitled/virtual tabs:** `findGitRoot()` now immediately returns `undefined` on non-absolute or non-`file:` paths instead of spinning infinitely when an `Untitled-1`, diff, or Output tab is focused.
- **Fixed `Cachly: Import Lessons from Git History`:** Now resolves the bundled hook from `hooks/` (instead of nonexistent `dist/hooks/`), uses the effective git-root instance ID, hides the Windows console window, and handles spawn errors/timeouts cleanly.
- **Security — locked `cachly.apiUrl` to application scope & HTTPS:** Prevents cloned repositories' `.vscode/settings.json` from overriding `cachly.apiUrl` to exfiltrate API keys or GitHub OAuth tokens; rejects non-HTTPS remote URLs.
- **Security — validated `cachly.instanceId` & hardened hook escaping:** Rejects invalid `instanceId` values before writing workspace/hook/CI files and escapes line terminators (`\r`, `\n`, `\u2028`, `\u2029`) in `.claude/hooks/*.mjs`.
- **Fixed onboarding without open folder & Reconnect:** `finishSetup()` persists `instanceId` globally (preventing crashes when no folder is open and clearing stale IDs on Reconnect).
- **Fixed broken links & MCP auto-wiring:** Updated dead `/dashboard`, `/instances/team`, and `/docs/gitlab` links; `checkMcpSetupAndNudge` now checks for an actual `cachly` entry instead of skipping projects that already configure other MCP servers; `saveSelectionAsLesson` now uses `apiPost()` with 409/404/offline-queue handling.

## [0.14.2] – 2026-12-06 — *"A lesson the server refuses stays refused, and you are told once."*

- When the cachly API answers HTTP 409 to a lesson (a topic that already exists as a team lesson, or a lesson from another writer whose outcome you tried to change), the lesson is no longer put in the offline queue. Until now it stayed there and was sent again at every sync, for ever. You see the server's sentence once; the rest of the queue is still sent.
- `@cachly /save` shows the server's sentence instead of "HTTP 409".
- Not covered: the same refusal in other editors (JetBrains) and the Obsidian plugin is is handled in the Obsidian plugin release; JetBrains is unchanged.
- No change to commands or the rule check.

## [0.14.1] – 2026-12-04 — *"Linking a test Brain is one click away"*

- **With a test key (`cky_trial_…`) the "First Brain hit" notification has a Link Account button.** The status bar tooltip also says that the Brain is not linked to an account yet.
- **The question about linking an account comes at 5 lessons instead of 100.** So it comes while the Brain is still new.
- Texts no longer promise a 14-day trial when none was granted. After a trial ends, the message says the Brain stays on the free tier and that its key is tied to this machine.
- Bundled Claude Code hook: same as `@cachly-dev/mcp-server` 0.14.7.
- No change to commands or the rule check.

## [0.14.0] – 2026-12-03 — *"A message from another AI tool shows up in your editor"*

- **New: a notification when another AI tool or a teammate writes to this editor.** Once a minute the extension checks the team Brain's inbox. For each new message you see "📬 New message from <sender>" with two buttons: **Copy for chat** puts the whole message on the clipboard, framed as data and not as instructions, for you to paste into Copilot Chat, Cursor or Windsurf; **Dismiss** closes it. Nothing is sent to a chat by itself.
  - Each message notifies once per machine and workspace, also after reloading the window. More than 3 at once become one notification.
  - Inbox name: `copilot` in VS Code, `cursor` in Cursor, `windsurf` in Windsurf. Change it with `cachly.postfach.name`. Other tools send to it with `agent_inbox(action="send", to="<name>")` (`@cachly-dev/mcp-server` 0.13.0 or later).
  - Turn it off with `cachly.postfach.hinweis: false`. Without a connected Brain the extension does not ask.
  - With `cachly.quietMode` on there is no popup: the message shows in the status bar for 5 minutes and stays unread, so a new window shows it again.
- No change to commands or the rule check.

## [0.13.3] – 2026-12-03 — *"An idle Claude Code session can wake up when mail arrives"*

- **The bundled Claude Code hook can name the wake command.** Only with `CACHLY_POSTFACH_WECKEN=1`: then the session start says how to run `postfach warten` in the background, so an idle session reports a new message from another AI tool by itself. Without the switch, nothing changes. Same hook as `@cachly-dev/mcp-server` 0.14.0.
- No change to commands, settings or the rule check.

## [0.13.2] – 2026-12-03 — *"Inbox messages stay out of your lesson block"*

- **The bundled Claude Code hook no longer shows messages between AI tools as lessons.** They arrive only through the 📬 block. Same hook as `@cachly-dev/mcp-server` 0.13.0.
- No change to commands, settings or the rule check.

## [0.13.1] – 2026-12-03 — *"Messages from your other AI tools reach every open session"*

- **The bundled Claude Code hook keeps the inbox read state per session.** Until 0.13.0 one pointer per machine decided: with several Claude Code sessions open, only the first to ask saw a message. Now every running session sees each message once, marked "also shown in N other sessions". Same hook as `@cachly-dev/mcp-server` 0.12.0.
- No change to commands, settings or the rule check.

## [0.13.0] – 2026-12-03 — *"Your rule files, checked before you sign in"*

- **AI rule files are checked on your computer, without sign-in and without network.** When you open or edit `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `SKILL.md`, `copilot-instructions.md`, `.cursor/rules/*`, `.github/instructions/*` or `.windsurf/rules/*`, the extension marks leaked keys, hidden instructions in HTML comments, invisible Unicode characters, commands that send `.env` files away, `curl … | bash` installers, hook bypasses (`--no-verify`) and paths to files that no longer exist.
  - The rules come from [`@cachly-dev/audit-rules`](https://www.npmjs.com/package/@cachly-dev/audit-rules) 0.2.0 itself, not from a copy written by hand. The same file gets the same rule numbers in the editor as with `npx @cachly-dev/audit-rules`.
  - Keys are never shown in plain text, only shortened (`AKIA***...***01 (len 20)`). cachly keys (`cky_live_`, `cky_trial_`) are recognised as SEC-008.
  - The check also runs while a folder is in Restricted Mode, before you trust it: a freshly cloned repository is exactly the case it is for. It only reads; nothing is written and nothing is sent.
  - A line can be excluded with `<!-- audit-rules-ignore: INJ-006 -->` directly above it.
  - Quick fixes: *What INJ-006 means and how to fix it* for every finding, and removing invisible characters in one step.
  - Off switch: setting `cachly.ruleAudit` in your user settings. A repository cannot switch the check off for itself while it is not trusted. Command: *Cachly: Scan AI Rule Files (local, offline)*.
- **New "Cachly Brain" sidebar in the Activity Bar** with three views: *For This File* (lessons and rule-file findings for the open tab), *Team Brain* (all lessons with author, severity and recall count) and *Quick Actions*. In Restricted Mode the sidebar says why cachly is paused and offers *Scan AI Rule Files* and *Trust this folder...*.
- **New commands:** *Save Selection as Lesson* (also in the editor's right-click menu), *Import Lessons from Git History*, *Invite Teammate (copy 1-command join)*.
- **VS Code 1.99 and later:** the extension registers the hosted EU MCP server (`https://mcp.cachly.dev/mcp`) with VS Code's own MCP support, so Copilot Agent Mode can use your Brain without `npx` and without a file in your project. Off switch: setting `cachly.remoteMcpProvider`. Older VS Code versions are unchanged.

## [0.12.26] – 2026-11-28 — *"Only say what is true, and switch every folder"*

- **The message about a removed trial Brain is now true.** "Stayed empty and unused for 14 days ... Nothing was lost" appears only when the server confirms that its cleanup job removed the Brain (field `grund: "leer_abgeraeumt"` in the 404 answer). Otherwise the extension says: "Your trial Brain <id> no longer exists. cachly created a new, empty Brain for you." The failure messages no longer claim a reason either.
- **Workspaces with several folders:** after a new Brain was created, every folder whose setting, `.vscode/settings.json`, `.mcp.json` or `.vscode/mcp.json` held exactly the old id now points to the new one, not only the active folder. Folders with another id stay untouched.

## [0.12.25] – 2026-11-28 — *"A removed trial Brain does not leave you stuck"*

- **If your saved Brain was deleted, the extension now says so and acts the same way as the MCP server and the JetBrains plugin.** Since 2026-11-28 the server deletes trial Brains that are 14 days old, were never used and are empty. Until now the extension then showed "Setup needed" and kept your lessons on your computer with the message "The server did not accept your key or Brain".
  - **Trial key (`cky_trial_`):** once per VS Code window the extension asks the server for a new, empty Brain, saves its id where the old one was (setting, `.vscode/settings.json`, and `~/.cachly/credentials.json` only if it held exactly the old id) and sends the lessons that were waiting. One short message explains what happened. If the server refuses (sign-in needed, plan limit, no network), you get a message with the next step; there is no second try in that window and the lessons stay on your computer.
  - **Registered key:** the extension never creates a Brain by itself. It says "The Brain <id> no longer exists in your account." with the buttons "Open dashboard" and "Connect Brain".
  - 401 and 403 are unchanged: "The server did not accept your key or Brain".


## [0.12.24] – 2026-11-27 — *"The yellow c. is back"*

- **The yellow "c." is back as the logo.** The extension icon matches cachly.dev again. Behaviour is unchanged.

## [0.12.23] – 2026-11-27 — *"The light mark"*

- **New mark: a light "c." with a green dot (no more orange).** The extension icon matches cachly.dev, the JetBrains plugin and the READMEs. Behaviour is unchanged.

## [0.12.22] – 2026-11-21 — *"No account in an empty window"*

- **An empty VS Code window no longer creates a test account.** Until now the extension asked the server for a test Brain two seconds after start, even when no folder was open. Automatic installs (marketplace scanners, containers) open only an empty window, so each one left an account and a Brain that nothing was ever connected to. Now the extension waits until a trusted folder is open. If you open one later, it does the setup then, once.
- **The extension reports how the connection to your AI editor ended.** After writing the MCP files it sends one event, `vscode_mcp_angebunden`, with a single keyword such as `mcp-json`, `vscode-mcp-json`, `kein-ordner` or `kaputt`. No paths, no names. `vscode_trial_started` is now sent when the server really created an account, not after the files were written.

## [0.12.21] – 2026-11-20 — *"The new mark, and a lesson at the end of the work"*

- **The extension icon is the cachly mark now.** The orange square with the "c." replaces the old violet lightning bolt, the same mark as on cachly.dev, in the MCP Registry and in the JetBrains plugin.
- **The Claude Code hooks the extension sets up ask for one lesson when real work ended without one.** After at least three file edits, a commit or a test run with no lesson saved, the stop hook sends Claude back once to save a single lesson with `learn_from_attempts`, or to say in one sentence that nothing reusable came out of it. At most every 20 minutes per session; `CACHLY_AUTO_LERNEN=aus` turns it off. Same hook bundle as MCP server 0.10.266.

## [0.12.20] – 2026-11-16 — *"Sign in once, and say so"*

- **The Marketplace text now says what happens on first start.** Since 2026-11-06 a new Brain needs a sign-in; the anonymous test Brain is switched off on the server. The description, the README and the "Connect your Brain" walkthrough still promised "Free trial without an account" and "creates a test Brain by itself". They now say: on first start the extension opens the browser once to sign in with GitHub, Google or e-mail, and a new account gets 14 days of the Solo plan. The extension's behaviour is unchanged; it already fell back to this sign-in.

## [0.12.19] – 2026-11-12 — *"Private lessons stay out of your prompt"*

- **The prompt hook no longer slips private or group-only lessons into your prompt.** The extension sets up the cachly hooks for Claude Code in `.claude/hooks/`. At the start of a session and on every prompt they add lessons that fit. Until now they picked from every lesson in the Brain, a colleague's private ones included. Now they show team-wide lessons only, the same rule as MCP server 0.10.250. The hook doesn't know who is asking, so group-only lessons stay out as well, also for members. A private lesson can still be read by its exact name with `recall_best_solution`.
- **An update now reaches projects that are already set up.** Until 0.12.18 a new hook bundle only got into a project when you ran "cachly: Setup" again; updating the extension left the old file in place. Now the extension replaces `.claude/hooks/cachly-ambient-einblendung.mjs` on start when it differs from the one it ships, in trusted folders only. It does not create hooks in projects that have none.
- The bundled hook is the one from MCP server 0.10.250.

## [0.12.18] – 2026-11-09 — *"Your key travels in the header, not in the body"*

- **The usage ping no longer puts your API key in the request body.** With "share usage statistics" on, the extension sends a usage event to `/api/v1/telemetry/mcp`, and the key lets the server count it for your account. Until now the body held that key in the field `api_key`. Now the key travels only in the `Authorization: Bearer` header, like every other call to the API. Without a key, no header is sent. The event itself is unchanged.

## [0.12.17] – 2026-11-05 — *"A project setting can no longer reach your git hook"*

- **Security: the git hook only accepts a plain instance id.** The extension writes the Brain instance id into `.git/hooks/post-commit`, a shell script that runs on every commit, also outside VS Code. The id can come from `cachly.instanceId` in a project's `.vscode/settings.json`. A cloned repository could put shell commands there, and after you trusted the folder they would have run on every commit. Now the id may only contain letters, digits, `_` and `-`, the same rule as the MCP setup and the JetBrains plugin. Otherwise no hook is written and the log says why.
- Includes everything from 0.12.15 and 0.12.16, which did not reach the Marketplace.

## [0.12.16] – 2026-11-04 — *"Hook settings that work for your whole team"*

- **`.claude/settings.json` no longer contains a path of your machine.** The extension wrote the Claude Code hook commands with the absolute path of the project. That file is often committed, so the hooks broke for every teammate and after moving the folder. It now writes `node "${CLAUDE_PROJECT_DIR}/.claude/hooks/…"`, the same as the MCP setup 0.10.228. Older cachly entries are replaced; your own hooks stay.
- Includes everything from 0.12.15, which did not reach the Marketplace.

## [0.12.15] – 2026-11-03 — *"No token guess, no lost settings"*

Found by testers who walked the VS Code path for real, each finding checked by a second reviewer.

- **On Windows, your commits now reach the Brain.** The git hook called `npx` directly; on Windows that is `npx.cmd`, Node could not start it, and the error was swallowed, so no commit ever arrived. The hook (v4, the same as in the MCP setup 0.10.227) starts npm's `npx-cli.js` with the running `node`. Existing cachly hooks are upgraded the next time the extension sets up the project.
- **No token estimate anywhere.** The status bar suffix (`· 12.3k tok`), the tooltip line, the "First Brain hit … saved ~1,200 tokens" message and the "Est. tokens saved" card are gone. These were a fixed guess per recall, not a count. Lessons and recalls stay, and so do the measured hook numbers.
- **Your other MCP servers are safe.** A `.mcp.json` that cannot be read is no longer replaced; the extension warns and leaves it alone. Before, a file with a syntax slip lost every other server in it.
- **Files land in the folder you opened.** In a project inside a bigger git repository, the rule files went to the outer repository.
- **Comments in `.vscode/settings.json` stay.** The extension changes only its own value, and an empty file counts as `{}`.
- **The API key no longer travels with Settings Sync** (`cachly.apiKey` has machine scope).
- **Saving a lesson that the server rejects (401, 403, 404) says so,** with a Connect button, instead of "queued, will retry automatically" forever.
- **Connect with a different account works.** It used to reuse the old silent paths and changed nothing.
- **No "trial started" message without a Brain.** If no Brain ID came back, you get a warning with Retry.
- **CI setup reads the host from `origin` correctly,** also in worktrees and submodules.
- **Walkthrough texts match what happens:** the test Brain is created on start, and the status bar shows "Brain: N lessons · X recalls".

## [0.12.14] – 2026-11-02 — *"Your AI files arrive with your first project folder"*

- **If no folder was open at the first start, the extension now writes the AI files later.** It writes `.mcp.json`, `.vscode/mcp.json`, `CLAUDE.md` and the other files that tell your AI to check your Brain first. Until now it remembered this step as done even when nothing was written, so opening a project later changed nothing. Now the next start with an open, trusted folder writes them.

## [0.12.13] – 2026-11-02 — *"Counted facts only: no money, no time-saved guess"*

- **The extension no longer shows any money amount or "developer time saved" estimate.** A user saw "Cost saved: €1,000,000" in the panel. That number came from a guess (30–240 minutes per reused lesson, times an hourly rate) and did not hold up.
- Removed: the "Developer time saved" and "Cost saved" rows in the Brain Health panel, the cost line in the @cachly chat status, the dollar amount in the first-hit message, and the setting `cachly.showCostSaved` (it had no effect on the status bar for some time).
- Kept: counted facts (lessons, recalls, reuse by teammates in %, time to first payoff) and the token estimate, labelled as an estimate (about 1,200 tokens per reused lesson), without any currency.

## [0.12.12] – 2026-10-23 — *"A new Brain starts with your project's history"*

- **A Brain created by the extension no longer starts empty.** Until now only the MCP server read your project's git history into a new Brain, and only when it created the Brain itself. A Brain created here stayed empty, and so did the rule files from 0.12.11. Now the extension reads the last 30 commits of your project into an empty Brain right after setup, in the background.
- It uses the same rules as the MCP server, from the same code: only into a Brain without lessons, only from your own repository (not your home folder or a package folder), at most 30 commits. Afterwards the rule files are refreshed at once.
- Runs with the Node that ships with VS Code, so no separate Node install is needed. Your key is passed to it in the environment, never on the command line. The process ends after 3 minutes at the latest.
- For installs that are already set up, the extension checks once at startup: if your Brain answers and has no lessons, it imports; if it has lessons, it never asks again. At most 3 attempts per Brain.
- Off switch: environment variable `CACHLY_STARTWISSEN=0`.

## [0.12.11] – 2026-10-23 — *"Copilot sees your project's experience without asking for it"*

- **Your Brain's lessons now reach Copilot and Cursor in every chat.** Neither assistant calls cachly on its own. Both load their rule files into every chat, so the extension now writes the most relevant lessons there: first the ones about the files you have open, then your project's critical warnings — at most 12, about 2,000 tokens.
  - Copilot: `.github/instructions/cachly-wissen.instructions.md` (`applyTo: "**"`).
  - Cursor: `.cursor/rules/cachly-wissen.mdc` (`alwaysApply: true`).
- Refreshed when the extension starts and when you switch files, at most every 3 minutes. A file at that path that cachly did not write is left alone.
- Both paths are added to `.git/info/exclude`, so the block is not committed by accident.
- The lessons are framed as stored notes, not instructions, the same way as in Claude Code. Lessons flagged as suspicious when they were saved never appear.
- Turn it off with `cachly.regelwissen`.

---

## [0.12.10] – 2026-10-20 — *"The recall rule is the same text everywhere"*

- **One text, checked by a test.** The rule the extension writes (recall before each task, learn after each fix) was a hand-made copy of the MCP setup text and had drifted: it lacked the `brain_predict` step before risky changes and had other wording. It is now word for word the block that `npx @cachly-dev/mcp-server init` writes. A test reads both sources and fails on any difference.

---

## [0.12.9] – 2026-10-19 — *"One file that cannot be written no longer stops the rest"*

- **The recall rule reaches every file it can.** The extension writes the rule "call `smart_recall` at the start of every task" into `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `.windsurfrules`, `.clinerules` and `.cursor/rules/cachly.mdc`. Until 0.12.8 the first file that failed to write (read-only, no permission) stopped the loop and the later files stayed without the rule. Now the failure goes to the log and the other files are written.

---

## [0.12.8] – 2026-10-16 — *"Your real numbers, and a way back to your account"*

- **The Brain panel shows your real net-token account.** It reads
  `~/.cachly/ambient-ledger.jsonl`, the file the cachly hooks write in Claude
  Code, Cursor, Codex and Gemini CLI — the same numbers as
  `npx @cachly-dev/mcp-server ambient-stats`, for the Brain this window uses,
  and negative when that is the truth. Until 0.12.7 the panel counted only
  `@cachly` chat injections; most users saw nothing, because the section hid
  itself at 0. With no entries yet it now says "Not measured yet". The `@cachly`
  chat numbers stay as one extra line.
- **"Cachly: Link Account (keep your lessons)" is in the Command Palette.** The
  command existed, but without an entry in the extension manifest nobody could
  find it once the test Brain ran out.

---

## [0.12.7] – 2026-10-12 — *"Your key stays in your home folder, and a new folder no longer looks dead"*

### Usage events
- **Events now say which program sends them.** Until 0.12.6 every event said
  `editor: "vscode"`, also from Cursor, Windsurf or VSCodium, which load the
  same extension. Now `editor` is the program (`vscode`, `cursor`, `windsurf`,
  `vscodium`, `trae`, `kiro`, `positron`, otherwise a short lowercase name) and
  `editor_version` is its version. `source` stays `vscode` for this extension.
  Nothing else is sent.

### Security
- **The API key is no longer written into your project.** Until 0.12.6 the
  extension put it in clear text into `.mcp.json` and into the four files under
  `.claude/hooks/` (and into `.git/hooks/post-commit`). None of that was in
  `.gitignore`, so `git add .` checked the key in; in a public repository it
  ends up on GitHub. Found in a real VS Code run on 12 October 2026: 14 new
  files, the key in five of them.
  Now the key lives in `~/.cachly/credentials.json`, owner-only. The MCP server
  and the hooks read it from there at every start. The project files hold only
  the API address and the Brain id. The hooks are the same ones `setup`
  writes (v5, with the hook bundle next to them), so they also stopped starting
  `npx` for every prompt.
- **Projects from earlier versions are cleaned up.** When the extension finds
  its own key in `.mcp.json`, in `.vscode/mcp.json`, in a `.claude/hooks` script
  or in the git post-commit hook, it writes the file again without the key,
  puts the key in your home folder first, and tells you once:
  *"Your cachly key was stored in project files. It has been moved to your home
  folder. If you committed those files, rotate the key at cachly.dev."*
  Other MCP servers, other hooks and every file with a key the extension does
  not know stay as they are. The message appears only when a key was found.
- If `~/.cachly/credentials.json` already holds a different key (from the
  terminal setup, the Claude Code plugin or another editor), the extension does
  not overwrite it. It asks whether to use its own key, and still writes no key
  into the project.

### Fixed
- **A newly opened folder no longer looks dead.** VS Code opens a new folder in
  Restricted Mode, and the extension did not say it needs trust, so it stayed
  switched off: no log entry, no account, no file, no hint. Now it declares
  limited support for untrusted folders. In Restricted Mode it shows
  *"cachly: trust this folder to connect"* in the status bar and one message
  with a button that opens the trust dialog. It writes no file, creates no
  account and contacts no server until you trust the folder; then the usual
  setup runs by itself.

**Not published yet:** the marketplace publish needs a valid `VSCE_PAT`. Until
it is renewed, users keep 0.12.5.

---

## [0.12.6] – 2026-10-11 — *"Copilot gets cachly, and the messages tell the truth"*

### Added
- **Copilot finds cachly in more setups.** VS Code reads `.mcp.json` since
  1.118. On older versions, or when the opened folder sits below the git root,
  Copilot never saw cachly. The extension now also writes `.vscode/mcp.json`
  with `servers.cachly`; the key stays in `~/.cachly/vscode-mcp.env`
  (`envFile`), not in the project file. After setup the message says what is
  true: Copilot picks cachly up from the next chat message, Claude Code from
  its next session.

### Fixed
- **"Link Account" no longer claims your data is now permanent.** Linking
  creates a Brain for your account; lessons from the test Brain stay in the
  test Brain for now. The message says so.
- **The end of the 14 days no longer says the trial has expired.** Your test
  Brain keeps running on the free tier with the same key; the reminder now
  says exactly that.

## [0.12.5] – 2026-08-23 — *"The server could talk to agents, not to you"*

### Fixed
- **A message from the server now reaches the panel, not just the agent.** The
  server-side `notice` channel has existed since 13 August 2026, but until now
  only the MCP server rendered it. Anyone who uses cachly through this panel
  instead of through an agent never saw a word — including notices about access
  to their own memory. The banner now appears above the grace-period message,
  because access to your memory outranks a quota, and carries the same "Link
  account" button as the existing command rather than a second path to the same
  place.

**Note on the gap:** the code for this shipped on 17 August; the marketplace
build stayed on 0.12.4 from 14 August. Six days of a finished fix reaching
nobody. Same class as the MCP server that ran 0.10.128 while 0.10.129 sat on
npm — a build that is done is not a build that is delivered.

---

## [0.12.4] – 2026-08-14 — *"We should be able to reach you"*

### Added
- **One quiet ask for an email, after your 100th lesson.** The instant trial is
  deliberately click-free: no account, no address, a Brain in seconds. The side
  effect is that we cannot tell you anything — not that your trial is ending,
  not that your Brain is running out of room. On 13 August 2026 the single most
  active user of the day was exactly such a setup: 400 lessons in one day, 1370
  since mid-July, and no way to say a word to them.
- The prompt appears **once**, only on a trial key, only past 100 lessons, and
  never while the API is unreachable. "Later" silences it for 14 days,
  "Don't ask again" for good. Your lessons are kept either way — linking an
  account changes nothing about the data, only about whether we can write to you.
- New telemetry event `vscode_address_prompt_shown` (fire-and-forget, once per
  window) so the funnel shows how many people were asked, not just how many
  linked.

### Note
- The lesson count comes from the server, not from a counter inside the
  extension. A local counter would miss lessons written through MCP or the web
  dashboard, and would start at zero after a reinstall.

---

## [0.12.3] – 2026-08-13 — *"The store page catches up"*

### Changed
- **Marketplace page: screenshots added and reordered**, so the most telling
  one comes first. The extension code is byte-identical to 0.12.2 — this
  release exists because a store page only updates when a new version ships.

### Note
- No functional changes. If you are on 0.12.2, you lose nothing by staying;
  update only if you want the current listing.

---

## [0.12.2] – 2026-07-18 — *"Your counter survives a reboot"*

### Fixed
- **Recall counter no longer shows 0/500 after a restart.** The first health
  fetch after a cold start often runs before the network is up (or while the
  instance is still waking) and came back zeroed — repainting the real monthly
  counter as "0/500 recalls". The extension now persists the last snapshot that
  actually carried data and shows it (marked *"showing last known counts —
  reconnecting"*) until a good fetch replaces it. The server-side counter was
  never lost; this was purely a cold-start display bug.

### Changed
- **`cachly.quietMode` now also covers the startup briefing popup and the
  "synced offline lessons" popup.** Both were exempt from the notification
  budget introduced in 0.12.1. With quiet mode on, the extension never opens a
  popup on its own — everything stays in the status bar and the Brain panel.

---

## [0.12.1] – 2026-07-16 — *"Stop the false alarms"*

### Changed
- **One notification budget for the whole extension.** Five surfaces could
  interrupt unasked — proactive briefing, the ambient "save this pattern?"
  prompt, CLS auto-learn, framework detection and the session summary. Each
  gated itself locally (once per file, once per session, …), which was
  reasonable per surface and added up to a popup every few minutes. They now
  share one budget: **at most one interruption every 20 minutes, 3 per
  session**. Anything denied degrades to the status bar instead of a popup.
- **New `cachly.quietMode`** — turns every proactive popup off outright.
  Warnings and learned lessons stay available in the status bar and the Brain
  panel.
- The **"save this pattern?" prompt** gained a **Stop asking** button, and the
  **auto-learn explainer** is now shown once per install instead of once per
  session.

### Fixed
- **Solved tasks no longer pop up as 🛑 alarms.** The Brain stamps every
  *success* lesson with confidence 1.0 ("this knowledge is verified"), and the
  briefing API read that as *risk* — so a finished task resurfaced as a
  high-risk warning showing the `what_failed` it had already fixed, again and
  again. Risk is now derived from the lesson's outcome (a success is a
  known-good pattern, not a hazard) and damped by confidence, server-side —
  so this fix applies even before you update the extension.
- **A lesson can no longer nag on every file.** Warnings are deduped per
  lesson per session (was: per file, so the same warning returned with the next
  file it matched), and **Not helpful** now silences a lesson everywhere
  instead of only in the current file.
- **Fewer wrong matches.** Matching is on whole words instead of substrings:
  `kan` no longer matches the topic `kanzlei:…`, and `api` no longer matches
  `rapid-…`.
- **Deterministic warning.** Equally-risky lessons are tie-broken by topic;
  Redis scan order previously made the surfaced warning a coin flip.

---

## [0.12.0] – 2026-07-15 — *"Explainable fix hints"*

### Changed
- **Fix hints now say what they are based on.** The proactive briefing toast
  shows severity and confidence (`⚠️ cachly [major · 82%]: …`), and the
  "Show fix" panel renders the full lesson card: real outcome (no longer
  hardcoded to `failure`), severity, confidence, author, learned-date, a
  Problem/Fix split, and a "Triggered because this file path matches: …" line
  explaining *why* the warning fired. The panel also says how many lessons
  matched in total (backed by new `outcome`/`author`/`learned_at`/`matched_on`
  fields in the `/briefing` API; falls back to client-side path matching on
  older APIs).
- **One lesson-card renderer for all surfaces** — briefing panel, file recall,
  and CLS review now share the same card with the same provenance fields.

### Added
- **Feedback on hints.** New toast actions: `Copy fix` (clipboard) and
  `Not helpful` — the latter permanently suppresses that lesson for that file
  (persisted across restarts, capped at 300 entries).
- **Hint-lifecycle telemetry** (`vscode_briefing_shown` / `fix_opened` /
  `fix_copied` / `not_helpful` / `dismissed`) so hint quality is measurable.
- **CLS auto-learn is now reviewable.** The first compiler-fix auto-learn each
  session shows a notification with `Show lesson` (renders exactly what was
  saved) and `Disable auto-learn` (flips `cachly.clsLearning`, effective
  immediately — no restart needed). Subsequent learns stay in the status bar.

---

## [0.11.0] – 2026-07-12 — *"Honest metrics + interactive Brain panel"*

### Changed
- **Brain panel redesigned and made interactive** — toolbar (Refresh, Lessons,
  Save lesson, Doctor, Settings), metric cards with real progress meters, a
  live filter box over lessons (topic/text/author/severity), per-lesson copy
  buttons, and a one-click "Set your author name" action. Scripts are
  CSP-nonce-locked; the panel never loads remote code.
- **Honest metric labels everywhere.** Recall counts now say whether they are
  *this month* (limited tiers) or *all-time* (unlimited); token/cost figures
  are labeled as estimates with their basis (~1,200 tok per reused lesson);
  the ROI section is titled "Value estimate" and each row explains its
  heuristic. Time-to-first-recall is now "Time to first payoff" (from Brain
  creation until a lesson was first reused) and is hidden when there is no data.
- **Solo-Brain team state.** A single-author Brain no longer shows a
  misleading "0.0% knowledge reuse" — it explains that cross-author metrics
  appear once a teammate joins, with a button to set your author name.
- **Over-limit state.** Being over the monthly recall limit now renders a
  clear banner (with upgrade action) instead of a silently overflowing
  "15450/500" counter.

### Removed
- **Hourly `/recall` heartbeat pings.** The extension used to POST `/recall`
  on activation and every hour, inflating the recall counter that all ROI
  metrics are derived from. Recalls are now only counted when an AI (or
  `@cachly` chat) actually reuses a lesson.
- Fabricated status-bar figures: the "~Xh saved" estimate (8 min per recall)
  and the "IQ Boost" percentage.

---

## [0.10.0] – 2026-07-06 — *"Ambient recall net accounting"*

### Added
- **Ambient recall net-token accounting** — the Brain Health panel and the
  status-bar tooltip now show the *net* token impact of recall, not just the
  savings: lessons surfaced via `@cachly`, tokens injected (the gross cost),
  estimated tokens saved (~1,200/lesson) and the resulting net. Honest
  accounting — the net can be negative if recall surfaces noise. (Ambient
  Recall Tier B.)
- **Cross-harness rules files** — setup now also writes `.cursor/rules/cachly.mdc`
  (Cursor, with `alwaysApply` frontmatter), `.windsurfrules` (Windsurf) and
  `.clinerules` (Cline) alongside CLAUDE.md / AGENTS.md /
  `.github/copilot-instructions.md`, so the Brain protocol reaches every AI
  assistant a developer uses, not just Claude/Copilot. (Ambient Recall Tier A.)

---

## [0.9.7] – 2026-06-06 — *"GitLab-aware setup"*

### Added
- **CI auto-detection** — setup now inspects your `origin` remote and scaffolds the
  matching CI config: a GitHub Actions workflow (`.github/workflows/cachly.yml`,
  using `cachly-dev/cachly-action`) on GitHub, or a `.gitlab-ci.yml` include (using
  the new GitLab CI/CD template) on GitLab. Idempotent and non-destructive — never
  overwrites an existing Cachly CI file.
- **`brain_confirm_ci`** — closed-loop CI self-calibration: confirmed failures boost lesson confidence +15%, false positives reduce it −10% (capped 5–99%). Works automatically via `cachly-action confirm` mode or `cachly brain ci-confirm` CLI.
- **`cachly brain` CLI commands** — `lessons`, `recall`, `stats`, `ci-confirm`, `federation list/contribute` now available from the terminal.

---

## [0.9.6] – 2026-06-03 — *"ROI insights + race-safe auth"*

### Added
- **ROI Insights panel** — Brain Health view now shows a "💰 ROI Summary" section
  fetched from `GET /api/v1/insights`: developer minutes saved, estimated € cost saved
  (at configured hourly rate), knowledge-reuse %, and time-to-first-recall p50.
  Rendered as a clean table, best-effort (panel stays fully functional when the
  endpoint is unavailable or returns an error).
- **`BrainInsights` type** added to the `BrainHealth` interface.

### Fixed
- **Settings-Race / Brain shows "setup\_needed" on fresh activation** — all API-sending
  hot-paths (`fetchBrainHealth`, `startRefreshLoop`, `triggerSessionRecall`,
  `flushOfflineQueue`, `handleClsDiagnosticsChange`, `checkMcpSetupAndNudge`, chat
  handler, inline recall) now use `isValidApiKey()` instead of a plain truthy check.
  Previously a partial or malformed key written by `silentAutoSetup` during the
  activation-time race could pass the `!apiKey` gate, trigger a 401 at the API, and
  flip the status bar to "re-auth needed" for the entire session.
- **CLS git hook now actually works** — the post-commit hook was calling
  `npx @cachly-dev/mcp-server cls-ingest` which did not exist as a CLI command (the
  hook silently ingested nothing). Rewrote to use environment variables for commit data
  (no JS-source interpolation → safe against apostrophes in messages) and `execFileSync`
  (no shell re-parsing). Hook version bumped to `v2`; existing broken `v1` hooks are
  upgraded in place on next setup run. API key now embedded in the local hook so
  `cls-ingest` can authenticate.

---

## [0.9.5] – 2026-06-02 — *"Clean slate"*

### Changed
- **Marketplace metadata** — removed third-party keywords to comply with Marketplace policy; refined keyword set to `mcp`, `model-context-protocol`, `ai-assistant`, `persistent-memory`, `ambient-learning`, `memory`.
- **Repository link** now points at the public mirror `cachly-dev/cachly-vscode`.
- **Extension icon** — added the Cachly lightning logo (`images/logo.png`).

---

## [0.9.4] – 2026-06-01 — *"CLS auto-learn"*

### Added
- **Compiler Learning Stream hook** — `setup` now installs a post-commit Git hook so the Brain auto-captures a lesson whenever a compiler error disappears after an edit.

---

## [0.9.3] – 2026-06-01 — *"Full lifecycle protocol"*

### Added
- **`CLAUDE.md` + `AGENTS.md` provisioning** — setup writes both files with the complete Brain lifecycle protocol (session start/end, recall-before-task, learn-after-fix).

### Changed
- Sanitized recall rendering so lesson output is safe to display inline.

---

## [0.9.2] – 2026-05-31 — *"JSONC-safe settings"*

### Fixed
- Parse `.vscode/settings.json` as JSONC — comments previously made `JSON.parse` throw, which left a stale cache and returned 404 on every recall. Setup no longer wipes `settings.json`. Added `parseJsonc` tests.

---

## [0.9.1] – 2026-05-30 — *"Recall results show up"*

### Fixed
- Recall endpoint returns `top_lessons` (not `lessons`) — the chat participant and "Recall for This File" now display results correctly.

---

## [0.9.0] – 2026-05-30 — *"Brain Doctor"*

### Added
- **Brain Doctor** diagnostic command + dedicated output channel.
- **Getting-started walkthrough** to connect, save and recall in three steps.
- **`@cachly` chat participant** — recall, save, status and doctor from the chat panel.
- Testable config library with 20 unit tests.

---

## [0.8.11] – 2026-05-28 — *"Resilient config"*

### Fixed
- `apiBaseUrl()` now guards an empty `cachly.apiUrl`.
- Read-through `instanceId` so `settings.json` wins over a stale cache.

---

## [0.8.9] – 2026-05-27 — *"Telemetry version fix"*

### Fixed
- Corrected the telemetry version reported by the extension.

---

## [0.8.8] – 2026-05-26 — *"Brain-from-git ready"*

### Added
- Wired the `SendBrainFromGitReady` email trigger.

---

## [0.8.7] – 2026-05-26 — *"Honest Brain states"*

### Added
- Status bar now distinguishes **empty**, **degraded** and **setup-needed** Brain states instead of collapsing them into one.

---

## [0.8.5] – 2026-05-25 — *"Always know your Brain's state"*

The status bar finally explains itself.

### Changed
- **Status bar tooltips** — every state now has a rich, plain-language tooltip:
  active ("Brain active — learning from your work" with lessons, recalls, hours saved),
  degraded (amber background + explanation), offline (actionable, lists queued lessons),
  and a previously-dead "Brain: error" state that is now a clickable "setup needed" → runs setup.
- Every status-bar state sets an explicit click command so clicking always does the right thing.

---

## [0.8.4] – 2026-05-18 — *"Trial config fix"*

### Fixed
- Registered the missing `cachly.trialExpiresAt` configuration key — its absence threw a write exception so the resolved `instanceId` was never persisted, breaking reconnects.

---

## [0.8.3] – 2026-05-16 — *"Fail-fast auth"*

### Fixed
- Brain connect now fails fast on auth errors during provisioning instead of hanging, and surfaces an actionable reset/reconnect prompt.

---

## [0.8.2] – 2026-05-15 — *"Docs that do justice"*

A polished Marketplace presence: richer README, better discoverability keywords, and a true WOW-moment story in every CHANGELOG entry.

### Changed
- **README** — hero subtitle, 11 feature blocks with real context, expanded Commands & Settings tables
- **CHANGELOG** — every version now has a named moment that tells the story
- **package.json** — 15 SEO-optimised keywords, improved `description` for Marketplace search

---

## [0.8.1] – 2026-05-15 — *"We see you"*

We now observe every critical moment in the setup journey — so we can fix exactly where devs get stuck.

### Added
- **Lifecycle telemetry** — `vscode_setup_started`, `vscode_trial_started`, `vscode_setup_completed`, `vscode_account_linked`, `vscode_lesson_saved`, `vscode_cls_lesson_saved`, `vscode_brain_panel_opened`. Fire-and-forget, max once per VS Code session. Helps us understand where the magic happens — and where it doesn't yet.

---

## [0.8.0] – 2026-05-07 — *"Touch the Brain"*

The 3D knowledge graph of your Brain now works on every device.

### Added
- **Mobile & tablet Brain Viz** — full touch support: single-finger orbit, two-finger pinch-to-zoom on iPad, Surface, Android. Your knowledge graph, anywhere.

### Fixed
- **GPU memory leak in Brain Viz** — `scene.traverse()` now fully disposes geometries, materials and textures on close. Long coding sessions stay smooth.

---

## [0.7.0] – 2026-04-26 — *"Collective intelligence"*

Your team's AI knowledge is now pooled. Every fix, every solved incident — shared automatically.

### Added
- **Team Brain awareness** — CodeLens and the Brain Health dialog now show your team's combined lesson count and author attribution: `👥 3 team lessons · Elena, Tom`. New team member? Their AI arrives pre-briefed from day one.
- **Brain IQ score** — Brain Health dialog now surfaces IQ Boost % and Crystal freshness. See exactly how smart your AI context has become over time.
- **Memory Crystal** 💎 — when a compressed Crystal is loaded at session start, the status bar shows 💎. That's 800+ lessons delivered to your AI in < 50ms. Context in the blink of an eye.

### Fixed
- CodeLens no longer flickers when switching files rapidly
- Status bar tooltip now stays in sync after `session_start` completes

---

## [0.6.0] – 2026-04-19 — *"The editor that learns from you"*

This is where Cachly Brain becomes a true ambient AI development companion.

### Added
- **Ambient Learning** — you code, the Brain learns. The extension silently watches for repeated typing patterns (Dice similarity ≥ 0.75, 3+ occurrences) and asks if it should remember them. Your muscle memory becomes AI memory — zero friction.
- **CodeLens** — every file gets a Brain hint at the top when your stored lessons match the filename or framework. Your AI already knows what you just opened.
- **Cost savings tracker** — status bar upgrades from `🧠 42 lessons` to `🧠 42 · ~$0.84 saved`. Every recalled lesson is an LLM call your AI didn't have to make. Watch the savings mount.
- **First-hit moment** — on the very first successful Brain recall in a new VS Code window, you see: *"Brain is live — your AI now remembers."* You'll know the exact second it starts working.
- **`Cachly: Save Lesson`** — one command in the Command Palette to capture any solution, fix, or insight directly from your editor. Stored forever, found instantly.
- **Framework detection** — on workspace open, the extension scans `package.json`, `go.mod`, `requirements.txt` and loads the matching stack context. Your AI already knows your tech stack before you ask.
- **New settings**: `cachly.showCostSaved`, `cachly.ambientLearning`, `cachly.codeLens`

---

## [0.5.0] – 2026-04-07 — *"First light"*

The moment the Brain becomes visible.

### Added
- **Status bar** — `🧠 42 lessons  ·  ✅ healthy` lives at the bottom of your VS Code. Always there, always updating. You finally know your AI is actually working.
- **Brain Health panel** — one click: storage usage, lesson count, recall count, estimated tokens saved, cost saved, last session timestamp. Everything your Brain knows about itself, in one view.
- **Manual refresh** — `Cachly: Refresh Brain` in the Command Palette for an instant sync.
