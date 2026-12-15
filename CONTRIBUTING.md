# 参与魔术世界开发（CONTRIBUTING）

欢迎参与！先读 [`AGENTS.md`](AGENTS.md) 和 [`knowledge/00_知识索引.md`](knowledge/00_知识索引.md)，那里有项目现状、关键坐标、ID 和部署约定。

## 你可以怎么参与

### 方式 A：分支 + Pull Request（改代码）

1. Fork 本仓库（或如果你有本仓库写权限，直接建分支；分支名如 `feat/xxx`、`fix/xxx`）。
2. 本地开发（**用临时数据库**，不要碰正式存档）：

   ```bash
   npm ci
   MAGIC_DB_PATH=/tmp/mw-dev.sqlite HOST=127.0.0.1 PORT=8001 node server/server.js
   # 浏览器打开 http://127.0.0.1:8001/
   ```

3. 改代码时注意：
   - 服务端主逻辑在 `server/server.js`；客户端场景/UI/同步层在 `index.html`；美术与专用模型工厂在 `art.js`；社交在 `club.js`。
   - 新增模型/人物时，专用模型工厂返回的对象 `root` 要确保被加进场景（`index.html` 的 `setNpcs` 已统一兜底 `if(!wizard.root.parent) scene.add(wizard.root)`）。
   - 协议/结算逻辑改动尽量在 `tests/` 补一条临时库测试。
4. 提交前自检：
   ```bash
   node --check server/server.js
   # 临时库起服务 + curl /health，或在 tests/ 用临时库跑对应脚本
   ```
5. 开 PR 到 `main`，描述：改了什么、为什么、怎么验证的（测试结果/截图）。维护者审核后合并并统一部署到线上，**贡献者不需要也无法直接发布正式服**。

### 方式 B：素材包 / 规格包（美术、模型、玩法设计）

像之前牌灵馆那样打包发来即可：`zip`（含 `index.html` 试玩页、`README`、规则/规格文档、素材、模型 `glb` 等）+ 变更说明；维护者评估、合入并部署。

### 方式 C：Issue

问题反馈、功能建议、bug 复现步骤都可以提 Issue。

## 必须遵守的约定

- **不要**提交密钥、token、恢复码、真实数据或 `*.sqlite`：`data/`、`logs/`、`run/`、`backups/`、`node_modules/`、`*.sqlite`、`*.sqlite-*`、`media/*.mp4` 已在 `.gitignore` 排除。
- **不要**在本地测试或 CI 中使用/修改正式库；测试一律用 `/tmp` 临时库 + 8001 端口，测完释放进程和端口。
- **不要**在文档/Issue/PR 里粘贴 `run/oracle.env`（OpenRouter 密钥）等生产密钥。
- 线上入口统一 IP：`http://107.174.42.43:8000/`（域名 `https://40dashou.baconmagic.cn/` 会自动跳转并携带游客身份）；线上部署由维护者执行：scp 文件到 `/opt/magic-world` → `chown magic:magic` → `systemctl restart magic-world` → 回读健康检查。
- 改动前先备份到 `backups/`（本地）；界面默认浅色、文案不编造、时间用 Asia/Shanghai。
- 世界规则与数值以 `游戏规则确认单.md` 和最新 `knowledge/` 为准；有冲突先开 Issue 问。

## 生产环境速览

| 项 | 值 |
|---|---|
| 服务器 | Bacon-2 `107.174.42.43`（Ubuntu 26.04，3 核 / 4GB） |
| 服务 | systemd `magic-world`（`/opt/magic-world`，Node 20，端口 8000）+ Caddy（HTTPS） |
| 正式存档 | `/opt/magic-world/data/magic-world.sqlite`（仅维护者操作） |
| 访问 | http://107.174.42.43:8000/ ｜ https://40dashou.baconmagic.cn/ |
| 知识库 | `AGENTS.md` → `knowledge/00_知识索引.md` → `knowledge/10_CURRENT.md` → `knowledge/memory/MEMORY.md` |
