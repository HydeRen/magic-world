# AGENTS.md — 魔术世界（OpenCode 入口）

> 本文件供 OpenCode 在项目根目录直接读取。新会话先读本文件，再按顺序读：
> `knowledge/00_知识索引.md` → `knowledge/10_CURRENT.md` → `knowledge/memory/MEMORY.md`。
> 日常过程记录写入 `knowledge/memory/YYYY-MM-DD.md`（只追加，不覆盖）。

## 0. 这个项目是什么

- 手机优先、单一公共世界的浏览器 3D 多人游戏《魔术世界》，当前主打 **2026-12-18 胖虎在线生日庆典**（19:00 签到、20:00 合演、20:08 补入）。
- 打开即进入同一世界，无房间码；游客即玩，可绑定账号 / 恢复码跨设备找回。
- 任务结束前先看 `knowledge/10_CURRENT.md`，把进度和下一步写回那里；过程追加到当天日志。

## 1. 项目事实

| 项 | 值 |
|---|---|
| 项目根 | `/home/aiwork/magic-world` |
| 线上入口（唯一分发） | `http://107.174.42.43:8000/`（二维码 `game-qr.png`） |
| 域名入口 | `https://40dashou.baconmagic.cn/`，打开后自动跳转 IP 入口并携带本机游客凭证 |
| 生产服务器 | Bacon-2（107.174.42.43，RackNerd KVM，Ubuntu 26.04，3 核 / 3.8GB / 57GB） |
| 生产目录 / 服务 | `/opt/magic-world`，systemd 单元 `magic-world`（用户 `magic`，自启+异常重启） |
| 反代 / HTTPS | Caddy（`/etc/caddy/Caddyfile` 反代 `127.0.0.1:8000`，Let's Encrypt 自动证书） |
| 正式存档 | `/opt/magic-world/data/magic-world.sqlite`（正式数据，不用于专项测试） |
| 安卓分发 | `http://107.174.42.43:8000/app.apk`（WebView 壳，GitHub Actions `Build BPCC APK` 构建、Secrets 签名） |
| 技术栈 | 前端 `index.html`（Three.js 0.160）+ `art.js`/`wardrobe.js`/`flying-card.js`/`club.js`；后端 `server/server.js` + `server/birthday.js`/`battle.js`/`companions.js`（Node 20 + ws + better-sqlite3）；安卓壳 `android-app/`（Java WebView） |
| 本地 Node | `/home/aiwork/.local/node/bin/node`（不在 PATH，需写全路径） |
| GitHub 公开仓库 | `https://github.com/wangjibaconmagic-sys/magic-world`（`main` 为基线；协作走分支/素材包，合并后由维护者统一部署） |
| 生产 SSH | `ssh -i ~/.ssh/magic_migrate_ed25519 root@107.174.42.43` |
| 监控 | Beszel：hub 在 1 号机 8090，Bacon-2 已装 beszel-agent |
| 密钥文件 | 生产 `run/oracle.env`（OpenRouter，不进仓库/不进对话）；本地 `run/server-config.env` |

## 2. 铁律（详见 knowledge/memory/MEMORY.md）

1. 先看后改：用户说"看一下/核对"只读；明确说改/部署才动手。
2. 正式数据库不做专项测试；所有协议测试用临时库（`/tmp/opencode/*.sqlite` + 临时端口 8001，测完杀进程）。
3. 改文件前先备份到 `backups/`；部署 = scp 文件到 `/opt/magic-world` → `chown magic:magic` → `systemctl restart magic-world` → 回读健康检查/首页。
4. 不编造数据/ID/文案；人名、出品方以原文为准。
5. 密钥、恢复码、管理密钥不输出、不进仓库；仓库 `.gitignore` 已排除 `data/ logs/ run/ backups/ node_modules/ *.sqlite`。
6. 每次改完回读验证；异步/重启后再查一次才下结论。

## 3. 常用任务 → 入口

| 任务 | 入口 |
|---|---|
| 查当前状态 / 待办 | `knowledge/10_CURRENT.md` |
| 查长期规则 / 坐标 / ID | `knowledge/memory/MEMORY.md` |
| 查历史过程 | `knowledge/memory/YYYY-MM-DD.md` |
| 查知识地图 | `knowledge/00_知识索引.md` |
| 服务端逻辑（任务/NPC/战斗/存档/HTTP） | `server/server.js` |
| 网页客户端（场景/UI/输入/同步层） | `index.html` |
| 美术与专用模型工厂 | `art.js` |
| 安卓 APK 构建 | `.github/workflows/build-apk.yml`、`android-app/README.md` |
| 协议测试 | `tests/*.cjs`（临时库专用） |
| 本地起停 | `start.sh` / `stop.sh` / `restart.sh` / `status.sh` |
| 游戏规则原文 / 升级方案 | `游戏规则确认单.md`、`魔术岛升级方案.md`、`README.md` |

## 4. 目录

```text
AGENTS.md                    本文件（OpenCode 入口）
README.md                    项目说明
index.html                   网页客户端（单页，importmap 引 /art.js、/club.js、/three.module.js）
art.js                       场景、服装、专用模型工厂（世安/护士/狐/猫/狗/兔/鸽/箱/鼠）
club.js                      社交模块（好友/聊天/语音）
server/server.js             服务端主程序（WebSocket + HTTP + SQLite + 静态资源）
server/admin.js 等           管理/统计/祭坛/俱乐部子模块
media/                       图片、银币、牌灵素材（media/cardspirit）、图书馆文本（media/library）
vendor/three/…               GLTFLoader 等本地第三方模块
tests/                       协议与流程测试（临时库专用）
.github/workflows/           CI（语法/冒烟）与 APK 构建
android-app/                 安卓 WebView 壳（Java，无第三方依赖）
backups/                     每次改动前的备份（不进仓库）
data/                        本地 SQLite（正式数据在 Bacon-2 /opt/magic-world/data）
run/                         运行配置与密钥（不进仓库）
knowledge/00_知识索引.md      唯一知识入口
knowledge/10_CURRENT.md      当前状态 + 待办（易变，常更新）
knowledge/memory/MEMORY.md   长期铁律 / 关键坐标 / ID（短）
knowledge/memory/YYYY-MM-DD.md 每日过程记录（只追加）
```

## 5. 部署速查

```bash
# 同步单个文件到 Bacon-2 并重启（示例）
scp -i ~/.ssh/magic_migrate_ed25519 -o BatchMode=yes ~/magic-world/index.html root@107.174.42.43:/opt/magic-world/index.html
ssh -i ~/.ssh/magic_migrate_ed25519 -o BatchMode=yes root@107.174.42.43 \
  'chown magic:magic /opt/magic-world/index.html; systemctl restart magic-world; sleep 2; systemctl is-active magic-world caddy; curl -fsS http://127.0.0.1:8000/health'
# 回读线上
curl -fsS http://107.174.42.43:8000/health
```
