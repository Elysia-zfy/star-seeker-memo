# 寻星笺 · Xunxingjian

> 拾笔留星 · 落墨成笺
>
> 于浩浩星河中，为每一缕思绪寻一处归宿。

一款深空星夜风格的 Windows 桌面便笺应用 —— Tauri 2 + Vue 3 + TypeScript。
每条笺以独立的 Markdown 文件落于本地，归藏之地由你择。

![version](https://img.shields.io/badge/version-0.1.0-amber)
![license](https://img.shields.io/badge/license-MIT-blue)
![tauri](https://img.shields.io/badge/tauri-2-orange)
![vue](https://img.shields.io/badge/vue-3-green)

---

## 寻星之诀（功能）

### 落笺
- **三态笔尖** —— 编 / 阅 / 编 ∥ 阅，一键切换；分屏模式即写即看
- **Markdown 原生** —— 标准 markdown-it 渲染，含任务列表、代码块、引言
- **图片入笺** —— 直接粘贴或拖入；自动落于 `assets/`，以相对路径引用（10 MB 上限）
- **印记** —— 多标签 + 可自定义颜色；批量管理可于枢机阁内整理
- **心境** —— 6 种心境符号（星 / 月 / 火 / 雾 / 山 / 海）标注此刻笔意

### 召唤诀
- **全局热键** —— `Ctrl+Alt+N` 任处召唤，500×380 透明小窗悬于桌面
- **多召唤态共存** —— 连按可串联多个 popup，串联式偏位避免堆叠遮挡
- **常驻顶层（可选）** —— 默认置顶，便于边读边记
- **退即归藏** —— Esc 关闭前自动落盘

### 归藏
- **每笺一文件** —— `.md` + YAML frontmatter，可被任意编辑器打开
- **归藏之处可择** —— 默认 `<APPCONFIG>/笺集/`，可改至桌面、文档或任何位置
- **便携配置** —— `xx-settings.json` 与可执行文件同处，整目录拷走即可迁移
- **冲突防护** —— 多窗口并发编辑时检测磁盘版本，避免静默覆盖
- **5 秒缓焚** —— 删除有撤销窗口期；过后真正落墨成空

### 枢机阁
- **快捷键自定** —— 召唤诀与切阅 / 编 均可重绑（实时生效）
- **自动归藏开关** —— 关闭后须 `Ctrl+S` 手动落盘
- **重看引导** —— 随时回到「踏入星海」那一刻

---

## 下载与启动

### 安装包
前往 [Releases](https://github.com/Elysia-zfy/star-seeker-memo/releases) 下载最新 `.exe` 安装。

### 源码运行
需 [Rust](https://rustup.rs/)（≥ 1.77）、[Node](https://nodejs.org/) 20、[pnpm](https://pnpm.io/) 10。

```bash
git clone https://github.com/Elysia-zfy/star-seeker-memo.git
cd star-seeker-memo
pnpm install
pnpm tauri dev          # 开发模式
pnpm tauri build        # 打包
```

打包产物在 `src-tauri/target/release/bundle/`。

---

## 键诀（快捷键）

| 键诀 | 此处 | 功效 |
|---|---|---|
| `Ctrl+Alt+N` | 全局 | 召唤一笺浮空小窗 |
| `Ctrl+E` | 编辑器内 | 循环 编 → 阅 → 编 ∥ 阅 |
| `Ctrl+S` | 编辑器 / 召唤 | 立即归藏 |
| `Esc` | 召唤窗 | 关窗（先归藏） |
| `/` | 星笺集 | 聚焦觅笺栏 |
| `← ↑ → ↓` | 星笺集 | 卡片间移焦 |
| `Enter` | 星笺集 | 开启聚焦中的笺 |

> 召唤诀 / 切阅 编 均可于 **枢机阁 → 召唤诀** 重绑。

---

## 归藏之地（文件结构）

```
<归藏之处>/                        ← 默认 ~/AppData/Roaming/<app>/笺集/ (Win)
├── 仲夏夜的星图.md                ← 每笺一文件，文件名 = 标题
├── 给远方友人的信.md
└── assets/                       ← 粘贴 / 拖入的图片
    ├── img-1735000000000-abc.png
    └── img-1735000001234-def.jpg
```

每个 `.md` 顶部带 YAML frontmatter 保存元数据：

```yaml
---
id: n_abc123def
title: 仲夏夜的星图
tags: 灵感, 写作
mood: star
pinned: false
archived: false
createdAt: 1735000000000
updatedAt: 1735000001234
---

# 仲夏夜的星图

正文…
```

应用配置（含快捷键、当前归藏路径、印记登记表）保存在 **可执行文件同级目录** 的
`xx-settings.json`，便于整目录拷贝迁移。

---

### 关键模块
- **`src/stores/notes.ts`** —— Pinia 笔记 store，含 dirty 追踪、软删除、印记登记
- **`src/lib/storage.ts`** —— `LocalStorageBackend` / `TauriFsBackend` 双后端
- **`src/lib/frontmatter.ts`** —— YAML 序列化 / 反序列化（JSON.stringify 兜底）
- **`src/lib/portableStorage.ts`** —— `xx:*` localStorage 镜像到 `xx-settings.json`
- **`src/lib/migrations.ts`** —— localStorage schema 升级框架
- **`src/composables/useMarkdown.ts`** —— markdown-it 渲染 + `asset://` 图片重写
- **`src/composables/useTrayBridge.ts`** —— 托盘菜单 / 全局热键 → 路由 / 召唤
- **`src/composables/useTauriFocusSync.ts`** —— 跨窗口磁盘变更同步

---

## 测试

```bash
pnpm test           # watch 模式
pnpm test:run       # 一次性跑完，CI 用
```

当前覆盖 `lib/frontmatter` / `lib/accel` / `lib/migrations` 三个纯逻辑模块，
共 41 个测试。

---

## 技术栈

| 层 | 选用 |
|---|---|
| 桌面壳 | [Tauri 2](https://tauri.app/) (Rust) |
| 视图 | [Vue 3](https://vuejs.org/) Composition API + `<script setup>` |
| 类型 | TypeScript（严格模式 + `noUnusedLocals/Parameters`） |
| 状态 | [Pinia](https://pinia.vuejs.org/) |
| 路由 | [Vue Router](https://router.vuejs.org/) |
| Markdown | [markdown-it](https://github.com/markdown-it/markdown-it)（任务列表 / 图片重写自定义规则） |
| 构建 | [Vite 5](https://vitejs.dev/) + [vue-tsc](https://github.com/vuejs/language-tools) |
| 测试 | [Vitest 3](https://vitest.dev/) + [@vue/test-utils](https://test-utils.vuejs.org/) + jsdom |
| 样式 | SCSS + OKLCH 调色板 |

---

## 安全模型

- **CSP**：禁用 inline scripts；仅允许 `'self'` + Tauri 自身的 `ipc:` / `asset:` 协议
- **文件系统范围**：限制于 `$APPDATA`、`$APPCONFIG`、`$APPLOCALDATA`、`$DOCUMENT`、`$DESKTOP`、`$HOME/笺集`
- **拒绝清单**：明确禁止访问 `~/.ssh`、`~/.aws`、`~/.gnupg`、`~/.config`
- **图片限制**：仅接受白名单 MIME（PNG/JPG/GIF/WebP/BMP/SVG/HEIC/HEIF/AVIF），10 MB 上限
- **markdown-it**：`html: false`，原始 HTML 被转义，无 XSS 入口

---

## 协议

[MIT](./LICENSE) © 2026 Elysia-zfy
