# 魔术世界 · 胖虎四十岁升级交接

**维护者请先在开发分支审核和复测，再决定是否合并。** 本次提交覆盖 001～008 八轮开发。线上合并、Bacon-2 部署、回读和回退均由维护者执行。交付不包含正式存档、环境变量、密钥、依赖目录或本地试玩账号。

| 项目 | 说明 |
|---|---|
| 上游仓库 | [wangjibaconmagic-sys/magic-world](https://github.com/wangjibaconmagic-sys/magic-world) |
| 审核基线 | [fa884e7](https://github.com/wangjibaconmagic-sys/magic-world/commit/fa884e70f49269dbc4525f5fc91a0b070b4c9a7c) |
| 开发分支 | [HydeRen/magic-world · feat/panghu40-celebration-20261218](https://github.com/HydeRen/magic-world/tree/feat/panghu40-celebration-20261218) |
| 运行条件 | Node.js 20，沿用现有 `package-lock.json` 和 `npm ci`，无新增 npm 依赖 |
| 审核范围 | 相对上游变更 22 个代码、测试及许可文件，另有本交接文档。保留上游救护车、青岛魔术聚会扩场及造梦工厂 Logo。 |
| 唯一有效日程 | 北京时间 2026 年 12 月 18 日 19:00 庆祝，20:00 多人合演。前置任务随时可做。以 `server/birthday.js` 为准。 |

## 1. 接收代码

**首选 PR。** 在独立的本地副本检出开发分支，核对和上游的差异。若上游又有更新，请在审核分支先合并新提交，重点检查 `index.html` 的模型导入、`server/server.js` 的 NPC 状态字段，以及静态资源路径。

```sh
git clone https://github.com/HydeRen/magic-world.git --branch feat/panghu40-celebration-20261218 magic-world-review
cd magic-world-review
git diff --stat fa884e70f49269dbc4525f5fc91a0b070b4c9a7c...HEAD
git diff --check fa884e70f49269dbc4525f5fc91a0b070b4c9a7c...HEAD
```

**备选 ZIP。** 使用随包的 `upgrade.patch` 或 `overlay/` 二选一。已检出 PR 时跳过这一步。下列命令假设压缩包解压目录和新克隆的项目在同一父目录。只在干净的审核副本执行。

```sh
git clone https://github.com/wangjibaconmagic-sys/magic-world.git magic-world-review
cd magic-world-review
git switch -c review/panghu40 fa884e70f49269dbc4525f5fc91a0b070b4c9a7c
PKG=../MagicWorld-20261215
git apply --check "$PKG/upgrade.patch"
git apply --index "$PKG/upgrade.patch"
git diff --cached --check
node "$PKG/verify.cjs" .
```

- `upgrade.patch` 含 22 个变更文件和 `docs/panghu40-handoff.md`，基准为上述提交。补丁检查失败时先查本地差异，不要强制应用。
- `overlay/` 保留项目相对路径，供维护者无法使用补丁时复制到干净源码副本。除 22 个文件，还包含与上游同版的 `art.js` 和 `media/dream-logo.png`。相对早期 `92533cb` 的副本需要这两个文件来加载救护车与门头图。覆盖后同样运行 `node "$PKG/verify.cjs" .`。不要把整份解压目录当作站点根目录。
- `manifest.json` 列出 24 个文件的 SHA-256、新旧基线摘要。`verify.cjs` 只读比对源码和交付清单。不要把测试副本、测试数据库或打包工具上传到正式站点。

## 2. 运行复测

先确认本机 8001 端口空闲。测试用例自行起停本地服务，临时库在系统临时目录的 `opencode/` 下。串行运行，勿并发。测试期间无需连接生产机器。

```sh
set -e
unset MAGIC_DB_PATH MAGIC_BIRTHDAY_PREVIEW
npm ci --no-audit --no-fund
node --check server/server.js
for test in battle-core battle-balance sounds gear battle-live companions ws-smoke silver-coins birthday40
do
  node "tests/$test.cjs"
done
node tests/birthday40.cjs --route
```

人工彩排可在上述测试结束后另起临时服务。启动后访问 [本机试玩](http://127.0.0.1:8001/)，结束时按 Ctrl+C。两位测试者应使用不同身份，例如普通窗口和隐私窗口。彩排跳过日历门槛，仍要求四枚印章和至少两个不同角色。

```sh
mkdir -p /tmp/opencode
DEMO=$(mktemp -d /tmp/opencode/magic-review.XXXXXX)
HOST=127.0.0.1 PORT=8001 MAGIC_DB_PATH="$DEMO/test.sqlite" MAGIC_BIRTHDAY_PREVIEW=1 node server/server.js
```

**正式服请保持 `MAGIC_BIRTHDAY_PREVIEW` 未设置。** 查看真实日程时也去掉这个变量，用另一份新临时库。不要通过调整系统时间测试活动。

## 3. 变更与验收重点

| 模块 | 应看到的行为 |
|---|---|
| 战斗 | 保留仓库已有四个职业。每人固定一个普攻、四个技能。服务端判定冷却、攻击距离、遮挡和伤害。法杖改变普攻特效，换装备不能绕过冷却。 |
| 装备与模型 | 帽子、衣服、法杖共 21 件。原 9 件仍可用。新增爱心、星星、月亮、闪电套装，每件 3000 金币。检查试穿、实装、远端外观和手机布局。 |
| 声音与界面 | 步行、跳跃、落地、攻击、技能、受击与按钮音效。首次交互后检查声音和静音设置。装备、任务、牌灵馆共用面板样式。 |
| 牌灵与拾取 | 52 张牌，飞牌战斗，地面伙伴拾取普通金币和药水。主动、被动、跟随三种模式。默认被动，攻击玩家需单独开启。 |
| 死亡与地图 | 少于 10 金币免扣，其余随机掉 10%～20%，向下取整。死亡金币要手动捡。主要建筑增加碰撞与遮挡。 |
| 上游兼容 | 验证医院救护车能驾驶、青岛广场 8 名爱好者及性别外观、造梦工厂门头图正常。 |
| 第三方组件 | `vendor/rpgjs/action-battle.cjs` 和 `vendor/rpgjs/LICENSE` 一并保留。 |

## 4. 生日当晚

| 北京时间 | 流程 |
|---|---|
| 任意日期 | 四条路线任选顺序，每幕 10 步，共 40 步。预计 20～30 分钟，可分次完成。跟随金色菱形，到点按 E 或点交互条。 |
| 12 月 18 日 19:00 | 庆典开场，提前写的信公开。可签到、写祝福、找胖虎送祝福看烟花、领烤串，也可继续做任务。签到可跳过。 |
| 20:00 | 集齐「生日快乐」四枚印章的玩家到西舞台合演。按切牌、献花、展翅、许愿四轮进行，每轮点亮 10 盏灯。 |
| 20:08 起 | 若合演仍未结束，持一枚印章也能加入。未完成的个人奖励仍需逐步领取。 |
| 40 盏灯亮起 | 寿星或授权主持可在舞台揭牌，10 秒后自动揭晓。在线玩家同步看祝福，离线者可在任务簿回看。 |

每轮须有两名不同玩家分选左右两种手势，并且留在西舞台中心 9 米内。参与人数按在场合资格人数的 60% 向上取整，最少 2 人、最多 6 人。首人选择后留 8 秒加入，等满 18 秒可降至 2 人。掉线和离场暂不计入，重连仍能接上。服务器控制时间，在线玩家无需刷新。

## 5. 存档、部署与回退

1. **合并前**记录线上实际代码版本和数据库位置。核对服务器时钟。为让朋友提前做任务，建议在发出邀请前完成上线。旧任务与新四幕分开保存，旧任务进度保留在 `quest_json.legacy`，新任务从第一步开始。`event_state` 原数据保留，新活动使用 `birthdayV2`。沿用现有角色、装备和牌灵字段。
2. **维护者审核通过后**合并到 `main`。部署前暂停写入并备份当前代码和一致的 SQLite 快照，确认备份可读。可使用 SQLite 在线备份机制，避免漏掉 WAL 中尚未合并的写入。保留原有环境配置、账号、视频、存档和站点私有文件。
3. **仅由维护者部署到 Bacon-2**。同步审核通过的运行文件和第三方许可证，确认服务用户有读取权限，重启 `magic-world`。客户端和服务端应同批更新，提示旧页面刷新一次加载新资源。
4. **回读**服务状态、日志、`/health` 的 `ok`、首页及 `/combat.js`、`/wardrobe.js`、`/flying-card.js`、`/sounds.js`、`/panels.css`、`/art.js`、`/dream-logo.png`。核对登录、角色、旧装、宠物、任务簿及时间提示。不要把健康检查中的本机路径贴进公开回复，不要在正式库跑自动化测试。
5. **异常回退**先暂停写入，另存故障现场，恢复上一版代码。旧版写回存档可能丢失新装备、牌灵和新任务。开放玩家写入后须先核对新增进度，再决定转换字段或恢复快照，不要直接用旧库覆盖新进度。回退后重复健康检查和首页回读。

## 6. 交接边界

自动化覆盖旧存档、跨天任务、提前两天完成 40 步、15 个模拟连接、两人合演、断线重连和揭牌。路线用例会加速赶路并保护测试角色，20～30 分钟为体验目标。尚未进行真人十几人全程计时、实体手机满场测试或正式服验证。维护者复测后请记录合并提交、备份位置、上线时间、线上回读结果与回退版本。
