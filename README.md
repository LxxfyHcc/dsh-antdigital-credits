# dsh-antdigital-credits

在 DeepSeek Harness（DSH）中显示蚂蚁数科 MaaS（[maas.antdigital.com](https://maas.antdigital.com)）控制台账号的 Token Plan 剩余 Credits、最早到期日期与按量付费余额，并支持在 DSH 内发起浏览器登录。

- 仓库：<https://github.com/LxxfyHcc/dsh-antdigital-credits>
- 下载：<https://github.com/LxxfyHcc/dsh-antdigital-credits/releases>
- 问题反馈：<https://github.com/LxxfyHcc/dsh-antdigital-credits/issues>
- 许可证：[MIT](https://github.com/LxxfyHcc/dsh-antdigital-credits/blob/main/LICENSE)
- 当前版本：1.4.3

> 本插件只负责读取和显示控制台额度，**不提供模型 API**，也**不配置** `antdigital` 模型提供商。模型选择器旁的积分胶囊只在 provider 为 `antdigital` 时出现；设置页的额度显示不依赖模型提供商。

## 功能

### 1. 一键登录

在 DSH 的「设置 → 蚂蚁数科 MaaS」中点击「一键登录」，插件会：

1. 查找本机的 Microsoft Edge 或 Google Chrome；
2. 用插件专用的浏览器配置打开 `https://maas.antdigital.com/console`；
3. 你在弹出的浏览器窗口中登录蚂蚁数科控制台；
4. 插件检测到控制台 Cookie 后，调用控制台账号接口确认登录有效；
5. 自动保存 Cookie 到本机凭据库，并关闭登录窗口。

特点：

- 不需要打开开发者工具，也不需要手动查找 Cookie。
- 登录窗口使用**独立浏览器配置**，不会使用你平时浏览器的登录态。第一次使用一键登录时，需要在这个窗口里登录一次；之后登录态会保留，通常无需再次登录，直到控制台会话过期。
- 与浏览器的调试通道走 **stdio 管道**（`--remote-debugging-pipe`），不经任何网络端口；管道不可用时一键登录会直接失败并引导改用手动粘贴 Cookie，不回退到调试端口。
- 等待登录时会显示剩余分钟数；失败后提供「改用手动粘贴 Cookie」直达按钮。
- 登录成功后窗口会自动关闭；等待期间可点击「取消登录」。
- 取消登录不会影响已经保存的 Cookie。
- 登录窗口最多等待 10 分钟，超时会自动结束并关闭窗口。
- 需要本机安装 Edge 或 Chrome。没有安装时请使用手动粘贴 Cookie。
- 插件不会接触你的密码：登录、短信验证、支付宝扫码等都在浏览器页面里完成。
- 一键登录只允许在运行 DSH 的本机页面使用；远程访问时请改用手动粘贴 Cookie。浏览器窗口打开在运行 DSH 的电脑上，远程浏览器看不到它。
- 插件路由要求已登录的 DSH 所有者页面请求；不会接受未认证的本机或远程请求。
- 输入框积分胶囊可点击或按 Enter 展开详情浮层（剩余、已用、到期、套餐、按量余额、更新时间），Esc 或点击浮层外关闭。

### 2. 手动粘贴 Cookie

适合不使用一键登录、浏览器无法启动、或想更换账号的场景。可以粘贴：

- 只复制出来的 Cookie 值；
- 一整行 `Cookie: ...`；
- 开发者工具中的整段「复制请求标头」内容；
- 「复制为 cURL (bash)」生成的命令；
- PowerShell 形式的 `"cookie" = "..."`。

插件会自动提取其中的 Cookie 行，先向控制台验证，再保存。粘贴格式错误或已过期时会给出提示。

### 3. 设置页额度卡片

在「设置 → 蚂蚁数科 MaaS」页面显示：

- **剩余 / 总量 Credits**：Token Plan 剩余额度和总额度；
- **已用**：已用 Credits 以及百分比（控制台提供时）； 
- **最早到期**：当前生效套餐中最早的到期时间；
- **按量余额**：控制台返回的按量付费余额（如可用）；
- **套餐**：当前生效套餐的名称；
- **更新于**：最近一次成功读取的时间。

页面还提供「刷新」按钮，自动刷新间隔可在设置页调整（关闭 / 1 / 5 / 15 分钟，默认 5 分钟，保存在页面侧）。Host 端会把 15 秒内的状态请求合并，手动「刷新」会强制读取最新数据（2 秒节流）。控制台连续多次不可达时会进入最长 4 分钟的退避，期间直接复用上次的失败结果，不再连续请求。设置页会提示「积分胶囊只在模型提供商为 antdigital 时显示；本插件不配置模型 API」。如果刷新失败但仍有上次数据，会显示「上次刷新失败，以下为上次数据」以及上次成功更新的日期和时间；Cookie 过期时胶囊会变灰并显示「已过期」。

Cookie 输入框默认遮盖内容，可点「显示/隐藏」切换；清除 Cookie 需要二次确认。保存手动 Cookie 时可勾选「同时重置一键登录窗口」（默认勾选），避免之后一键登录重新发现旧账号并覆盖当前 Cookie。

[![DSH 设置页：蚂蚁数科 MaaS 积分状态卡与一键登录](docs/images/antdigital-login-success1.png)](docs/images/antdigital-login-success1.png)

设置页额度卡片（剩余 / 总量、最早到期、按量余额、套餐）与一键登录入口。

[![DSH 设置页：控制台 Cookie 管理区](docs/images/antdigital-login-success2.png)](docs/images/antdigital-login-success2.png)

控制台 Cookie 管理区：手动粘贴、显示 / 隐藏、保存与清除。

### 4. 输入框积分胶囊

当模型选择器的 provider 是 `antdigital` 时，输入框旁会出现一个胶囊：

```text
积分 5683.22 · 到期 2027-01-18
```

把鼠标悬停在胶囊上，可以查看更详细的信息：

- 剩余 / 总量 Credits；
- 已用 Credits 和百分比；
- 最早到期的完整时间，以及「N 天后到期」这样的相对天数；
- 当前套餐名称；
- 按量付费余额；
- 最后刷新时间。

胶囊的显示状态：

- 没有配置 Cookie：`积分 未配置`；
- 读取失败：`积分 读取失败`，悬停可看具体错误；
- 之前有成功数据、但本次刷新失败：保留上次数值并追加 `· 旧`，提示中会说明数据可能已过期；
- 模型选择器选的不是 `antdigital` 提供商：胶囊不显示；
- 空白会话尚未手动选择模型时，胶囊按当前模型目录的默认模型判断 provider；默认模型属于 `antdigital` 时也会显示；
- 控制台没有返回到期信息时：只显示 `积分 <剩余>`，不显示到期日期；
- 胶囊可以用键盘聚焦，完整额度信息在无障碍描述中；错误通过独立的隐藏状态区域播报。

### 5. 自动刷新与语言

- 设置页和输入框胶囊都会在打开时读取一次，然后按设置的间隔自动刷新（默认 5 分钟，可关闭或调为 1/5/15 分钟）；Host 端会合并 15 秒内的重复状态请求。Cookie 卡片会显示 Cookie 的保存时间。
- 刷新失败但已有旧数据时，设置页会标注「上次刷新失败，以下为上次数据」和上次成功时间；胶囊会显示 `· 旧`。
- 保存或清除 Cookie、一键登录成功、点击设置页「刷新」后，正在显示的设置页和输入框胶囊会立即更新。
- 界面支持中文和英文，根据 DSH 当前语言显示。
- 一键登录进行中，设置页会显示登录提示和「取消登录」按钮，并暂时禁用手动保存、清除和刷新，避免操作冲突。

## 环境要求

- DeepSeek Harness 0.2.2-rc.5 或更高版本（`package.json` 声明 `engines.dsh: ">=0.2.2-rc.5 || >=0.3.0-rc.1"`；插件路由依赖 0.2.2-rc.5 起提供的 `connection.admit` 路由准入，已兼容 DSH 0.3.0）。
- 插件路由使用 DSH 自身的浏览器/API 认证并只允许 owner；请从已登录的 DSH 页面使用。不要把 DSH Web 暴露给不可信网络。
- 蚂蚁数科 MaaS 控制台账号，能登录 `maas.antdigital.com`。只有 API Key、不能登录控制台的情况下无法使用本插件。
- 一键登录需要本机安装 Microsoft Edge 或 Google Chrome，并且只能在运行 DSH 的本机页面使用；远程访问请手动粘贴 Cookie。
- 手动粘贴 Cookie 可以使用任意浏览器。
- 如果要看到输入框积分胶囊，需要自行在 DSH 中配置 provider id 为 `antdigital` 的模型接入。配置步骤见下文「配置 DSH 的 antdigital 模型」。本插件不负责配置模型 API Key。
- DSH 主机（Host）和你的浏览器都需要能访问 `maas.antdigital.com`。
- 已在 Windows 上使用 DSH Desktop 0.2.2-rc.5 与 0.3.0-rc.4 验证。macOS/Linux 的界面和 Host 逻辑已实现，一键登录的浏览器路径和本地调试接口未实测；一键登录不可用时请改用手动 Cookie。

## 新用户注册与领取积分

已有蚂蚁数科 MaaS 账号的用户可以跳过本节。

1. 打开 <https://maas.antdigital.com/>，点击登录/注册。
2. 按页面提示完成注册并登录（登录方式以页面提供的为准，例如账号密码、短信或支付宝扫码）。
3. 进入 **套餐 / Pricing** 页面（<https://maas.antdigital.com/pricing>），领取新用户免费版额度。当前页面显示新用户可领 1,000 Credits，新客限 1 次；具体额度和活动规则以控制台当前页面为准。
4. 在控制台的 **API Key**（或 API 密钥 / 密钥管理）页面创建一个 API Key，复制并妥善保存。
   - 这个 API Key 用于 DSH 调用蚂蚁数科模型。
   - 插件显示积分还需要登录控制台（一键登录或手动粘贴 Cookie）；API Key 不能代替控制台登录 Cookie。
5. 如果控制台页面提示需要完成实名认证、邀请活动或其他步骤，按页面提示操作。

> 新用户免费额度属于蚂蚁数科的活动，可能会调整或结束；请以控制台当前页面为准。

### 邀请好友，双方各得 2,000 Credits

[![蚂蚁数科 MaaS「邀请有礼」弹窗](docs/images/antdigital-invite-reward.png)](docs/images/antdigital-invite-reward.png)

控制台左下角的「邀请新人」入口会打开「邀请有礼」弹窗，可以复制邀请链接或推荐码分享给好友：

- 好友通过邀请链接注册，或在注册后 24 小时内填写推荐码并绑定邀请关系后，双方各得 2,000 Credits。截图中的账号已累计成功邀请 2 人、获得 4,000 Credits。
- 仅限新用户参与；每日拉新上限 10 人。
- 邀请链接和推荐码的有效期、奖励到账时间及其他规则以页面和「活动细则」为准；邀请奖励会作为单独的套餐出现在「我的订阅」中。

> 截图中的邀请人数和奖励只是示例。活动由蚂蚁数科提供并可能随时调整，本插件不参与活动规则，也不会自动领取或邀请。

### 在控制台查看 Credits 明细

[![蚂蚁数科 MaaS 控制台「我的订阅」页面](docs/images/antdigital-console-subscription.png)](docs/images/antdigital-console-subscription.png)

登录控制台后打开「我的订阅」，可以查看：

- 顶部「可用 Credit 总余额」显示剩余 / 总量（截图中为 5,466.95 / 6,000），「本月已消耗 Credit」显示本月已用（533.05），以及生效中套餐数量（3 个）。
- 每个套餐卡片显示已用 / 总量、剩余百分比、到期日期和状态。截图中第一个套餐为 500.68 / 2,000，右侧显示剩余 74.96%；邀请奖励、试用包等会分别列出。
- 页面提示套餐按「先买先扣」消耗，到期时未使用的余额自动作废。

插件把这些数据汇总后显示在设置页：剩余 / 总量、已用、最早到期，以及一个生效套餐名称（控制台返回的第一个生效套餐）。插件不会列出每个套餐的完整明细，具体套餐请以控制台「我的订阅」为准；截图中的数值只是示例，会随使用变化。

## 安装

### 从 GitHub Release 安装（推荐）

1. 打开 <https://github.com/LxxfyHcc/dsh-antdigital-credits/releases>，下载最新版本的 `dsh-antdigital-credits-<版本>-source.zip`。
2. 解压 ZIP，得到 `dsh-antdigital-credits` 文件夹（这里面直接有 `package.json`）。
3. 在 DSH 中打开 **插件（Plugins）** 页面，点击 **添加插件（Add plugin）**。
4. 选择或填写解压后的 `dsh-antdigital-credits` 文件夹路径。
5. 确认插件出现在插件列表中并已启用。如果设置页暂时看不到插件，刷新 DSH 页面或重启 DSH。
6. 打开 **设置 → 蚂蚁数科 MaaS**。

### 从源码安装

1. `git clone https://github.com/LxxfyHcc/dsh-antdigital-credits.git`
2. 在 DSH 插件页选择该文件夹作为本地插件目录并启用。
3. 后续修改文件后，通常需要在插件页停用再启用插件来加载新代码；界面没有更新时按 Ctrl+R 刷新 DSH 页面。

### npm 方式

这个插件目前**还没有发布到 npm**。发布后可以在「添加插件」中直接填写 `dsh-antdigital-credits`。

release 中附带的 `dsh-antdigital-credits-<版本>.tgz` 是 npm 格式包，适合发布到 npm 或作为高级用户的 `file:` 依赖手动安装；普通用户使用源码 ZIP 即可。

### 更新插件

1. 下载新版本的 ZIP，解压后放到原插件目录或新目录。
2. 如果替换了同一个目录，在插件页停用再启用插件。
3. 按 Ctrl+R 刷新 DSH 页面；如果 Host 代码有变化且界面仍未更新，重启 DSH。
4. 更新前如果担心 Cookie 失效，先记下当前 Cookie，或更新后重新一键登录。

## 配置 DSH 的 antdigital 模型

这一步是为了让对话能用上蚂蚁数科的模型，并让输入框积分胶囊出现。插件本身不修改模型设置；以下操作在 DSH 自带的「模型」页面里完成。如果你已经配置了 provider id 为 `antdigital` 的模型，可以跳过本节。

1. 在 DSH 中打开 **设置 → 模型（Models）**。
2. 点击 **添加模型提供商（Add model provider）**。
3. 在「添加方式」中选择 **自定义模型 API（Custom model API）**。
4. 填写提供商信息：
   - **Provider ID**：`antdigital`。这个 ID 必须完全一致（小写、无空格），插件只识别 `antdigital` 这个 provider id。
   - **显示名称**：可填 `蚂蚁数科 MaaS` 或任意名称。
   - **API 协议**：选择 **OpenAI Chat Completions**。
   - **API 地址（Base URL）**：`https://maas-api.antdigital.com/v1`
   - **API 密钥**：粘贴你在蚂蚁数科 MaaS 控制台创建的 API Key。
5. 在 **模型目录** 中点击 **添加模型**，填写模型 ID。常用的模型 ID 有：
   - `deepseek-v4.1-flash-1214`
   - `glm-5.3-flash`
   - `minimax-m4`
   - `glm-5.4`

   模型 ID 必须与控制台模型列表中的 ID 完全一致，以控制台实际显示为准。多个模型可以逐个添加。
   - 也可以尝试点击 **获取可用模型**，让 DSH 从该 API 拉取模型列表；如果拉取不到，请手动添加。
6. 点击 **保存**。
7. 回到对话页面，在模型选择器中选择 provider 为 `antdigital` 的模型。
8. 如果胶囊没有立即出现，按 Ctrl+R 刷新 DSH，或把模型切换到其他 provider 再切回来。

> API 密钥用于模型调用，插件读取积分使用的是控制台登录 Cookie。两者不是同一个东西，都需要配置。

## 快速开始

已有蚂蚁数科 MaaS 账号、API Key 或 `antdigital` provider 的用户可以跳过对应步骤。

1. 新用户先注册并领取免费积分、创建 API Key（见「新用户注册与领取积分」）。
2. 安装并启用插件（见「安装」）。
3. 在 DSH 的模型设置中配置 provider id 为 `antdigital` 的模型（见「配置 DSH 的 antdigital 模型」）。
4. 打开 **设置 → 蚂蚁数科 MaaS**，点击 **一键登录**，在弹出的 Edge/Chrome 窗口中登录蚂蚁数科控制台。
5. 登录成功后，设置页会显示剩余额度、到期时间和余额；回到对话，选择 provider 为 `antdigital` 的模型，输入框旁会出现积分胶囊。

如果不想使用一键登录，按下文的「手动粘贴 Cookie」操作即可。

## 使用详解

### 打开设置页

在 DSH 左侧（或顶部的设置入口）打开 **设置**，左侧分组中可以看到 **蚂蚁数科 MaaS**，图标和标题是「蚂蚁数科 MaaS 积分」。

如果看不到这个分组：

- 确认插件已在「插件」页面启用；
- 按 Ctrl+R 刷新 DSH 页面；
- 还不行时重启 DSH。

### 一键登录的完整流程

1. 在设置页的「一键登录」卡片中点击 **一键登录**。
2. 按钮会短暂显示「正在打开登录窗口…」，随后插件启动 Edge 或 Chrome。
3. 浏览器打开 `https://maas.antdigital.com/console`，通常会自动跳转到蚂蚁数科统一登录页（域名可能包含 `cloudauth.cloud.alipay.com`）。
4. 你可以使用账号密码、短信验证、支付宝扫码等方式登录。
5. 登录成功并回到 `maas.antdigital.com` 控制台后，插件会在后台检查控制台 Cookie：
   - 检查到有效账号后，自动保存 Cookie；
   - 页面显示「登录成功，Cookie 已自动保存。」；
   - 登录窗口会自动关闭。
6. 设置页的额度卡片和输入框胶囊会随即刷新。

等待登录期间：

- 登录卡片会显示「请在弹出的浏览器窗口中登录蚂蚁数科控制台。登录成功后会自动保存 Cookie 并关闭窗口。」；
- 按钮变为 **取消登录**；
- 设置页的手动保存、清除和刷新按钮会暂时不可用，页面会说明原因；
- 登录成功后会自动关闭窗口；取消、超时或关闭窗口也会结束本次登录。

> 一键登录只在运行 DSH 的本机页面显示。通过远程浏览器访问 DSH 时，设置页会隐藏一键登录卡并提示手动粘贴 Cookie；浏览器窗口打开在 DSH 主机上，远程浏览器看不到它。即使通过 SSH 端口转发让地址看起来像 `localhost`，窗口仍然开在 DSH 主机上，这是该功能的固有限制。

第一次登录：

- 一键登录使用的是插件独立浏览器配置，**不会复用你日常浏览器的登录态**。
- 即使你平时在 Edge/Chrome 里已经登录过蚂蚁数科，第一次点一键登录仍然需要在弹出的窗口里再登录一次。
- 登陆成功后，这个独立浏览器会保留登录态；下次点击一键登录时通常会自动识别并快速关闭窗口，直到控制台会话过期。

取消与超时：

- 点「取消登录」会结束本次登录流程并关闭登录窗口，不会删除之前保存的 Cookie。
- 关闭登录窗口也会结束本次登录；设置页会提示登录未完成。
- 等待超过 10 分钟后，插件会结束本次登录并关闭窗口。

登录窗口的浏览器配置目录：

- Windows：`%LOCALAPPDATA%\dsh-antdigital-credits\browser-profile`
- macOS：`~/Library/Application Support/dsh-antdigital-credits/browser-profile`
- Linux：`${XDG_CONFIG_HOME:-~/.config}/dsh-antdigital-credits/browser-profile`

这个目录里保存的是蚂蚁数科控制台的浏览器登录态，作用类似普通浏览器保存的 Cookie。点击设置页的 **清除 Cookie** 会同时清理已保存的 Cookie 和这个登录窗口的浏览器数据。如果浏览器仍占用该目录导致清理失败，页面会显示提示；请关闭残留的插件登录窗口后重试。

如果找不到 Edge/Chrome、浏览器无法启动、或登录窗口没有弹出：

- 确认本机已安装 Microsoft Edge 或 Google Chrome；
- 关闭可能残留的插件登录窗口，再试一次；
- 仍然不行时，改用「手动粘贴 Cookie」。

### 手动粘贴 Cookie

1. 在浏览器里登录 `https://maas.antdigital.com`，打开控制台（能看到额度、用量或 API Key 页面）。
2. 按 F12（或右键 → 检查）打开开发者工具，切换到 **Network（网络）**。
3. 刷新页面，或在控制台里点一下会发起请求的页面。
4. 在请求列表中选择一条 XHR/Fetch 类型、Host 为 `maas.antdigital.com` 的请求（例如账号信息、余额、额度相关的请求）。 
5. 右键该请求，选择 **复制（Copy）** → **复制请求标头（Copy request headers）**，或者 **复制为 cURL (bash)**。
6. 回到 DSH 的 **设置 → 蚂蚁数科 MaaS**，把复制的内容整个粘贴到「控制台 Cookie」文本框。
7. 点击 **保存 Cookie**。插件会自动提取其中的 Cookie 行，请求控制台验证后保存。

注意：

- **不要**从开发者工具的 Cookie 详情表格里逐个复制。表格里的值可能被截断；请使用请求标头或 cURL。
- 只复制 Cookie 值也可以，只要粘贴内容里包含 `name=value` 形式的 Cookie 即可。
- 输入框默认遮盖内容，可点「显示/隐藏」切换；保存成功后草稿会清空。
- 保存手动 Cookie 时默认勾选「同时重置一键登录窗口」，避免之后一键登录重新发现旧账号并覆盖当前 Cookie；如果你仍想保留一键登录窗口的旧登录态，可以取消勾选。
- 如果你在访问控制台时使用的是代理或特殊网络环境，确保 DSH 主机也能访问 `maas.antdigital.com`。
- 保存时插件会请求 `userInfo` 校验；如果提示「Cookie 无效或已过期」，重新登录控制台后再复制一次。
- 保存新的 Cookie 会替换之前保存的 Cookie。
- 现在已保存 Cookie 时，输入框会显示提示；点「清除 Cookie」需要再次确认，确认后会清除本机保存的 Cookie 和登录窗口的浏览器数据。

### 设置页各字段说明

- **剩余 / 总量**：Token Plan 剩余 Credits / 总 Credits。数字可能带小数，页面会保留两位小数显示。
- **已用**：已消耗 Credits；控制台返回百分比时同时显示百分比。
- **最早到期**：当前生效套餐中最早的到期时间。插件优先使用套餐明细中剩余额度大于 0 的套餐的到期时间；没有明细时使用控制台返回的最近到期天数推算。
- **按量余额**：按量付费余额。控制台没有返回该数据时不显示这一行。
- **套餐**：当前生效套餐的名称；认不到名称时显示默认的 `Token Plan for Agent`。
- **更新于**：最近一次成功读取的本地日期和时间。
- **刷新**：立即重新读取，设置页和输入框胶囊一起刷新；等待一键登录期间不可用。
- **控制台 Cookie**：手动粘贴区域；默认遮盖内容，可点「显示/隐藏」；已保存 Cookie 时占位文字会变化。
- **保存 Cookie**：校验并保存手动粘贴的内容；默认同时重置一键登录窗口。
- **清除 Cookie**：删除本机保存的 Cookie，同时尝试删除一键登录浏览器的配置目录；需要二次确认。
- **一键登录**：启动独立浏览器窗口登录；等待期间显示「取消登录」。远程页面不显示此卡片。

读取失败时，设置页会用文字说明错误，常见的包括：

- `Cookie 无效或已过期`：登录态失效，重新登录或粘贴新的 Cookie；
- `无法连接蚂蚁数科控制台`：DSH 主机网络无法访问控制台；
- `控制台返回 HTTP ...`：控制台返回了非成功状态；
- `控制台账号信息中没有 tenantId`：当前账号没有可用的 MaaS 租户信息；
- `控制台额度接口返回格式异常`：控制台接口返回结构发生变化。

### 输入框积分胶囊

- 只会在模型选择器当前 provider 为 `antdigital` 时显示。
- 显示格式：`积分 <剩余> · 到期 <YYYY-MM-DD>`；没有到期信息时只显示 `积分 <剩余>`。
- 鼠标悬停时，标题中会显示剩余/总量、已用、最早到期完整时间与相对天数、套餐、按量余额和更新时间。
- 未配置 Cookie 时显示 `积分 未配置`；读取失败时显示 `积分 读取失败`；之前有数据但本次刷新失败时保留上次数值并追加 `· 旧`。
- 悬停或键盘聚焦胶囊可以查看完整详情；键盘用户的可访问描述中包含剩余/总量、已用、到期、套餐、余额、更新时间和错误信息。
- 如果模型选择器切换到了其他 provider，胶囊会消失；这并不是插件错误。
- 如果看不到胶囊，请确认：
  1. 当前选中的模型属于 `antdigital` provider（空白会话则看当前模型目录的默认模型）；
  2. 插件已启用；
  3. 已在设置页保存 Cookie 或完成一键登录；
  4. 设置页没有报错。
- 要看到 provider 为 `antdigital` 的模型，需要你在 DSH 的模型/Provider 设置中接入蚂蚁数科 MaaS 的模型。本插件不会替你配置或校验 API Key。

## 数据来源与刷新

插件通过蚂蚁数科控制台的网页接口读取额度，不使用 API Key 查询：

```text
GET https://maas.antdigital.com/onexapi/common/spi/userInfo
GET https://maas.antdigital.com/api/v1/tenants/<tenantId>/credit/plan/overview
GET https://maas.antdigital.com/api/v1/tenants/<tenantId>/credit/plan/packages
GET https://maas.antdigital.com/api/v1/tenants/<tenantId>/balance
```

- `userInfo` 用来确认登录态并获取 `tenantId`。
- `credit/plan/overview` 提供总额、已用和剩余 Credits。
- `credit/plan/packages` 提供套餐明细和到期时间（可选）。
- `balance` 提供按量付费余额（可选）。
- 这些是控制台内部使用的接口，官方没有承诺其稳定性；蚂蚁数科调整接口后，插件可能需要更新。
- 插件不查询用量历史、不查询单个 API Key 的消耗，也不提供账单明细。
- Cookie 随控制台登录态过期；过期后需要重新一键登录或重新粘贴 Cookie。

## 隐私与安全

- Cookie 保存在 DSH 本机凭据库的插件记录中，记录名为 `dsh-antdigital-credits/console-cookie`；旧版本使用的 `ANTDIGITAL_CONSOLE_COOKIE` 中由本机凭据文件保存的值会自动迁移，环境变量不再作为 Cookie 来源。
- Cookie 只由插件的 Host 发送给 `maas.antdigital.com`，不会返回给 DSH 浏览器前端，也不会被本插件发送到其他网站。
- 插件路由声明 `auth: 'required'`（DSH 0.3.0+，由 WebServer 统一做浏览器/API 认证和 Host/Origin 信任检查并传入 Peer）或使用 `connection.admit`（0.2.2-rc.5），只允许 owner principal；未认证、跨源或非 owner 请求会被拒绝。
- 一键登录的浏览器配置保存在本机用户目录，包含控制台登录态；点击「清除 Cookie」会尝试删除它。创建该目录时会收紧 NTFS 权限（移除继承，仅保留当前用户完全控制）；勾选「登录成功后立即清理登录窗口数据」后，每次一键登录成功都会自动删除该目录（下次登录需重新登录控制台）。这个目录的作用和普通浏览器记住网站登录类似，请像保护浏览器账号一样保护它。
- 一键登录通过浏览器调试**管道**（`--remote-debugging-pipe`，与浏览器进程的 stdio 直连）读取 Cookie，不监听任何网络端口；管道不可用时登录直接失败并引导手动粘贴 Cookie（1.4.0 起不再回退到 TCP 调试端口）。插件通过控制台 URL 对应的 Cookie 读取登录态，只保留 `maas.antdigital.com` 和 `.antdigital.com` 的控制台 Cookie，不会保存其他域名的 SSO Cookie。该功能仅在本机页面使用。
- 积分胶囊可以点击（或按 Enter）展开详情浮层：剩余/已用/到期/套餐/按量余额与更新时间；按 Esc 或点击浮层外关闭。
- 插件对控制台应答设置 8 MB 大小上限，请求体上限 128 KB（超限返回 413）；Cookie 保存前会先在 Host 侧验证登录态。
- 额度读取结果缓存 15 秒，保存、清除或登录成功后立即失效；并发的手动刷新会合并为一次控制台请求。
- 插件不会读取或保存你的控制台密码；登录、短信验证、扫码都由浏览器页面处理。
- 即使插件路由有鉴权，也不要将 DSH Web 暴露给不可信网络。一键登录会在运行 DSH 的机器上打开浏览器，远程浏览器看不到该窗口；远程访问请手动粘贴 Cookie。
- 插件不会收集或上传遥测数据。
- 本插件与蚂蚁数科官方无关；使用控制台接口带来的账号和合规风险请自行评估。
- 本插件不会读取、修改或上传你配置在 DSH 中的模型 API Key。

卸载或清理时：

- 建议先在设置页点击「清除 Cookie」，再停用或移除插件。
- 如果已经移除插件，本机凭据库中的 `dsh-antdigital-credits/console-cookie` 记录和上面的浏览器配置目录可能仍然存在；重新安装插件后可以点击「清除 Cookie」，也可以手动删除该浏览器配置目录。
- 清除 Cookie 只会清除本机插件保存的 Cookie 和专用浏览器配置，不会退出你在其他浏览器或设备上的控制台登录。

## 常见问题与排查

**看不到「蚂蚁数科 MaaS」设置分组**

- 确认插件在「插件」页面已启用；
- 按 Ctrl+R 刷新 DSH；
- 重启 DSH 后再检查；
- 确认安装的文件夹里直接有 `package.json`。

**看不到「一键登录」卡片，或界面样式是旧版本**

- 按 Ctrl+R 刷新 DSH 页面；
- 在插件页停用再启用插件；
- 如果之前安装过旧版本，确认插件目录里的 `package.json` 版本是 `1.3.0`（或更新的版本）。

**点了一键登录，但没有浏览器窗口出现**

- 确认本机安装了 Edge 或 Chrome；
- 检查是否有上次遗留的插件登录窗口没有关闭；关闭后重试；
- 在设置页点「取消登录」，再重新点「一键登录」；
- 仍然无法启动时，改用手动粘贴 Cookie。

**浏览器打开了，但没有自动跳转登录页**

- 检查网络是否能访问 `maas.antdigital.com`；
- 刷新浏览器窗口；
- 直接访问 `https://maas.antdigital.com/console`；
- 或者取消登录后改用手动 Cookie。

**登录完成了，但窗口一直不关闭 / 没有提示登录成功**

- 确认你已经登录成功，并且页面回到了 `maas.antdigital.com` 控制台；
- 等待几秒，让插件检查 Cookie；
- 如果登录页在循环跳转，尝试重新登录或换用支付宝/短信方式；
- 点「取消登录」后再次一键登录；
- 也可以直接使用手动粘贴 Cookie。

**提示「Cookie 无效或已过期」或「控制台登录态已失效」**

- 控制台会话已过期，重新一键登录；
- 或重新登录浏览器中的控制台，复制新的 Cookie；
- 保存 Cookie 前确认复制的是最新的请求内容。

**提示「未找到 Microsoft Edge 或 Google Chrome」/「无法启动登录浏览器」**

- 安装 Edge 或 Chrome；
- 确认浏览器没有被企业策略禁止远程调试；
- 关闭残留的插件登录窗口后重试；
- 或改用手动粘贴 Cookie。

**提示「无法连接蚂蚁数科控制台」**

- 确认 DSH 主机（运行 DSH 的电脑）能访问 `https://maas.antdigital.com`；
- 检查代理、VPN、防火墙或 DNS；
- 在浏览器里能打开控制台，不代表 DSH 的 Host 进程也一定能访问，请同时检查；
- 稍后重试。

**提示「控制台账号信息中没有 tenantId」**

- 确认你登录的是正确的蚂蚁数科 MaaS 账号；
- 打开控制台确认账号已经开通 MaaS / Token Plan；
- 如果控制台本身没有可用的租户信息，请联系蚂蚁数科侧确认账号状态。

**对话时报 API 密钥无效 / 模型不存在 / 模型不允许访问**

- 检查 Provider ID 是否完全等于 `antdigital`；
- 检查 API 地址是否为 `https://maas-api.antdigital.com/v1`；
- 检查 API Key 是否从蚂蚁数科控制台正确创建并粘贴；
- 检查模型 ID 是否与控制台模型列表完全一致（区分大小写，注意不要把显示名称当成模型 ID）；
- 修改后点「保存」，再回到对话重新选择模型。

**提示「控制台额度接口返回格式异常」**

- 控制台接口可能发生变化；
- 先尝试刷新；如果持续出现，请查看仓库是否有新版本，或在 Issue 中反馈。

**手动粘贴的 Cookie 保存不了**

- 不要从 Cookie 详情表格复制（可能被截断），请使用请求标头或 cURL；
- 确认请求的 Host 是 `maas.antdigital.com`；
- 刷新控制台后重新复制；
- 如果登录态已过期，先重新登录；
- 如果是「格式无效」，确认粘贴内容里有 `name=value` 形式的 Cookie。

**输入框没有积分胶囊**

- 确认当前模型的 provider 是 `antdigital`（空白会话看默认模型；大小写和拼写都要一致）；
- 在设置页确认 Cookie 已配置且没有错误；
- 在插件页确认插件已启用；
- 按 Ctrl+R 刷新 DSH；如果仍不行，切换到其他 provider 再切回来，或重启 DSH；
- 如果当前模型（或空白会话的默认模型）不是 `antdigital`，胶囊不会显示，这是预期行为。

**积分胶囊显示的是旧数据**

- 等待最多 5 分钟自动刷新；
- 在设置页点「刷新」；
- 刚完成一键登录或保存 Cookie 后，插件会自动刷新；
- 如果数据一直不更新，查看设置页的错误提示；
- 胶囊追加 `· 旧` 表示保留的是上次数值，本次刷新失败。

**提示 DSH 登录态已失效，或「仅允许 DSH 所有者访问」**

- 重新打开 DSH 启动时打印的地址，或按 Ctrl+R 刷新已登录的 DSH 页面；
- 确认使用的是 DSH 所有者页面，而不是非 owner 的共享/API 访问；
- 插件路由不接受未认证请求，也不接受其他本机端口的跨源请求。

**远程访问时看不到「一键登录」卡片**

- 这是预期行为：一键登录会在运行 DSH 的电脑上打开浏览器，远程浏览器看不到该窗口；
- 请使用「手动粘贴 Cookie」区域。

**清除 Cookie 后提示登录窗口数据未能清理**

- 关闭可能残留的插件登录浏览器窗口（独立 Edge/Chrome 窗口）后重试；
- 清除操作已删除已保存的 Cookie；残留的是专用浏览器配置目录。

**清除 Cookie 会退出我其他浏览器里的登录吗？**

- 不会。清除 Cookie 只删除本机 DSH 保存的 Cookie 和插件专用浏览器配置；你日常使用的浏览器登录状态不受影响。

**切换蚂蚁数科账号**

- 在设置页点「清除 Cookie」（需要二次确认），然后重新一键登录或手动粘贴新账号的 Cookie；
- 或者保存新 Cookie 时保持「同时重置一键登录窗口」勾选，避免下次一键登录复用旧账号；
- 同一时间只会保存一个账号的 Cookie。

## 卸载

1. 打开设置 → 蚂蚁数科 MaaS → 点击「清除 Cookie」，清除本机 Cookie 和插件专用浏览器配置。
2. 在 DSH 插件页停用或移除插件。
3. 如果已经提前移除了插件，可以重新安装后清除 Cookie，或手动删除上面的 `browser-profile` 目录；本机凭据库中的 `dsh-antdigital-credits/console-cookie` 记录也建议清理。
4. 本插件不会删除或修改你为模型配置的 provider 和 API Key。

## 限制与已知问题

- 本插件不是蚂蚁数科官方产品，读取的是控制台内部接口；接口变化可能导致插件失效。
- 插件只读取 Token Plan Credits、到期信息、套餐和按量余额；不提供用量历史、按 Key 消耗、账单明细或通知。
- 不支持离线使用；DSH Host 必须能访问 `maas.antdigital.com`。
- 控制台 Cookie 会过期；过期后需要重新登录，不会自动绕过 SSO 或短信验证。
- 同一时间只支持一个蚂蚁数科账号的 Cookie。
- 一键登录依赖本机 Edge/Chrome 及其本地调试接口，并且只能在运行 DSH 的本机页面使用；在禁用远程调试的环境中可能无法启动。远程访问请使用手动粘贴。
- 一键登录不会复用你日常 Edge/Chrome 的登录态；独立浏览器配置第一次需要单独登录。
- 输入框胶囊只对 provider 为 `antdigital` 的模型显示；其他 provider 不显示。
- 最早到期日期来自控制台数据，控制台没有返回时可能只显示剩余 Credits。
- 已在 Windows 上验证；macOS/Linux 的一键登录未实测。
- 不同 DSH 版本可能调整插件 API；如升级 DSH 后异常，请查看新版本插件或反馈。
- 登录窗口或插件异常的排查请先查看「常见问题与排查」；仍无法解决时在仓库 Issue 中附上 DSH 版本、插件版本和错误提示（请勿附带完整 Cookie）。

## 开发与打包

- 本插件是纯 ESM JavaScript，没有运行时 npm 依赖，也不需要构建步骤。
- `index.js`：Host 端插件，注册 `/plugins/dsh-antdigital-credits/` 下的接口，负责控制台请求、凭据记录存储和一键登录浏览器流程；所有路由通过 `connection.admit` 要求 DSH owner 认证。
- `client.js`：Web 端界面，注册设置页和输入框胶囊。
- `locale/zh.json`、`locale/en.json`：插件详情页元数据和界面语言资源。
- `cordis.patch.yml`：把插件注册到 DSH 的 Loader patch。
- `icon.svg`：插件图标。
- `docs/images/`：README 与市场展示使用的截图（插件界面与控制台页面）。
- `package.json`：插件清单、导出项、打包文件列表和版本号。
- 打包：在插件目录执行 `pnpm pack`，会生成 `dsh-antdigital-credits-<版本>.tgz`；发布用的源码 ZIP 可用 `git archive` 生成。
- 测试：在插件目录执行 `npm test`（等价于 `node test/plugin.test.js`），覆盖 Cookie 解析、凭据迁移、路由鉴权和状态缓存。
- 已验证环境：Windows、DSH Desktop 0.3.0-rc.4（此前为 0.2.2-rc.5）。一键登录用 Node 的子进程 stdio 直连 Edge/Chrome 的 DevTools 调试管道（`--remote-debugging-pipe`，无网络端口，管道不可用即失败并引导手动粘贴），并通过浏览器级 `Storage.getCookies` 只读取控制台 URL 对应的 Cookie。
- 修改插件的 Host 代码后，可能需要重启 DSH；仅修改客户端界面时，刷新页面或切换插件通常即可。

## 版本记录

- **1.4.3**：修复 DSH 沙箱下一键登录失败——桌面端沙箱会把插件 Host 直接 spawn 的子进程降为只读受限令牌，Edge 无法创建专用登录窗口的配置目录（报「无法读取和写入其数据目录」），登录浏览器根本无法启动。现改经 `ctx.subprocess`（宿主自身令牌 + kill-on-close Job）拉起 `login-bridge.cjs` 桥接助手：由它启动 Edge（DevTools 管道不变，仍无任何 TCP 调试端口）、轮询 Cookie 并上报候选值，Host 校验通过后保存并关闭助手。无 UI 变化。

- **1.4.2**：npm 首次发布——package.json 补充 `repository` 字段（npm 页面与市场目录可自动回链 GitHub 仓库），无功能改动；GitHub 发布内容与 1.4.1 相同（仅多此字段）。

- **1.4.1**：修正「最早到期」在套餐余额耗尽时的显示精度——控制台此时只提供相对天数（`nearestExpireDays`），此前直接用「刷新时刻 + N 天」，到期时间的时分秒恰好等于刷新时刻；现归一到该日本地 23:59:59（「该日到期」语义）。套餐有剩余时的精确到期时间戳不受影响。

- **1.4.0**：安全硬化——一键登录彻底移除 TCP 调试端口回退：管道不可用时登录直接失败并引导手动粘贴 Cookie，登录期间不再出现任何网络端口监听（同时移除 `DevToolsActivePort` 读取与校验路径）；宿主鉴权失败（401/403）时客户端显示专属引导文案（重启 DSH / 刷新页面 / 确认插件版本），不再显示笼统的「HTTP 401」。功能与 1.3.4 相同。

- **1.3.4**：修复 DSH 0.3.0 下设置页与胶囊一直提示「DSH 登录态已失效」的问题——0.3.0 起 WebServer 按路由声明的 `auth` 策略完成来源与凭据校验并把 Peer 传给 handler，插件改为声明 `auth: 'required'` 并直接校验 Peer 的 owner 主体，不再自行调用 `connection.admit`（0.2.2-rc.5 上保留原路径，双代宿主兼容）。功能与 1.3.3 相同。

- **1.3.3**：兼容 DSH 0.3.0——`engines.dsh` 放宽为 `">=0.2.2-rc.5 || >=0.3.0-rc.1"`（新增 0.3.0 预发布分支，npm 严格解析下 0.3.0-rc.x 也可安装）；已在 DSH Desktop 0.3.0-rc.4 上验证路由注册、凭据存取、设置页与输入框插槽。功能与 1.3.2 相同。

- **1.3.2**：控制台连续不可达 3 次后进入退避（1→2→4 分钟），期间复用上次失败结果不再连打控制台，任意成功即重置；自动刷新间隔可在设置页调整（关闭/1/5/15 分钟，保存在页面侧）；Cookie 卡片显示保存时间（凭据记录新增 `storedAt`，旧记录兼容）；积分胶囊在登录态过期时变灰、显示「已过期」并带红点标识。

- **1.3.1**：安全加固——创建登录浏览器配置目录后收紧 NTFS ACL（移除继承、仅保留当前用户完全控制）；新增「登录成功后立即清理登录窗口数据」开关（默认关闭，保存在页面侧），开启后每次一键登录成功自动删除专用浏览器数据；`normalizeCookie` 改为逐行解析，消除超长粘贴下的二次回溯风险；新增 GitHub Actions CI（语法检查 + 测试）与 Release 附件 sha256；`removeLoginProfile` 删除前复查符号链接；关键操作（Cookie 存取、登录开始/成功）写入审计日志。

- **1.3.0**：一键登录默认改用 DevTools 调试管道（`--remote-debugging-pipe`，不再监听 TCP 调试端口），管道不可用时自动回退并提示；改用浏览器级 `Storage.getCookies` 读取登录 Cookie（浏览器级连接上不存在 `Network.getCookies`，旧接口仅作回退）；`/status?fresh=1` 加 2 秒节流防止异常 UI 连打控制台；积分胶囊可点击/回车展开详情浮层（剩余、已用、到期、套餐、按量余额、更新时间），未配置或出错时浮层给出引导；登录过程区分「正在打开浏览器」与等待阶段并显示剩余分钟数，回退时提示兼容模式，失败后提供「改用手动粘贴 Cookie」直达按钮；修复 Desktop 页面（`dsh-app://` 自有协议）被客户端误判为远程导致一键登录卡片隐藏的问题——本机判定改由 Host 根据请求来源 socket 给出（`/login/status` 的 `local` 字段）。
- **1.2.8**：Host 路由改用 DSH `connection.admit` 做 owner 认证并拒绝跨源请求；凭据改为插件记录并自动迁移旧值；一键登录仅限本机页面，改用 `Network.getCookies`、清理过期调试端口与浏览器配置，并在手动保存 Cookie 时默认重置登录窗口；增加旧数据标记、Cookie 遮盖/确认、可聚焦胶囊与文档更新。复查加固：`DevToolsActivePort` 路径严格校验、控制台应答 8 MB 上限、请求体超限返回 413、并发手动刷新合并为一次请求；声明 `engines.dsh: ">=0.2.2-rc.5"` 宿主版本门槛。
- **1.2.7**：设置页的「刷新」现在会同时刷新输入框积分胶囊；手动 Cookie 提示改为选择 XHR/Fetch 请求；补充默认模型和本机访问的文档说明。
- **1.2.6**：修复空白会话使用默认 `antdigital` 模型时，输入框积分胶囊不显示的问题；胶囊现在按模型目录解析出的当前模型（含默认模型）判断 provider。
- **1.2.5**：README 增加「邀请有礼」和「我的订阅」两张控制台截图及说明；功能与 1.2.4 相同。
- **1.2.4**：补充新用户注册领取积分和 DSH 的 `antdigital` 模型配置步骤，以及模型 API Key/模型 ID 的排查说明；功能与 1.2.3 相同。
- **1.2.3**：补充详细使用说明（功能、安装、一键登录、手动 Cookie、设置页、输入框胶囊、隐私、排查和限制）；功能与 1.2.2 相同。
- **1.2.2**：添加 MIT 许可证。
- **1.2.1**：输入框胶囊显示最早到期日期，悬停显示更详细的额度信息。
- **1.2.0**：新增一键登录（独立 Edge/Chrome 窗口，自动获取并保存 Cookie）。
- **1.1.0**：支持粘贴整段「复制请求标头」或 cURL 内容，自动提取 Cookie。
- **1.0.0**：初版，支持设置页额度和输入框积分胶囊。

## License

[MIT](https://github.com/LxxfyHcc/dsh-antdigital-credits/blob/main/LICENSE) © 2026 LxxfyHcc

## English

A DeepSeek Harness (DSH) plugin that shows the AntDigital MaaS Token Plan credits, earliest expiry date and pay-as-you-go balance of your console account.

- Repository: <https://github.com/LxxfyHcc/dsh-antdigital-credits>
- Releases: <https://github.com/LxxfyHcc/dsh-antdigital-credits/releases>
- License: MIT
- Current version: 1.4.3

The plugin only reads and displays console data. It does **not** provide model APIs or configure the `antdigital` provider. The composer credit pill appears only when the selected model's provider is `antdigital`.

### Features

- **One-click login**: opens a dedicated Edge/Chrome window at `https://maas.antdigital.com/console`, lets you sign in through the AntDigital SSO page, then captures only the console cookies, verifies the session, stores the Cookie in the local DSH credential record and closes the window. The dedicated browser profile remembers the sign-in for later logins, so a fresh sign-in is usually needed only after the console session expires. A cancel button and a 10-minute timeout are provided; cancelling does not change the saved Cookie. One-click login is available only on the local page running DSH; remote access uses manual Cookie paste.
- **Manual Cookie paste**: accepts a bare Cookie value, a `Cookie: ...` line, a whole "Copy request headers" block, a cURL command, or a PowerShell-style `"cookie" = "..."` snippet. The plugin extracts the Cookie, validates it against the console, then saves it. The input is masked by default with a show/hide toggle; saving can reset the dedicated login window by default.
- **Settings page**: shows remaining/total Credits, used Credits and percentage when available, the earliest expiry, pay-as-you-go balance when available, the active plan and the last update time. A manual Refresh button is provided and the page refreshes automatically every five minutes; the Host coalesces requests within 15 seconds. The page states that the composer pill requires provider `antdigital`, and marks old data when a refresh fails. Clear Cookie requires a second confirmation.
- **Composer pill**: when the selected provider is `antdigital`, a pill next to the model picker shows `Credits <remaining> · expires <YYYY-MM-DD>`. Hovering or focusing it shows remaining/total, used Credits and percentage, the full earliest-expiry time plus relative days, the plan, the balance and the update time. Without a Cookie it shows "Credits not configured"; on an error it shows "Credits unavailable"; if a refresh fails after earlier data, it keeps the values and appends `stale`. It is hidden for other providers.
- **Languages**: Chinese and English.

[![DSH settings page: AntDigital MaaS credit card and one-click login](docs/images/antdigital-login-success1.png)](docs/images/antdigital-login-success1.png)

The settings page credit card (remaining / total, earliest expiry, pay-as-you-go balance, plan) and the one-click login entry.

[![DSH settings page: console Cookie management](docs/images/antdigital-login-success2.png)](docs/images/antdigital-login-success2.png)

Console Cookie management: manual paste, show / hide, save and clear.

### Requirements

- DeepSeek Harness 0.2.2-rc.5 or newer (`package.json` declares `engines.dsh: ">=0.2.2-rc.5 || >=0.3.0-rc.1"`; the routes rely on the `connection.admit` route admission available from that version, and DSH 0.3.0 is supported).
- An AntDigital MaaS console account that can sign in to `maas.antdigital.com`. An API key alone is not enough for this plugin.
- Microsoft Edge or Google Chrome for one-click login; manual Cookie paste works with any browser. One-click login is available only on the local page running DSH.
- Plugin routes use DSH browser/API authentication and allow only the owner; use them from the signed-in DSH page. Do not expose the DSH Web server to untrusted networks.
- For the composer pill, configure a DSH model provider whose provider id is exactly `antdigital` (see "Configure the DSH antdigital provider" below). This plugin does not configure model providers or API keys.
- Both the DSH Host and your browser must be able to reach `maas.antdigital.com`.
- Verified on Windows with DSH Desktop 0.2.2-rc.5 and 0.3.0-rc.4. The macOS/Linux one-click browser path is implemented but not tested; use manual Cookie paste if one-click login fails.

### New user registration and free Credits

Existing AntDigital MaaS users can skip this section.

1. Open <https://maas.antdigital.com/> and sign up or sign in.
2. Follow the page to complete registration and sign in (available methods include account/password, SMS or Alipay QR, as shown on the page).
3. Open the **Plans / Pricing** page (<https://maas.antdigital.com/pricing>) and claim the new-user free plan. The current page shows 1,000 Credits for new customers, once; the amount and rules are subject to the current console page.
4. Create an API Key on the console's **API Key** page, then copy and save it.
   - The API Key is used by DSH to call AntDigital models.
   - The plugin's credit display still needs a console sign-in (one-click login or manual Cookie). The API Key cannot replace the console login Cookie.
5. If the console asks for identity verification, an invitation activity or another step, follow the page.

> The new-user offer is an AntDigital promotion and may change or end. Check the current console page.

### Invite friends and earn Credits

[![AntDigital MaaS "Invite friends" dialog](docs/images/antdigital-invite-reward.png)](docs/images/antdigital-invite-reward.png)

The **Invite** entry at the bottom left of the console opens this dialog. Share the invite link or referral code with friends:

- A new user who registers through the invite link, or enters the referral code within 24 hours of registration and binds the invitation, gives both sides 2,000 Credits. The account in the screenshot has invited 2 users and earned 4,000 Credits.
- The activity is for new users only; the daily limit is 10 invited users.
- Link/code validity, reward timing and other rules are subject to the page and its **Activity rules**; invitation rewards appear as separate plans under **My subscription**.

> The invitation count and rewards in the screenshot are only examples. The activity is provided by AntDigital and may change at any time; this plugin does not take part in its rules and never claims or sends invitations for you.

### Check Credits in the console

[![AntDigital MaaS console "My subscription" page](docs/images/antdigital-console-subscription.png)](docs/images/antdigital-console-subscription.png)

Sign in to the console and open **My subscription** to see:

- The top **Available Credit** total shows remaining / total (5,466.95 / 6,000 in the screenshot), **Credit consumed this month** shows this month's usage (533.05), and the number of active plans (3).
- Each plan card shows used / total, remaining percentage, expiry date and status. In the screenshot the first plan is 500.68 / 2,000 with 74.96% remaining; invitation rewards, trial plans and other plans are listed separately.
- The page notes that plans are consumed first-purchased-first, and unused balance expires automatically.

The plugin aggregates these values into remaining / total, used, earliest expiry and one active plan name (the first active plan returned by the console). It does not list every plan; use **My subscription** in the console for the full breakdown. The numbers in the screenshot are examples and change with usage.

### Install

1. Download the latest `dsh-antdigital-credits-<version>-source.zip` from the Releases page and extract it. The folder contains `package.json` at its root.
2. In DSH, open **Plugins** and choose **Add plugin**.
3. Select the extracted `dsh-antdigital-credits` folder (or paste its absolute path).
4. Confirm the plugin is enabled. Refresh DSH if the settings section does not appear.
5. Open **Settings → AntDigital MaaS**.

### Configure the DSH antdigital provider

This step lets DSH chat with AntDigital models and makes the composer pill appear. The plugin does not change model settings; do this on DSH's own **Settings → Models** page. Skip it if you already have a provider with id `antdigital`.

1. Open **Settings → Models**.
2. Click **Add model provider**.
3. Choose **Custom model API** under **How to add**.
4. Fill in:
   - **Provider ID**: `antdigital` (exactly; the plugin's composer pill only recognizes this provider id).
   - **Display name**: `AntDigital MaaS` or any name.
   - **API protocol**: **OpenAI Chat Completions**.
   - **Base URL**: `https://maas-api.antdigital.com/v1`.
   - **API key**: paste the API Key created in the AntDigital console.
5. In the model catalog, click **Add model** and enter a model ID, such as `deepseek-v4.1-flash-1214`, `glm-5.3-flash`, `minimax-m4` or `glm-5.4`. Use the exact IDs shown in the console's model list.
6. Click **Save**.
7. Return to the conversation and select a model from provider `antdigital`.
8. If the pill does not appear immediately, press Ctrl+R in DSH or switch to another provider and back.

> The API key is for model calls; the plugin's credit display uses the console login Cookie. They are different and both are needed.

### Quick start

Existing AntDigital MaaS users, API Key owners and users with an `antdigital` provider can skip the corresponding steps.

1. New users: register, claim the free Credits and create an API Key (see above).
2. Install and enable the plugin.
3. Configure a DSH provider with id `antdigital` (see above).
4. Open **Settings → AntDigital MaaS**, click **One-click login**, and sign in to the AntDigital console in the browser window that opens.
5. Select a model whose provider is `antdigital`; the credit pill appears next to the model picker.

Alternatively, use manual Cookie paste:

1. Sign in to `https://maas.antdigital.com` in a browser and open the console.
2. Open DevTools → Network, reload the page or trigger a console request, then select an XHR/Fetch request whose host is `maas.antdigital.com`; right-click → Copy → **Copy request headers** (or **Copy as cURL (bash)**).
3. Paste the whole content into **Console Cookie** in the plugin settings and click **Save Cookie**.
4. Do not copy from the Cookie details table, where values may be truncated.

### Data source and privacy

The plugin reads the console web endpoints `/onexapi/common/spi/userInfo`, `/api/v1/tenants/<tenantId>/credit/plan/overview`, `/credit/plan/packages` and `/balance`. These are private console APIs and may change.

The Cookie is stored in the local DSH credential record `dsh-antdigital-credits/console-cookie`, sent only to `maas.antdigital.com`, and is never returned to the DSH browser frontend. The old `ANTDIGITAL_CONSOLE_COOKIE` value stored in the local credential file is migrated automatically; environment variables are no longer used as a Cookie source. Plugin routes declare `auth: 'required'` on DSH 0.3.0+ (WebServer performs the browser/API authentication and the Host/Origin trust fence and passes the admitted Peer) or call `connection.admit` on 0.2.2-rc.5, and allow only the owner principal. During one-click login the plugin reads cookies from the browser-level CDP cookie store (`Storage.getCookies`) over the Chrome DevTools **pipe** (`--remote-debugging-pipe`, browser stdio, no network port), keeping only console-domain cookies; when the pipe is unavailable one-click login fails with guidance to paste the Cookie manually (since 1.4.0 there is no TCP debug-port fallback). Your password is never read or stored, and the login window closes after success, cancellation or timeout. Console responses are capped at 8 MB, request bodies at 128 KB (413 beyond), `/status?fresh=1` is rate-limited to one console fetch per 2 seconds behind a live cache, and concurrent manual refreshes share one console fetch. The dedicated browser profile is kept locally (Windows: `%LOCALAPPDATA%\dsh-antdigital-credits\browser-profile`); its NTFS ACL is tightened at creation (inheritance stripped, only the current user keeps full control), an optional per-page switch clears the whole directory right after each successful one-click sign-in, and **Clear Cookie** also tries to remove it and reports a cleanup failure. The plugin collects no telemetry and does not touch your model API keys. It is not affiliated with AntDigital. Do not expose the DSH Web server to untrusted networks. One-click login opens a browser window on the machine running DSH, so a remote browser cannot see it and remote sessions use manual Cookie paste.

### Troubleshooting

- **No settings section**: enable the plugin, press Ctrl+R in DSH, or restart DSH.
- **One-click login does not open a browser**: make sure Edge or Chrome is installed and no previous login window is still running; otherwise use manual Cookie paste.
- **One-click login never finishes**: confirm you returned to `maas.antdigital.com` after signing in; wait a few seconds; cancel and retry; manual Cookie paste is a fallback.
- **Cookie invalid / session expired**: use one-click login again, or paste a fresh Cookie.
- **No composer pill**: the current model's provider (including the catalog default in a blank session) must be exactly `antdigital`; the plugin must be enabled; a Cookie must be saved; refresh DSH if the UI is stale.
- **Old data**: the pill appends `stale` and the settings page says the last refresh failed; wait for the five-minute refresh or click Refresh.
- **DSH session expired / owner required**: reopen the DSH URL printed at startup or refresh the signed-in DSH page; plugin routes accept only the owner page and refuse cross-origin requests.
- **No one-click login card on a remote session**: expected; use manual Cookie paste.
- **Login window data could not be cleared**: close any leftover plugin Edge/Chrome window and try again; the saved Cookie was already cleared.
- **No `tenantId`**: confirm the account has MaaS/Token Plan access in the console.
- **Chat reports an invalid API key, unknown model or disallowed model**: check that the Provider ID is exactly `antdigital`, the Base URL is `https://maas-api.antdigital.com/v1`, the API Key is the one from the AntDigital console, and the model ID exactly matches the console's model list (model IDs are case-sensitive; do not enter the display name as the model ID). Save and select the model again.
- **Console response format changed**: the private endpoints may have changed; check for a newer plugin release and report the issue.
- **Uninstall**: click Clear Cookie first, then disable/remove the plugin. If you removed the plugin before clearing, the credential record `dsh-antdigital-credits/console-cookie` and `browser-profile` directory may remain locally.

### Limitations

- Not an official AntDigital product; private endpoints may break.
- No usage history, per-key consumption, billing details, notifications or alerts.
- Requires network access from the DSH Host; cannot work offline.
- One console account at a time.
- One-click login requires a local Edge or Chrome (the DevTools pipe; there is no TCP debug-port fallback) and is available only on the local page running DSH; it cannot bypass SSO, SMS or QR verification. Remote sessions use manual Cookie paste.
- The composer pill is shown only for provider `antdigital`.
- Earliest expiry comes from console data and may be absent.
- Verified on Windows only; macOS/Linux one-click login is untested.
- DSH API changes in future versions may require plugin updates.

For more detail, see the Chinese sections above.
