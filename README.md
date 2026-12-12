<div align="center">

# AirDesk

**让吃灰旧平板变身零延迟、高颜值的 Windows 桌面伴侣屏**

流体双语歌词 · 400 粒子随风切歌 · AI 编程助手灵动岛 · 一键切耳机/音箱 · 极致纯 USB 省电

**简体中文** · [English](README_EN.md)

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Host-Windows%2010%20%2F%2011-0078D6?logo=windows&logoColor=white)](#compatibility)
[![Client](https://img.shields.io/badge/Client-Android%208.0%2B%20%7C%20HarmonyOS%20%7C%20iPad-3DDC84?logo=android&logoColor=white)](#compatibility)
[![Latency](https://img.shields.io/badge/USB%20Latency-%3C%202ms-5fd4a1)](#why-airdesk)
[![APK](https://img.shields.io/badge/Native%20Shell-66KB%20APK-orange)](#security)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-%E5%8E%9F%E7%89%88%E5%89%8D%E7%AB%AF%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-8a63f6)](https://1105355879zzy.github.io/AirDesk/)

[效果与动效](#-demo) · [3 分钟快速上手](#-quick-start) · [核心亮点](#-features) · [设备兼容](#compatibility) · [隐私与安全](#security) · [在线交互体验](https://1105355879zzy.github.io/AirDesk/)

<br/>

<img src="docs/screenshots/hero_showcase.png" alt="AirDesk 主视觉：3:2 横屏流体歌词 + 实机原生竖屏" width="96%" />

</div>

## 本 Fork：iPad Safari 兼容改进

本仓库基于 [1105355879zzy/AirDesk](https://github.com/1105355879zzy/AirDesk)，保留原作者署名及 GPL-3.0 协议。本次改动针对部分 iPad 在关闭系统“减弱动态效果”后，音乐页面出现空白或卡死的情况，提供**主动选择的轻量兼容模式**。默认仍使用原版效果，不按设备型号自动降级。

### 使用方式

先运行包含本次修改的前端，再通过 Safari 访问电脑的局域网地址；下面的 `192.168.1.100` 仅为示例，请替换为电脑实际 IP。

| 访问地址 | 显示方式 |
| --- | --- |
| `http://192.168.1.100:18720/` 或 `/?compat=0` | 原版完整效果（默认） |
| `http://192.168.1.100:18720/?compat=1` | 轻量兼容模式，保留粒子切歌、10 秒潮汐光晕和同步歌词动效 |
| `http://192.168.1.100:18720/?compat=safe` | 音乐页恢复入口：轻量背景，关闭封面切歌动画及 CSS 动画、过渡 |

参数只作用于当前网页，不修改 iPad 系统设置，也不改变电脑端的 Android USB 省电设置。可将需要的地址添加到主屏幕。系统“减弱动态效果”仍然优先：开启时不会强制启用粒子切歌或潮汐动画。`compat=safe` 不是所有页面的统一性能开关，例如专注页的 WebGL 场景不在本次改动范围内。

### 改了什么

- 兼容模式用静态渐变替代全屏模糊流动背景，并关闭主要玻璃面板的背景滤镜。
- 封面光晕改用径向渐变保留呼吸效果；新封面使用透明度淡入，避免动态模糊滤镜。
- 粒子仍采用原有 `20 × 20` 网格，兼容模式将画布像素比限制为 1、绘制频率限制为约 30 fps，以降低渲染负担。动画时长会受设备实际帧率影响。
- 粒子初始化或逐帧绘制异常时清理动画状态，初始化失败退回封面淡入，不让粒子异常中断封面更新。
- 新增 `start_airdesk_ipad.bat`：以 `--host 0.0.0.0 --skip-adb --no-eco` 启动局域网服务；支持源码目录，也支持与 `AirDesk.exe` 放在同一目录。若已有实例运行，先从托盘退出，再使用此脚本。

### 从本 Fork 构建

沿用上游 Windows、Python 3.11+、Node.js 20+ 的环境要求：

```powershell
git clone https://github.com/Tien5770/AirDesk.git
cd AirDesk/frontend
pnpm install --frozen-lockfile
pnpm run test:compat
pnpm run build
cd ..
.\start_airdesk_ipad.bat
```

iPad 与电脑接入同一局域网，在 Safari 打开上述地址并输入电脑托盘菜单中的配对码。若 Windows 防火墙询问，请允许可信专用网络访问。

**本 Fork 的 Windows x64 免安装包请查看 [Releases](https://github.com/Tien5770/AirDesk/releases)**，选择文件名以 `win64-standalone.zip` 结尾的附件，完整解压后运行 `start_airdesk_ipad.bat`。包内已包含 Python 运行环境和构建后的兼容前端，无需另装 Python 或 Node.js；同时提供 `SHA256SUMS.txt`。建议退出旧版后解压到新目录，首次运行会重新生成配对码。

下方原版介绍中的上游 Release 和在线演示链接，以及仓库现有 `docs/` 演示包，不包含本次兼容修改。已有 v1.0.0 免安装版的用户也可先备份 `_internal/frontend/dist`，再将本 Fork 构建出的 `frontend/dist` 内容复制到该目录，然后刷新 Safari；音乐采集、配对码和后端无需修改。

发布流程由 `.github/workflows/release-windows.yml` 管理。在 `main` 更新 `release-version.txt`，或手动运行该工作流，会在 Windows runner 上运行后端测试、兼容模式测试和生产构建，再通过 PyInstaller 生成 EXE、验证 HTTP 启动和前端资源、打包并发布。可执行包未进行商业代码签名。版本使用 `-ipad.N` 后缀并标记为预发布，以区分上游正式版及本 Fork 的单设备兼容验证范围。

### 验证范围与限制

在一台 iPad Pro（10.5 英寸）上反馈：系统开启“减弱动态效果”时可用，关闭后白屏或卡死；应用上述轻量渲染组合后恢复可用。用户报告系统版本为 iPadOS 17.7.10，尚未附系统截图。该实测来自本地原型；仓库版将同一组效果改为通过 `?compat=1` 主动启用，并补充参数选择测试。

目前没有 Safari 错误堆栈，也没有逐项隔离出唯一根因，因此这是经过单设备反馈验证的兼容缓解方案，不代表所有 iPad 或所有白屏问题都已解决。可以用 `?compat=0` 对比原版效果；遇到问题时先用 `?compat=safe` 恢复音乐页，再记录机型、系统、触发步骤及错误信息。

---

<a id="why-airdesk"></a>
## 为什么做 AirDesk？

不想让桌角吃灰的旧平板继续接灰，但试了一圈传统的「虚拟副屏推流方案」后发现三个痛点：**持续硬解视频流导致平板发烫掉电、画质压缩不够通透、只给一块空屏还得自己天天拖窗口**。

于是有了 **AirDesk**——不装虚拟显卡驱动、不推视频流，仅靠一根普通 USB 数据线（`adb reverse` 本地回环）每秒同步几 KB 状态数据，全部字体、毛玻璃、流体光晕与粒子动效都在平板端**原生满血分辨率渲染**：

| 对比维度 | 传统投屏 / 虚拟副屏方案 | AirDesk（USB 原生伴侣屏） |
| :--- | :--- | :--- |
| **延迟与清晰度** | 视频流编码传输，偶发掉帧或字体发虚 | **原生像素级清晰度**，`adb reverse` 延迟 `< 2ms` |
| **发热与续航** | 长时间解码视频流，平板温热甚至越充越掉电 | **冰凉省电** + 内置「纯 USB 省电模式」（暂停 Wi-Fi/蓝牙、降 60Hz，退出逐项无损恢复） |
| **桌搭美学** | 干巴巴的空扩展屏，需要自己折腾小组件 | 放歌自动切入 **流体双语歌词**，停播优雅回归 **StandBy 极简大时钟** |
| **AI 编程联动** | 需要反复切窗口盯终端 / IDE 进度 | 顶部 **AI 灵动岛**自动监听进度，**等待确认 / 跑完任务时屏幕边缘呼吸光提醒** |
| **免安装先体验** | 必须先装完驱动和客户端才能看效果 | 提供 **100% 原版成品前端在线体验**（仅 ~500KB，开 GitHub Pages 即点即玩，非简化小样！） |

---

<a id="-demo"></a>
## ✨ 界面与动效演示

### 独立切歌动效特写：400 粒子随风飘散 · 整屏流体换色（双方向无缝循环）

> 30fps 逐帧零丢帧实录（24 位真彩直显，零 GIF 噪点）；如需观看完整 `1860×1224` 超清 MP4（仅 2.47MB），请点击查看 [`docs/screenshots/airdesk_cover_wind.mp4`](docs/screenshots/airdesk_cover_wind.mp4)。  
> 💡 **想亲自点切歌、滑封面体验原版 400 粒子与 AI 灵动岛？** 直接访问在线体验页 `https://1105355879zzy.github.io/AirDesk/`（**100% 真实成品前端直出**，仅约 500 KB，无后端依赖，开启 GitHub Pages 即可用）。

<div align="center">
  <img src="docs/screenshots/airdesk_cover_wind.webp" alt="AirDesk 400 粒子随风飘散切歌与整屏流体换色独立特写" width="88%" />
</div>

<br/>

### 招牌动效定格 · AI 灵动岛三态闭环 · 桌搭效率四件套

<div align="center">
  <img src="docs/screenshots/feature_particle_transition.png" alt="400 粒子随风飘散切歌与封面实时取色流体光" width="96%" />
  <br/><br/>
  <img src="docs/screenshots/feature_ai_island.png" alt="AI 编程助手灵动岛三态闭环：执行中、琥珀光等待确认、翡翠绿完成轻结果卡" width="96%" />
  <br/><br/>
  <img src="docs/screenshots/feature_desk_essentials.png" alt="桌搭效率四件套：一键切耳机音箱、底部快捷胶囊、待机大时钟与 66KB 原生壳" width="96%" />
</div>

---

<a id="-quick-start"></a>
## 🚀 3 分钟快速上手

### 方式 A：小白免环境绿色版（最推荐，不用装 Python 和 Node.js）
1. 前往 **[Releases · v1.0.0](https://github.com/1105355879zzy/AirDesk/releases/tag/v1.0.0)** 下载 **`AirDesk-v1.0.0-win64-standalone.zip`** 并解压；
2. 直接双击 **`AirDesk.exe`**（首次如遇 Windows 未签名蓝框提醒，点「更多信息 → 仍要运行」），程序会静默常驻在右下角系统托盘并自动配置 `adb`；
3. 电脑浏览器打开 `http://127.0.0.1:18720` 可立即预览（平板连线见下方第 2–3 步）。

> 想要超轻量包（仅 ~850KB，需本机有 Python 3.11+、免 Node.js）？也可在同一 Release 页下载 **`AirDesk-v1.0.0-windows.zip`**，解压双击 `start_airdesk.bat`。

### 方式 B：从源码运行（开发者）
- **环境前提**：Windows 10 / 11 · **Python 3.11+**（有 `uv` 自动优先）· **Node.js 20+**（有 `pnpm` 自动优先）

```bash
git clone https://github.com/1105355879zzy/AirDesk.git
cd AirDesk
```
直接双击根目录下的 **`start_airdesk.bat`**，首次会自动创建 `backend\.venv`、安装依赖、构建前端并拉起右下角系统托盘。

### 第 2 步：在平板上开启 USB 调试（仅首次）
1. 打开平板 **设置 → 关于平板**，连续点击版本号 7 次开启「开发者模式」。
2. 进入 **开发人员选项**，打开 **USB 调试**（部分机型建议顺手打开「仅充电模式下允许 ADB 调试」）。
3. 用**支持数据传输的 USB 线**连接电脑，弹窗时勾选 **「始终允许」** 并确定。

### 第 3 步：一键安装 66KB 平板全屏外壳（或直接用浏览器）
- 右键 Windows 托盘 **AirDesk 图标** → 点击 **「在平板打开 AirDesk App」**，首次会自动通过 USB 安装 66KB 原生沉浸全屏壳并拉起；
- 如不想安装任何 APK，也可在托盘点 **「在平板浏览器打开」**，再通过浏览器菜单「添加到桌面」全屏使用。

---

<a id="-features"></a>
## 🎯 核心亮点一览

- **「轻」美学流体歌词 & 封面手势**：直读 Windows 全局 SMTC（网易云、QQ 音乐、Spotify、Apple Music、浏览器通吃）；`30px` 无框封面 + 10 秒潮汐光晕 + **1.4 秒 400 粒子随风飘散切歌** + L1 光影微放大双语歌词；封面区支持**左右滑切歌、双击红心、单击暂停/播放**与纯净专注模式。
- **AI 编程助手灵动岛**：零侵入纯本地只读监听 **Antigravity**、**Codex**、**Claude Code**（多助手叠层轮播）；展开看 4 站阶段轨道与最近足迹；**等待确认（琥珀光）**或**任务完成（翡翠绿轻结果卡 + 改动文件清单 + 一键归档）**时边缘呼吸光提醒。
- **桌搭高频细节**：悬浮音量胶囊内藏 **Windows 原生 COM 一键切耳机 ⇄ 音箱**；硬件监测支持「常驻 / 高负载自动浮现 / 隐藏」三态；待机大时钟带电脑端缓存天气（平板零流量）、**昼夜微光自适应**、夜间护眼与 **纯本地「今日足迹」极简夜卡**（统计听歌数/时长、单曲循环之最、AI 完工数与专注时长，支持一键保存 `1080×1350` 高清分享图）；断线 5 秒优雅滑回本地时钟。
- **66KB 原生壳 & 可选纯 USB 省电**：零依赖纯原生 WebView 壳（防息屏、无地址栏、四向重力感应）；USB 绑定专属副屏序列号防误伤主力手机，支持 **5 项独立省电开关**（Wi-Fi / 蓝牙 / 60Hz / 勿扰 / 后台同步）随时单项热恢复，并内置休眠唤醒无感自愈。

---

<a id="compatibility"></a>
## 📱 设备兼容性

| 设备类型 | 连接方式 | 兼容状态 | 说明 |
| :--- | :--- | :---: | :--- |
| **3:2 / 16:10 Android & HarmonyOS 平板**（Android 8.0+） | USB 有线 + 66KB 原生 App | **完整支持** | 主力实机调校于华为 MatePad Air 11.5"（3:2），跨品牌通用；个别 ROM 锁 60Hz 键值不同会自动安全跳过 |
| **Android 手机**（Android 8.0+） | USB 有线 / 局域网 | **自适应可用** | 独立隔离 `<540px` 窄竖屏单列与 `<430px` 矮横屏模式，避让边缘返回手势 |
| **iPad / iPhone** | 局域网 Wi-Fi + 4 位配对码 | **网页 PWA 可用** | 启动服务端绑定局域网地址后，Safari 打开输入 4 位配对码并「添加到主屏幕」（需系统关闭自动锁屏） |

> 欢迎在 [Issues · 设备兼容反馈](.github/ISSUE_TEMPLATE/device_compatibility.md) 提交你的实测机型！

---

<a id="security"></a>
## 🔒 隐私、安全与透明说明

1. **纯本地架构，零遥测上传**：所有媒体状态、AI 会话摘要与硬件数据均仅在你的本机回环（`127.0.0.1`）或受配对码保护的局域网内传输，不向任何第三方服务器上传隐私数据（仅按需从公开接口拉取歌词、封面与本机天气）。
2. **关于 66KB `AirDesk.apk` 的校验与权限**：
   - **文件大小**：`66,343 bytes`（v1.1.0）
   - **SHA256**：`EB5E86184C672EDC89BF08C405CB7CC4F1C52CC4545CA764C42B39AEAE354EBE`
   - **声明权限**：仅 `android.permission.INTERNET` **1 项权限**（`allowBackup="false"`，无存储/定位/通讯录/后台常驻权限）
   - 全部 Java 源码与无 Gradle 构建脚本均在 [`android-shell/`](android-shell/) 目录完全透明，可随时自行签名重建。
3. **关于网易云音乐高清封面/红心增强探针（`netease_probe.py`）**：
   - 为弥补 Windows SMTC 不提供网易云歌曲 ID 与红心状态的局限，`netease_probe.py` 仅对本机网易云进程执行**只读读取**（仅提取当前歌曲 ID 与播放进度用于获取 800×800 高清封面与精准双语歌词），**零内存写入、零账号读取、零数据外发**；如个别安全软件提示只读进程访问，属于正常启发式提醒，亦可随时切回任意其他播放器仅走 Windows 原生 SMTC。
4. **局域网 4 位配对码防爆破护栏**：
   - 本机浏览器与 USB `adb reverse`（loopback）永远免密零感知；
   - 非回环局域网客户端必须提供 4 位配对码（默认持久化保存于 `backend/.cache/lan_pin.txt`，可在托盘查看或通过 `AIRDESK_LAN_PIN` 自定义），**连续输错 5 次自动触发 60 秒冷却锁定（HTTP 429 / WS 4429）**，同时强制校验 WebSocket `Origin`。

---

## ⚙️ 进阶配置与常见问题

<details>
<summary><b>🤖 AI 编程助手接入（含可选 Claude Code 毫秒级 Hook 与自定义 API）</b></summary>

AirDesk 默认**零配置自动只读监听**以下本地目录：
- **Antigravity**：`~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`
- **Codex**：`~/.codex/sessions/**/rollout-*.jsonl`（支持 `exec_command` / `shell_command` / `update_plan` / `apply_patch`）
- **Claude Code**：`~/.claude/projects/**/*.jsonl`（支持 `TodoWrite` / `Read` / `Edit` / `Bash` / `AskUserQuestion`）

**可选：为 Claude Code 开启毫秒级精确通知（Hook）**  
在 `~/.claude/settings.json` 中加入（将 `<AirDesk目录>` 替换为本机实际路径）：
```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "python <AirDesk目录>/scripts/claude_hook.py UserPromptSubmit" }] }],
    "PreToolUse": [{ "hooks": [{ "type": "command", "command": "python <AirDesk目录>/scripts/claude_hook.py PreToolUse" }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "python <AirDesk目录>/scripts/claude_hook.py Notification" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "python <AirDesk目录>/scripts/claude_hook.py Stop" }] }]
  }
}
```

**自定义脚本推送接口**（`POST http://127.0.0.1:18720/api/ai-event`）：
```json
{
  "id": "my-script:01",
  "provider": "custom",
  "label": "本地训练",
  "status": "completed",
  "summary": "模型微调完成 (loss 0.142)",
  "needsAttention": true
}
```
</details>

<details>
<summary><b>🔧 可选环境变量一览</b></summary>

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `AIRDESK_PORT` | `18720` | 服务监听端口 |
| `AIRDESK_HOST` | `127.0.0.1` | 监听地址（给 iPad 局域网使用时可设为 `0.0.0.0`） |
| `AIRDESK_LAN_PIN` | 自动生成 4 位码 | 自定义局域网配对码（4–16 位） |
| `AIRDESK_TABLET_ECO` | `1` | 设为 `0` 启动时默认关闭纯 USB 省电模式 |
| `AIRDESK_WEATHER_CITY` | 自动定位 | 手动指定天气城市（如 `Shanghai`） |
| `AIRDESK_WEATHER_COORDS` | 自动定位 | 手动指定经纬度（如 `31.23,121.47`） |
| `AIRDESK_DEVICE_SERIAL` | 自动绑定 | 手动指定绑定的 USB 设备序列号 |
</details>

<details>
<summary><b>❓ 常见问题（连不上 / 断电恢复 / 自行重编 APK）</b></summary>

- **平板插上线没反应？** 确认使用支持数据传输的 USB 线（非纯充电线），开启 USB 调试并允许 RSA 授权；右键托盘 → **查看日志**可查详情。
- **突然拔线或电脑断电，平板 Wi-Fi/蓝牙怎么恢复？** 省电前会自动持久化原设置；重新插上数据线并双击 **`restore_tablet.bat`**（或在托盘点「立即恢复平板设置」）即可逐项无损还原。
- **如何自己重新编译 `AirDesk.apk`？** 配置好 JDK、Pillow 与 `ANDROID_HOME`（Android SDK 34），设置 `AIRDESK_KEYSTORE_PASS` 后运行 `python android-shell/build_apk.py` 即可生成并校验签名。
</details>

---

## 🧭 设计边界（不做清单 / Non-Goals）与已验证机型

为了守住 AirDesk 的「轻」与安静桌面器物感，以下方向**明确不做**：
- **不做聊天 / 邮件 / 系统全量通知转发**：避免把安静的伴侣屏变成制造焦虑的弹窗屏。
- **不做通用小组件商店 / 自由拖拽看板**：宁可把一套布局雕琢到像素级耐看，也不做成臃肿杂货铺。
- **不做视频流投屏 / 虚拟显卡扩展屏**：已有成熟串流工具负责该场景，AirDesk 专注零解码发烫的原生渲染伴侣屏。

> **已验证机型**：目前主力实机验证于 **华为 MatePad Air 11.5" (2023 / HarmonyOS 4.2)**；欢迎实测其他机型后通过 [设备兼容反馈模板](.github/ISSUE_TEMPLATE/device_compatibility.md) 提交报告。

---

## 🏗️ 项目结构与开发命令

```text
airdesk/
├── backend/                # FastAPI + WebSocket 服务端（独立 SMTC / COM 音频线程）
│   ├── collectors/         # 媒体 SMTC、网易云只读探针、双语歌词、AI 监听、今日足迹、硬件与天气
│   ├── tests/              # 103 项后端自动化回归测试
│   └── requirements.txt    # 运行依赖（开发测试见 requirements-dev.txt）
├── frontend/               # React 19 + TypeScript + Vite + Tailwind CSS v4 流体界面
├── android-shell/          # 零依赖 66KB 原生 Android WebView 沉浸全屏外壳与构建脚本
├── scripts/                # Windows 系统托盘常驻、启动器与 Claude Code Hook
├── docs/                   # 100% 原版前端 GitHub Pages 在线演示包 (~502KB) 与高清宣传素材 (screenshots/)
├── start_airdesk.bat       # Windows 一键初始化与无黑框托盘启动器
└── restore_tablet.bat      # 一键恢复平板省电设置工具
```

```powershell
# 安装测试依赖并运行全量后端单测（103 项）
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.\backend\.venv\Scripts\python.exe -m pytest backend/tests -v

# 前端类型检查与生产构建
cd frontend && pnpm typecheck && pnpm build
```

---

## 📄 开源协议与社区

本项目基于 **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** 协议开源。  
你可以自由免费使用、学习与修改；如果你修改并二次分发本项目或其衍生版本，请遵循 GPL-3.0 协议同样保持开源并保留原作者署名。

感谢 **[LINUX DO](https://linux.do)** 社区的开源氛围与交流分享，欢迎各位佬友试用、提 Issue 或 PR！

---

<div align="center">
  如果 <b>AirDesk</b> 让你的吃灰旧平板重新亮了起来，欢迎点一颗右上角的 ⭐ <b>Star</b> 支持一下！
</div>
