/**
 * 静态后台安全与仓库配置文档
 * ---------------------------------------------------------
 * 1. 修改后台密码：直接修改下方 `password` 字符串，保存并推送到 GitHub 即可生效。
 * 2. 修改后台访问路径：默认 `/adminellay`，如需更换路径可修改 `routePath`。
 * 3. GitHub 仓库信息：用于 /adminellay 后台「一键推送到 GitHub」自动定位目标仓库。
 */
export const ADMIN_CONFIG = {
  // 后台访问路径（默认 https://ellay.top/adminellay）
  routePath: '/adminellay',

  // 后台登录密码（明文配置，请随时按需自行修改）
  password: 'ellay1987',

  // 你的 GitHub 仓库默认配置（也可在后台界面内临时调整）
  defaultGitHub: {
    owner: 'ellay2627-bit',
    repo: 'MyPortfolio',
    branch: 'main',
    contentFilePath: 'src/data/siteContent.json',
    uploadDir: 'public/images',
  },
} as const;
