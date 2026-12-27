# Local agents and model connections

Open **Settings → Providers → Add provider → Agents**. The first group shows clients found on this Mac. The second group links to the required software. The two counters in the picker cover 25 agent clients and 25 independent API providers.

1. Install your preferred client and sign in there. Its command must be available to the Mac app. Council looks in common Homebrew, user, Node version manager and app bundle locations, plus the app’s PATH. A shell alias or a variable defined only by an interactive shell may be unavailable from the Dock.
2. Click **Settings → Providers → Manage → Rescan agents**. **Installed** means the executable exists. **Test** sends a short prompt to verify access and may consume quota.
3. In the meeting roster, click the sliders beside the client. The client may advertise its own model and effort choices when opened. **Client default** delegates the selection to the client. A manual model ID, when available, still needs a compatible provider and authorization.
4. Search by client or known model. Each connection has its own seat. A headset marks an agent. An **API** badge marks a discussion-only connection. Inspect **Request details** after a turn to compare the selection and any model information the client actually reported.

## Supported entry points

The table identifies executables, including dedicated adapters. A desktop app without the listed command may require its separate CLI or adapter. The [ACP registry](https://agentclientprotocol.com/get-started/registry) describes compatible versions and distributions. Installed client versions and account permissions determine which capabilities are available.

| Client | Command names | Transport or ACP arguments |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/cli/) | `codex` | Native CLI |
| [Claude Code](https://code.claude.com/docs/en/setup) | `claude` | Native CLI |
| [Antigravity](https://antigravity.google/docs/getting-started/?tab=cli) | `agy`, `antigravity` | `agy` native CLI or `antigravity acp --process-per-session` |
| [DeepSeek Harness](https://www.deepseek.com/) | `dsh` | Native CLI |
| [Qwen Code](https://github.com/QwenLM/qwen-code#installation) | `qwen` | `--acp` with legacy headless support |
| [Grok Build](https://docs.grok.com/build/overview) | `grok` | Native CLI |
| [Kimi Code](https://www.kimi.com/code/docs/en/kimi-code-cli/) | `kimi` | `acp` |
| [OpenCode](https://opencode.ai/docs/) | `opencode` | `acp` |
| [Gemini CLI](https://github.com/google-gemini/gemini-cli) | `gemini` | `--acp` |
| [GitHub Copilot](https://github.com/features/copilot/cli/) | `copilot` | `--acp` |
| [Cursor Agent](https://cursor.com/docs/cli/acp) | `cursor-agent` | `acp` |
| [Cline](https://cline.bot/cli) | `cline` | `--acp` |
| [Kilo Code](https://kilo.ai/) | `kilo`, `kilocode` | `acp` |
| [Kiro CLI](https://kiro.dev/docs/cli/acp/) | `kiro-cli` | `acp` |
| [Goose](https://block.github.io/goose/) | `goose` | `acp` |
| [Mistral Vibe](https://github.com/mistralai/mistral-vibe) | `vibe-acp` | ACP over stdio |
| [Factory Droid](https://factory.ai/product/cli) | `droid` | `exec --output-format acp-daemon` |
| [Auggie](https://github.com/augmentcode/auggie) | `auggie` | `--acp` |
| [Devin CLI](https://docs.devin.ai/cli) | `devin` | `acp` |
| [CodeBuddy Code](https://www.codebuddy.cn/cli/) | `codebuddy`, `codebuddy-code`, `cbc` | `--acp` |
| [Qoder CLI](https://qoder.com/) | `qodercli`, `qoder` | `--acp` |
| [MiniMax Code](https://www.npmjs.com/package/@minimax-ai/code-acp) | `code-acp` | `acp` |
| [JetBrains Junie](https://github.com/JetBrains/junie-acp-release) | `junie` | `--acp=true` |
| [IBM Bob](https://bob.ibm.com/) | `bob` | `acp` |
| [Pi](https://github.com/svkozak/pi-acp) | `pi-acp` | ACP over stdio |

## How model selection works

Choose **Agents** in the provider picker, then select the client. **Load from client** starts the client if needed and asks it for available models and effort settings. The selection applies to this meeting. You can change it from the participant’s controls. **Client default** leaves the choice to the agent.

If Codex is already configured to use a Qwen provider, keep **Client default** on the Codex seat. If [OpenCode](https://opencode.ai/docs/cli/acp/) or [Kimi Code](https://www.kimi.com/code/docs/en/kimi-code-cli/reference/kimi-acp) lists a model in its own session, choose it on that seat. Adding a key creates an independent API seat. OpenCode can also use an explicitly selected saved connection as described below.

ACP sessions use [the client's configuration options](https://agentclientprotocol.com/protocol/v1/session-config-options) or its older model list. An unavailable explicit selection stops the request before a prompt goes out. Some clients return only a default or omit effort controls. A gateway may resolve an alias differently. Only that service can confirm the underlying route.

## Use an API saved in Council with OpenCode

Open **OpenCode → Model source → Saved API** in the participant controls or the agent picker. Choose a saved Chat Completions connection and one of its model IDs. This requires an installed OpenCode CLI with ACP support. The model must support streaming. For file work, check that your model can also call tools. The API provider bills that connection for requests.

For each linked turn, Council supplies a temporary home and an [OpenCode-compatible provider](https://opencode.ai/docs/providers/) with a short-lived loopback credential. The local listener accepts only authenticated chat completion requests for the selected model. Council supplies the upstream key and headers from Keychain, then closes the listener when the turn ends. The real key is excluded from the temporary profile. A missing API, changed endpoint or removed model stops the linked request. Other clients retain their existing configurations.

The direct API and linked OpenCode can both participate if selected. **Unseat API** removes only the independent speaker. **Remember this API for new meetings** is an opt-in preference on this Mac. Choose **OpenCode settings** and apply to clear it.

## Permissions and usage

Seat selection and model discovery do not send a meeting prompt. A client can still start a process, initialize its own files, create a session, or contact its service. Meetings use a temporary working directory until you select a project and approve file work. For ACP, Council offers no terminal service. It declines permission requests in discussion and permits scoped, one-time file operations for approved projects. Each client retains its own native tools, permissions and history policy. Only connect clients you trust.

One contribution may use multiple model requests. Usage comes from the client when reported. A count of files saved by Council covers its own file bridge only. Check the actual project changes before publishing work.
