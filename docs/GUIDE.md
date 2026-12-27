# AI Council for Mac

## Start a meeting

Open AI Council from Applications. Drag a participant to the table or click its name. A chair appears for each participant. Drag the badge to change seats or move it outside the room to leave. Click the room name to switch scenes. The app remembers your last room on this Mac.

Click the sliders beside a participant’s name to choose a model, reasoning effort, perspective and cost preference for this meeting. A model with no published effort options uses the client or provider default. A manual ID still requires access on your account.

Write an agenda. **AI match** sends the agenda to the selected planner when you click **Review roles**. You can change every role before starting. **Manual** lets you assign roles without a planning request. With two or more participants, you can choose the planner or enable **Peer review**. Peer review adds an extra request per participant.

## Free discussion

Turn on **Free discussion** beside **Meeting agenda** to preview the room without sending an agenda. Add at least two participants, pick the summarizer and choose **Rounds** (1–30, default 5) or **Time** (1–120 minutes). Type a number, use the stepper or pick a preset. Enter an agenda and click **Start discussion** or press **⌘ Return**.

Everyone opens independently, in groups of up to four. Later turns include earlier contributions. After at least two full rounds the meeting can close when everyone signals readiness. It also closes if a whole round repeats the preceding one from round three onward, or the selected limit is reached. The summarizer gives one conclusion and records any remaining disagreements. A four-person meeting with a five-round limit uses up to 21 turns before retries. Each agent can make several model requests in a turn. Provider charges or plan limits may apply.

With **Time**, a live countdown covers the discussion. The timer cancels unfinished turns at expiry. The selected summarizer works from completed replies after the countdown. If nobody finishes, choose a longer time or retry. A retry after a connection failure keeps the unused time and completed replies. The timer continues while you switch views. A time limit cannot guarantee a spending limit.

**Summarize now** finishes the opening round or the current reply, then asks for the conclusion. **Stop** cancels outstanding work and keeps completed replies. **Retry failed** reuses completed contributions. After the conclusion, **Assign execution** is available only if a capable agent participated. Choose the roles and approve the scope separately.

在 **会议议题** 旁打开 **自由讨论** 可以先预览窗景。选至少两位参会者，输入议题，选择总结人，设置 1–30 轮或 1–120 分钟的上限，点击 **开始讨论**。首轮分别发言，之后轮流回应。全员认为可以总结、从第三轮起整轮重复上一轮发言，或达到上限时，系统会请总结人给出结论并保留分歧。默认最多 5 轮，4 位参会者最多发言 21 次（含总结）。一次发言可能触发多次模型请求，重试另计。

**按时间** 会在倒计时结束后取消未完成的发言，根据已完成的内容另行总结。若无人答完，可重试或延时。连接失败后重试会保留剩余时间和已有发言。**提前总结** 会等首轮或正在进行的发言完成。**停止** 会取消未完成的请求并保留已有发言。只有参加会议的本地智能体能在你单独批准后执行任务。

## Choose a language

Open **Settings** in the lower left or press **⌘,**. **Language** offers **English**, **简体中文** and **Follow system**. The interface and app menus change immediately. AI Council remembers the preference on this Mac. The language setting leaves your agenda, meeting replies, model IDs and client settings untouched.

在左下角打开 **设置**，或按 **⌘,**。在 **界面语言** 中选择 **简体中文**、**English** 或 **跟随系统**。同一页的 **服务商** 一栏可添加或管理连接。

## Connect your own providers

- Open **Settings → Providers → Add provider** (⇧⌘P). Choose **Agents** to browse 25 clients. Use **Manage → Rescan agents** after installing a client. Signing in can change the active account in that client.
- Select **API key** to browse 25 providers. Search by name or alias from any tab. **Kimi** also matches **Moonshot**, and **GLM** finds **Zhipu**. Select the region that issued your key before entering it. Changing the address clears credentials in the form.
- Use **Fetch models** where available, or paste a model ID from your provider. Example IDs are shortcuts. Access depends on the account. Verification sends a short prompt and may incur usage.
- Use **Local server** for Ollama or LM Studio, or **Custom provider** for another compatible endpoint. These options are separate from the 25 cloud providers.
- Open **Settings → Providers → Manage** (⌘2) to search and test connections, edit API settings or remove a saved API. Tests may use provider quota.
- API connections participate in discussions. An agent is required to execute a decision. Review the plan before approving execution or choosing a project folder.

按 **⇧⌘P** 打开“添加服务商”。在任意分类都可以搜索小米 MiMo、智谱 GLM、Kimi 等服务商。先选密钥对应的服务区域，再填密钥。可用时点 **获取模型**，也可手填服务商控制台列出的模型 ID。示例 ID 仅供参考。**验证并添加** 会发送一条简短请求，可能产生费用。

## Choose an agent and model

**Qwen saved in AI Council** — Open the sliders beside **OpenCode → Model source → Saved API**. Pick Qwen and an authorized model. Select **Apply to meeting** or **Apply & join**. To use the same selection in future meetings, turn on **Remember this API for new meetings** before applying. This uses an isolated profile and the selected API’s quota. A streamed Chat Completions model is required. Tool support is necessary for file work. If you also seated Qwen directly, select **Unseat API** to keep one speaker. This leaves the saved connection intact.

如果你已经在 AI Council 添加了 Qwen，点 **OpenCode 旁的调节图标 → 模型来源 → 已保存的 API**。选 Qwen 和模型，应用到本次会议。需要时可以打开 **新会议也使用这个 API 和模型**。密钥由 AI Council 从钥匙串读取，独立客户端配置保持原样。单独的 Qwen 席位也入座时，两席分别消耗这条连接的额度，可点 **移出 API 席位** 保留组合席位。

**Qwen configured in the client** — If you use Qwen in OpenCode, choose **Agents → OpenCode → Load from client** to see its available models, or leave it on **Client default**. A model can propose a change and review the result. The agent runs the approved tools. You only need one seat for this combination.

例如，你已经在 OpenCode 里配好了 Qwen，添加 **OpenCode** 一个席位就够了。点 **从客户端获取** 可以在它提供的模型里选择，也可以保留 **客户端默认**。Qwen 提出方案，OpenCode 在获准后操作文件，再把结果交给 Qwen 检查。单独添加 Qwen 的 API 会多一个讨论席位，密钥只保存在这个连接里。

Search the roster for the client name or a known model. Use the sliders to read an agent’s model list and its supported effort levels. **Client default** keeps the route configured in that client. A model choice belongs to one connection. For example, a Qwen API entry, Qwen Code and Codex configured with Qwen can occupy three separate seats. Only the latter two have tools. The headset identifies those seats.

在 **设置 → 服务商 → 添加服务商 → 智能体** 查看 25 种客户端。从 **管理 → 重新识别智能体** 更新本机列表。会议室右栏可以搜索已识别的模型或智能体。点击名字旁的调节图标读取这个客户端的可选模型和推理强度。选择 **客户端默认** 会沿用原有设置。戴耳麦的机器人可以在获批后执行任务，带 API 标记的席位只参与讨论、评审和总结。

## Check a request

Open **Agent activity** in the lower left, above Settings, to see the running client, local process ID and requested model. **Ready** means a process is waiting for input. A provider can still decline a request because of sign-in, model access or quota. Some clients launch only when a request starts.

Expand a reply and open **Request details** to see what the client reported. An alias or gateway can route a request to a different model. Only the gateway or service can independently confirm that routing.

## Appearance and privacy

Use **Settings → Appearance** to follow macOS or choose Light or Dark. Pick an accent, enter a six-digit hex color or use the color picker. The preview shows the selected robot finish. **Reset appearance** restores only these visual preferences.

在 **设置 → 个性外观** 切换浅色、深色或跟随系统。强调色支持预设色、选色器和六位十六进制色值。选机器人外壳时可以预览。**恢复默认外观** 只重置这三项。

Use **Settings → Room animation** to control movement at the table. **Free discussion scenery** independently controls the animated windows and respects the macOS Reduce Motion setting. Sakura House moves through all four seasons. Orbit flies past planets. The other rooms feature a city at sunset, sailboats, an aurora and fireworks above a night train.

在 **设置 → 自由讨论窗景** 可以单独关闭窗景。**樱庭** 大约每 32 秒走完春夏秋冬，**轨道舱** 会掠过行星和星云。系统开启“减弱动态效果”时窗景暂停。

**Settings → Opening animation** controls the launch effect separately. Click anywhere or press a key to enter the app immediately.

API secrets use the macOS Keychain. Local meeting history and provider settings live in Application Support. Each selected participant receives the relevant meeting content. Its provider’s retention and billing terms apply.

## Share the app

Share the public **AI-Council-macOS-arm64.zip** from [GitHub Releases](https://github.com/Jerryypy0414/AI-Council-Mac/releases/latest). The development folder may contain local configuration. The archive targets only Apple silicon Macs running macOS 14 or later. It is ad hoc signed and has no Apple notarization. macOS may block it. See [Apple’s guidance on downloaded applications](https://support.apple.com/en-us/102445). Each recipient uses their own supported clients or API keys. The archive excludes third-party client binaries, personal settings and meeting history.
