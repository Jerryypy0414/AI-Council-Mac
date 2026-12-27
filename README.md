<p align="center"><img src="desktop/council/Resources/Icon.svg" width="100" alt="AI Council"></p>

# AI Council for Mac

Seat local AI agents and API models at one table. Give them a question, follow the debate and ask one participant to write the conclusion. You decide whether to authorize any work on your Mac.

**[Download for Apple silicon](https://github.com/Jerryypy0414/AI-Council-Mac/releases/latest/download/AI-Council-macOS-arm64.zip)** · [Release notes and SHA-256](https://github.com/Jerryypy0414/AI-Council-Mac/releases/latest) · [User guide](docs/GUIDE.md) · [简体中文](docs/README.zh-CN.md)

![A five-minute free discussion in the After Hours room](docs/discussion.png)

## Get started

1. Use an **Apple silicon Mac running macOS 14 or later**. Unzip the download and move **AI Council.app** to Applications. The app includes its interface, fonts and artwork.
2. Open **Settings → Providers → Add provider** (⇧⌘P). Connect an installed agent or enter a provider API key. Each person uses their own accounts. Third-party clients are installed separately.
3. Click or drag participants to the table. Use the sliders beside a name to choose a model, reasoning effort when available, and a perspective for this meeting.
4. Enter your agenda. Start a free discussion or choose roles for a structured meeting.

This build is **ad hoc signed** and has no Apple notarization. macOS may block a downloaded copy. See [Apple’s guidance](https://support.apple.com/en-us/102445) or [build from source](docs/BUILD.md). To verify a download, place the ZIP and `SHA256SUMS.txt` together and run `shasum -a 256 -c SHA256SUMS.txt` in that folder.

## Set a limit on the discussion

Select at least two participants, turn on **Free discussion** and choose a summarizer. Everyone opens independently, then participants take turns responding to the group.

| Limit | How it works |
| --- | --- |
| **Rounds** | Choose 1–30 rounds. One round gives each participant a turn. The default is five. |
| **Time** | Choose 1–120 minutes. A live clock counts down. At expiry, Council cancels outstanding turns and asks for a summary of completed replies. The summary runs outside the timer. |

Participants can finish early when everyone is ready or a full round repeats. **Summarize now** waits for the current exchange. **Stop** cancels outstanding work without requesting a summary. If time runs out before anyone replies, you can retry. A turn can involve several billable requests, including tool calls. A time limit does not cap charges.

In a **structured meeting**, assign roles yourself or review a planner’s suggestions. Participants can review one another’s proposals before the chair decides. Approving project edits is a separate step in both formats.

## Use OpenCode with a saved Qwen connection

1. Install OpenCode and save your Qwen connection under **Settings → Providers**. Select the region that issued the key. The selected model must support streamed Chat Completions and tool calling for file work.
2. Open the sliders beside **OpenCode**. Under **Model source**, select **Saved API → Qwen** and choose a model. Apply it to the meeting. Enable **Remember this API for new meetings** only if you want it as a default.
3. Keep just the OpenCode seat when you want a single participant. Selecting the separate Qwen seat creates another speaker using the same API. **Unseat API** removes that speaker without deleting the connection.

![Choosing a saved Qwen model for OpenCode](docs/opencode.png)

Qwen generates replies and proposes tool calls. OpenCode handles the approved tools. Council creates a temporary OpenCode profile for each turn and forwards requests to the chosen endpoint through a loopback connection. The API key stays on the Council side of that connection. The standalone OpenCode configuration is unchanged. Select **OpenCode settings** to use the client’s own model again.

Other agents use their existing client configuration. A direct API seat can discuss, review and summarize. File work requires a capable local agent, a project folder and your approval. See [the 25 client integrations and their permissions](docs/CLIENTS.md).

## Connections, rooms and privacy

- Choose from 25 cloud provider presets, Ollama, LM Studio or a custom endpoint. Model access depends on your provider account. A successful model list request does not guarantee inference access.
- Open **Agent activity** to see active local processes. Expand **Request details** on a reply to compare the requested model, gateway and any model ID reported by the service.
- Pick one of six rooms, switch between English and Simplified Chinese, and personalize the theme, accent and robot finish in **Settings**.
- API credentials use macOS Keychain. Provider metadata, usage and local history live under `~/Library/Application Support/AI Council`. Selected providers receive relevant prompts, dialogue and approved tool results. Keep private conversations and credentials out of issue reports.

## Development

Read the [build and verification guide](docs/BUILD.md) for Swift, WebKit, React, TypeScript, Three.js, the offline test suite and artwork. The screenshots show example participants and a sample agenda.

Built from [Consilium](https://github.com/TemurTurayev/consilium) under the [MIT license](LICENSE), with the original copyright notice retained. See the app’s `Notices.txt` for third-party notices.
