# BPCC 魔术世界 · 安卓壳

开源 WebView 壳（纯 Java、零第三方依赖），全屏加载线上游戏
`https://40dashou.baconmagic.cn/`（页面自动跳 IP 入口并迁移游客凭证）。

## 定制点

- 沉浸式全屏、屏幕常亮、禁止橡皮筋滚动与长按菜单
- 开屏页（BPCC 字样）+ 加载/断网重试页
- UA 追加 `BPCCApp/1.0`，服务器可识别 App 客户端
- 外链跳系统浏览器，本站链接留在壳内

## 构建

GitHub Actions（`Build BPCC APK`）：装 JDK17 + Android SDK，生成 Gradle wrapper 后
`assembleRelease`，并用 `apksigner verify` 自检。产物在 workflow artifact
`bpcc-magic-world-apk`，下载后托管到游戏服务器 `/app.apk` 分发。

签名：维护者把 keystore（base64）与密码放在 GitHub Secrets
（`BPCC_KEYSTORE_B64` / `BPCC_STORE_PASS` / `BPCC_KEY_PASS`，别名 `bpcc`）。
未配置时自动回退 debug 签名（仅本机测试用，正式分发必须配正式签名，
否则每次构建签名不同、无法覆盖安装更新）。

## 分发给安卓用户

1. 把 APK 放到游戏服务器 `app.apk`（`/app.apk` 可直接下载）；
2. 用户首次安装需允许“安装未知应用”；
3. 游戏内容全部来自线上，壳基本不用更新；壳有改动时重新构建发新包，
   正式签名一致即可覆盖安装。

注意：WebView 的 localStorage 与手机浏览器不互通，App 内是新的游客身份；
老用户用账号绑定/恢复码即可在 App 里找回原角色。
