# dsh-antdigital-credits

在 DeepSeek Harness（DSH）中显示蚂蚁数科 MaaS（[maas.antdigital.com](https://maas.antdigital.com)）控制台账号的 Token Plan 剩余 Credits 与按量付费余额。

## 功能

- **一键登录（推荐）**：在「设置 → 蚂蚁数科 MaaS」点「一键登录」，插件会打开一个独立的 Edge/Chrome 窗口并进入控制台登录页。登录成功后自动读取并保存 Cookie、关闭窗口，不用打开开发者工具。需要本机安装 Edge 或 Chrome。
- **手动 Cookie**：也可以粘贴浏览器里复制的控制台 Cookie，或整段「复制请求标头」/ cURL 命令（自动提取 Cookie 行）。
- **积分显示**：设置页显示剩余 / 已用 / 总量 Credits、最早到期时间与余额，每 5 分钟刷新；模型选择器的 provider 为 `antdigital` 时，输入框旁的胶囊直接显示剩余 Credits 与最早到期日期，悬停可查看已用、套餐、按量余额与更新时间。
- 中英文界面。

## 安装

需要带插件管理器的 DeepSeek Harness Desktop。

### 方式一：本地目录（推荐，无需 git / npm）

1. 下载本仓库 ZIP（GitHub 页面 Code → Download ZIP）并解压，或 `git clone`。
2. 打开 DSH 的 **插件** 页面，点 **添加插件**。
3. 填入解压后包含 `package.json` 的那个文件夹的绝对路径（例如 `C:\plugins\dsh-antdigital-credits`）。
4. 在插件列表中确认该插件已启用。

### 方式二：npm（发布后）

发布到 npm 后，在 **添加插件** 里填 `dsh-antdigital-credits` 即可。仓库里打包好的 `dsh-antdigital-credits-<版本>.tgz` 也可以作为 `file:` 依赖手动安装。

> 直接用 `github:用户名/仓库` 规格安装需要本机有 git；上面的 ZIP + 本地目录方式不需要。

## 使用

### 一键登录

1. 打开 DSH：设置 → 蚂蚁数科 MaaS → 一键登录。
2. 在弹出的 Edge/Chrome 窗口中登录控制台。
3. 插件检测到登录成功后会自动保存 Cookie 并关闭窗口。

登录窗口使用插件专用的浏览器配置（Windows 位于 `%LOCALAPPDATA%\dsh-antdigital-credits\browser-profile`），登录态会保留，下次通常无需重新登录，直到控制台会话过期。点击「清除 Cookie」会同时删除这份浏览器数据。若本机没有 Edge/Chrome 或窗口启动失败，请改用手动粘贴。

### 手动粘贴

1. 浏览器登录 <https://maas.antdigital.com>。
2. 打开 DevTools → Network，任选一条 `maas.antdigital.com` 的请求，右键 → 复制 → 「复制请求标头」或「复制为 cURL (bash)」；只复制 Cookie 请求头的值也可以。
3. 回到 DSH：设置 → 蚂蚁数科 MaaS → 粘贴 → 保存 Cookie。
4. 保存后设置页和对话输入框旁会显示剩余 Credits。

Cookie 保存在本机凭据库（`ANTDIGITAL_CONSOLE_COOKIE`），只由 Host 发送给 `maas.antdigital.com`，不会回传给浏览器。控制台登录态过期后，页面会提示 Cookie 无效，重新登录再保存即可。

## 说明与限制

- 一键登录依赖 Edge/Chrome 的本地调试接口，只读取 `antdigital.com` 的 Cookie。
- 读取的是控制台网页接口，接口可能随时变动。
- 不查询用量历史或单个 API Key 的消耗。
- 与蚂蚁数科官方无关，请自行评估账号风险。

## 开发 / 打包

```powershell
# 在仓库目录
pnpm pack
```

## English

A DeepSeek Harness plugin that shows AntDigital MaaS Token Plan credits and pay-as-you-go balance inside DSH. Install it with **Plugins → Add plugin** using the absolute path of the extracted folder (the one containing `package.json`), or the npm name after publishing.

In **Settings → AntDigital MaaS**, use **One-click login** to sign in through a dedicated Edge/Chrome window; the plugin captures and saves the console Cookie automatically and closes the window. Pasting the console Cookie (or a full "Copy request headers" block / cURL command) also works. The composer pill shows the remaining credits and the earliest expiry date; hover it for used credits, the plan, the pay-as-you-go balance and the update time. The Cookie is validated against the console, stored in the local credential store, and sent only to `maas.antdigital.com`. The login window's browser data is stored locally and removed by Clear Cookie. The console endpoints are private and may change.

## License

[MIT](LICENSE) © 2026 LxxfyHcc
