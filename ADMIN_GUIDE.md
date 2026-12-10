# Ellay 静态作品集后台使用与密码配置指南

本站点采用 **「纯静态内容数据 (`src/data/siteContent.json`) + 仓库内置原图 (`public/uploads/`) + GitHub 一键推送 + Vercel 自动部署」** 架构，与老站维护方式完全一致，无需维护数据库或独立后端服务器。

---

## 一、如何访问后台与修改后台密码

1. **后台访问地址**：上线后直接访问 `https://ellay.top/adminellay`（本地开发为 `http://localhost:3000/adminellay`）。
2. **修改后台密码**：
   - 打开仓库中的文件 **`src/config/adminConfig.ts`**。
   - 找到 `password: 'ellay2026'` 这一行，将引号内的密码修改为你自己易记的密码。
   - 如需更改后台访问路径（例如改成其他秘密后缀），可同步修改 `routePath: '/adminellay'`。
   - 保存并提交推送到 GitHub，Vercel 自动部署完成后新密码即刻生效。

---

## 二、如何配置「一键推送到 GitHub」（仅需配置一次）

为了让你能在 `/adminellay` 网页里直接保存内容和图片并推送到 GitHub 触发 Vercel 更新，你需要生成一个 GitHub 访问令牌（Token）：

1. 登录 GitHub → 点击右上角头像 → **Settings** → 最底部 **Developer settings**。
2. 点击左侧 **Personal access tokens** → **Fine-grained tokens** → **Generate new token**。
3. 填写名称（如 `ellay-portfolio-cms`），过期时间按需选择（例如 1 year）。
4. **Repository access** 选择 **Only select repositories** → 勾选你的仓库 **`MyPortfolio`**。
5. 展开 **Permissions** → **Repository permissions** → 找到 **Contents**，将其权限设为 **Read and write**。
6. 点击生成并复制生成的 `github_pat_...` 令牌。
7. 打开 `/adminellay` → 登录后台 → 进入右上角或左侧 **「发布与 GitHub 设置」**，填入 Token（**Token 仅保存在你当前浏览器的本地存储中，绝对不会写入仓库代码**）。

---

## 三、日常更新作品流程

1. 打开 `https://ellay.top/adminellay` 并输入密码登录。
2. 编辑内容：
   - **作品管理**：支持新增、删除、上下排序、上下架、勾选「首页代表作品」或「Hero 轨道展示」。每条作品自动生成独立数字编码链接（如 `/work/01`、`/work/21`），点击即可复制分享。
   - **图片上传**：支持选择本地原图文件（推送时自动存入仓库 `public/uploads/works/` 或 `public/uploads/ai/` 目录），也支持直接粘贴外部图片链接。
   - **B站视频嵌入**：在作品视频栏或图文积木块中粘贴 Bilibili 视频链接（例如 `https://www.bilibili.com/video/BV...`），作品详情页与「AI 与我」专题页将自动内嵌 B站播放器直接播放。
   - **本地即时预览**：修改内容后可随时切回前台预览实际效果（仅当前浏览器可见），确认无误后再统一推送。
3. 点击顶部 **「一键推送到 GitHub」**：后台会将新增原图与最新 `src/data/siteContent.json` 打包成一次 Git 提交直接推送到 GitHub，Vercel 通常在 **20~40 秒** 内自动完成 `ellay.top` 全站更新。

---

## 四、域名解析提示

- 请在 Vercel 项目设置 → **Domains** 中确认已绑定 `ellay.top` 与 `www.ellay.top`。
- 仓库根目录已内置 `vercel.json` 路由重写规则，确保直接刷新 `/adminellay`、`/work/01`、`/archive`、`/ai-with-me` 不会出现 404。
