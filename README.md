# 词境 · IELTS 8+

> 把雅思词汇，放进一幅画里。

![词境封面](docs/social-cover.png)

一个**完全离线**的雅思词汇记忆网页：136 张杂志风例图、516 个高分表达、BAND 8 例句、同义替换、英/美音朗读和三种复习模式。同一份代码既可以部署到 GitHub Pages，也可以打包成小红书小工具 zip。

![词境首页](docs/preview-home.png)

## 功能

- **516 个表达，按 9 个场景归类**：人物与性格、情绪与心态、城市与空间、自然与生命、物件与审美、学习与工作、社会与观点、动作与变化、习语与地道表达。
- **136 张例图**：来自《Reading Club Vocabulary Vol.01》杂志版词条，每张图对应一个核心词，先看图猜词，再翻面确认。
- **BAND 8 例句**：每个表达至少 1 句可直接用于雅思口语的例句；136 个核心词与 20 个习语新增 20–45 词的 Band 8 模板句，同时保留原短句作为补充；360 个口语语块与习语各配 2 句，目标词自动高亮。
- **同义替换**：136 个核心词与 20 个习语配有近义表达与辨析提示，写作/口语换词时可直接取用。
- **发音**：设备内置语音合成，支持英音/美音切换；不依赖网络音频。大部分核心词另附 IPA。
- **学习闭环**：自由背诵不设每日上限、按板块成组、左右滑动切换词卡、认识/模糊/不认识三档标记、连续打卡、掌握进度、收藏、10 题混合测验与错题复习。
- **跨设备同步**：支持小红书云存储自动合并进度；不支持云端的设备可用「导出/导入同步码」迁移学习记录。
- **移动优先**：底部四栏导航、安全区适配、大按钮、无外部字体与 CDN，弱网/离线可用。

## 预览

| 词库 | 学习卡 | 测验 |
| --- | --- | --- |
| ![词库](docs/preview-library.png) | ![学习卡](docs/preview-study.png) | ![测验](docs/preview-quiz.png) |

| 词卡详情 | 我的 |
| --- | --- |
| ![词卡详情](docs/preview-detail.png) | ![我的](docs/preview-profile.png) |

## 两个产物，别混用

| 用途 | 应该上传什么 | 说明 |
| --- | --- | --- |
| GitHub / GitHub Pages | **本仓库目录**（包含 `index.html`、`assets/`、`README.md`、`.github/`） | 推送到 GitHub 仓库，开启 Pages |
| 小红书小工具 | `cijing-ielts-minitool.zip` | 只有 `index.html` + `assets/`，上传到创服平台 |

如果你拿到的是 `.zip` 且里面有 `index.html` 和 `assets/`，那是**小红书小工具包**，不能直接当作 GitHub 仓库上传；GitHub 要上传本目录的**内容**。

本目录已经初始化为 `main` 分支的 Git 仓库（含完整提交历史）。在 GitHub 新建空仓库后，直接执行：

```bash
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

也可以把本目录内容直接拖到 GitHub 网页上传（不要上传 `cijing-ielts-minitool.zip`）。

## 本地运行

这是一个纯静态项目，不需要构建步骤。

```bash
cd ielts-word-studio
python -m http.server 8765
# 打开 http://127.0.0.1:8765
```

也可以直接双击 `index.html`，但部分浏览器对 `file://` 下的脚本/语音限制不同，建议用本地 HTTP 服务。

## 部署到 GitHub Pages

### 方式 A：GitHub Actions（推荐，已内置工作流）

1. 新建一个 GitHub 仓库，把本目录的内容推送到 `main`。
2. 打开仓库 **Settings → Pages**。
3. **Build and deployment → Source** 选择 **GitHub Actions**。
4. 推送后 `.github/workflows/pages.yml` 会自动构建并发布。
5. 在 **Actions** 里查看进度，成功后访问 `https://<用户名>.github.io/<仓库名>/`。

### 方式 B：直接从分支发布

1. 新建一个 GitHub 仓库，将本目录内容推送到 `main`。
2. 打开仓库 **Settings → Pages**。
3. **Build and deployment → Source** 选择 **Deploy from a branch**。
4. 分支选择 `main`，目录选择 `/ (root)`，保存。
5. 等待一两分钟，访问 `https://<用户名>.github.io/<仓库名>/`。

项目已包含 `.nojekyll`，避免 GitHub Pages 的 Jekyll 处理干扰静态资源。

如果希望把工具脚本也保留在仓库里，直接提交即可；如果只想要站点，可以只提交：

```text
index.html
assets/
docs/
.nojekyll
```

## 小红书小工具

运行打包脚本会在项目**上一级目录**生成可直接上传的离线包：

```bash
python tools/build_zip.py
```

结构如下：

```text
cijing-ielts-minitool.zip
├── index.html
└── assets/
    ├── style.css
    ├── app.js
    ├── data.js
    └── img/...
```

说明：

- `index.html` 位于 zip 根目录，符合小工具入口规范。
- 无外部 CDN、无外部字体、无网络请求、无内联 `<script>`、无 `eval` / `new Function`。
- 优先使用容器 `window.xhs.miniTool` 的 `Storage` 接口保存进度；仅在没有小工具容器时（GitHub Pages）回退到 `localStorage`。
- 朗读使用设备 `speechSynthesis`；不支持语音的机型会提示并可继续用 IPA/例句学习。
- 核心学习功能完全离线；云同步是可选平台能力，不使用外部服务器；不支持云端时可用同步码。

### 跨设备同步

- **小红书云存储**：当客户端提供 `addCloudStorage` / `updateCloudStorage` / `queryCloudStorage` 时，应用会在启动和进度变化后自动合并云端记录。该能力属于平台内测能力，未授权或版本不支持时会自动隐藏「立即云同步」。
- **同步码**：在所有环境（包括 GitHub Pages）可用。我的 → 跨设备同步 → 导出同步码，在另一台设备导入即可合并已掌握、收藏、复习次数、连续天数和测验成绩。
- 同步码不包含账号信息；云端记录按小红书账号隔离。

### 上传后请务必完成三项验证

小工具在普通浏览器里“看起来能跑”不等于容器内合格，请按平台要求完成：

1. 上传 zip 到**小红书创服平台**，先在平台模拟器完整走一遍：首页 → 自由背诵 → 左右滑动 → 翻面 → 标记 → 分板块背诵 → 词库搜索 → 详情 → 测验 → 我的。
2. 用 **Android 真机扫码**验证：字体、图片裁切、语音、左右滑动、返回/关闭、底部安全区。
3. 用 **iOS 真机扫码**验证同样流程，重点检查语音合成与安全区。
4. 额外验证同步：导出同步码 → 清空记录/换设备 → 导入同步码，确认记录合并；如客户端支持云存储，再验证「立即云同步」。

平台客户端版本低于 9.46 时，Storage 接口可能不可用；此时学习进度只在本次打开期间保留，核心学习功能不受影响。

### 重新打包

```bash
cd ielts-word-studio
python tools/build_zip.py
```

脚本只收集 `index.html` 和 `assets/` 中允许的静态文件，并检查是否多套了一层目录。

如果要生成 GitHub 源码归档（包含 `.git`，解压后可直接在 GitHub Desktop 里“Add local repository”；自动排除 `tools/build`、缓存）：

```bash
python tools/build_github_zip.py
# 输出：../cijing-ielts-github.zip
```

## 图标

应用图标已经生成多尺寸，放在 `assets/img/`：

| 文件 | 用途 |
| --- | --- |
| `icon.svg` | 矢量源文件 |
| `icon-1024.png` | 1024×1024 透明圆角，适合应用图标 |
| `icon-square-1024.png` | 1024×1024 米色底方形，适合头像/平台图标 |
| `icon-512.png` / `icon-192.png` / `icon-180.png` | 常用应用与 Apple Touch 尺寸 |
| `icon-32.png` / `favicon.ico` | 浏览器 favicon |

重新生成：

```bash
python tools/make_icons.py
```

## 目录

```text
ielts-word-studio/
├── index.html                 # 唯一入口
├── assets/
│   ├── style.css              # 全部样式
│   ├── app.js                 # 交互逻辑（经典脚本，无模块）
│   ├── data.js                # 516 条词卡数据（window.WORD_DATA）
│   └── img/
│       ├── words/             # 136 张核心词例图（WebP）
│       ├── idioms-cover.svg   # 习语分类封面
│       └── icon.svg           # favicon
├── docs/                      # README 预览图
├── tools/                     # 数据提取/构建/测试脚本（不进入小工具 zip）
├── .nojekyll
├── README.md
├── NOTICE.md
└── LICENSE
```

## 数据来源

- **核心词与例图**：James《Reading Club Vocabulary Vol.01 · One Word Per Page》，136 个词条，包含释义、词根记忆、雅思例句与同义辨析。
- **口语语块**：James《SPEAK 30 天雅思口语高级词汇》，360 个表达，按 24 个 DAY / 6 个主题整理。
- **习语**：James《IELTS 10 Idioms Issue 01 / 02》，20 个习语，每个配 2 条例句、中文释义、近义表达与使用提示。

更完整的版权说明见 [NOTICE.md](NOTICE.md)。**插画版权归原作者所有**；如果公开仓库或商用，请先确认授权，或替换为你拥有权利的图片。

## 重新生成数据

需要 Python 3，以及 `pymupdf`、`Pillow`：

```bash
python tools/extract_reading.py     # 从 PDF 提取 136 条词卡 + 例图
python tools/fetch_phonetics.py     # 可选：从 dictionaryapi.dev 取 IPA
python tools/build_data.py          # 合并 SPEAK / 习语 / 核心词，生成 assets/data.js
```

PDF 路径写在 `tools/extract_reading.py` 顶部，按自己的目录修改。

## 设计说明

- 视觉沿用原杂志版的暖纸色、赤陶橙、海军蓝与衬线英文字，让“背单词”更像翻一本小杂志。
- 例图是记忆的锚点：先出现图 + 单词，翻面才出现释义、例句与同义替换，避免一上来就被中文答案“替你想”。
- 所有数据都打包在本地；没有账号、没有埋点、没有网络请求。学习记录只保存在设备上。

## License

代码采用 MIT License。词条文本、例句、插画等内容的权利归原资料作者所有，不在 MIT 授权范围内。
