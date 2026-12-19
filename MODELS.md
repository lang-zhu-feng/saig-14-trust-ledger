# 模型、运行环境与许可

豚豚互助使用本地确定性规则计算信用和识别异常。项目没有本地或在线推理模型，不调用 DeepSeek 或其他远程模型。无模型提供方、模型版本、权重仓库、下载链接、许可、安装路径、API 密钥或模型降级配置。离线可使用全部业务功能。Codex 辅助开发与测试，应用运行不调用该工具。

| 组件 | 已核对版本与用途 | 获取及许可 |
| --- | --- | --- |
| Node.js | 24.22.3，运行服务、密码派生及自动化脚本，安装后加入 PATH | [Node.js 下载](https://nodejs.org/en/download) · [Node.js 许可文件](https://github.com/nodejs/node/blob/v24.x/LICENSE)，核心 MIT，附带组件各自许可见原文件 |
| SQLite | 3.54.1，由上述 Node 的 node:sqlite 提供，无需另装 | [Node SQLite 文档](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) · [SQLite 公有领域声明](https://www.sqlite.org/copyright.html) |
| Microsoft Edge | 159.0.4402.55，本机浏览及自动化验证 | [微软下载及许可条款](https://www.microsoft.com/edge/download)，按 Microsoft 软件许可使用 |
| Playwright | 1.62.1，仅复验与录制使用，安装至本地 node_modules 或由环境提供 | [官方项目](https://github.com/microsoft/playwright) · [Apache-2.0](https://github.com/microsoft/playwright/blob/main/LICENSE) |
| FFmpeg | 9.0.2 essentials，Gyan 构建，仅维护者录制、编码与核验视频使用，不分发可执行文件 | [官方获取](https://ffmpeg.org/download.html) · [许可说明](https://ffmpeg.org/legal.html)，具体构建受编译选项影响，使用 libx264 的构建需遵循相应 GPL 条款 |

正式服务只加载本题的静态文件和 Node 内置模块。脚本不上传账号、订单、信用分或位置。交接地点为双方填写的公共地点文字，不提供导航，无地图或地理服务依赖。安装第三方软件需要自行准备安装介质，业务运行和离线复验不需要远程服务。
