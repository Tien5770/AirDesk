本 Fork 的首个 iPad 兼容版 Windows x64 免安装包，基于 AirDesk 上游项目。

下载 `AirDesk-v1.0.1-ipad.1-win64-standalone.zip` 并完整解压，无需安装 Python 或 Node.js。iPad 用户先退出旧版 AirDesk，再运行 `start_airdesk_ipad.bat`；用 Safari 访问 `http://电脑实际IP:18720/?compat=1`，输入电脑托盘显示的配对码。

- `?compat=1`：轻量背景、约 30 fps 粒子绘制，保留潮汐光晕和歌词动效。
- `?compat=0` 或无参数：原版效果。
- `?compat=safe`：音乐页无动画恢复入口。
- 粒子初始化或绘制异常会回退，不阻断封面更新。

本包在 GitHub Windows runner 从源码构建，发布前运行后端测试、6 项兼容模式测试、生产构建和打包 EXE 的本机 HTTP 启动检查。运行检查不等同于完整音乐软件或 iPad 实机测试：轻量效果组合此前收到单台 iPad Pro 10.5 英寸的可用反馈，白屏的唯一根因尚未定位。

下载后可用 PowerShell `Get-FileHash .\AirDesk-v1.0.1-ipad.1-win64-standalone.zip -Algorithm SHA256` 与 `SHA256SUMS.txt` 核对。EXE 未进行商业代码签名。

建议解压到新目录，避免覆盖正在运行的旧版本。配对码和缓存会在新目录首次启动时生成。ZIP 内包含使用说明、构建提交号和 Python 依赖版本；对应标签的 Source code 提供完整源码。原作者署名和 GPL-3.0 协议保留。
