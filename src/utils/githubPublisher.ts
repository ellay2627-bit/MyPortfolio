import { SiteContent } from '../types/cms';
import { PendingUploadAsset } from './pendingAssetDb';

export interface GitHubTargetConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  contentFilePath: string;
}

export interface PublishResult {
  commitSha: string;
  commitUrl: string;
  uploadedImagesCount: number;
  deletedImagesCount: number;
}

function ghHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function ghFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...ghHeaders(token),
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let msg = `GitHub API 错误 (${res.status})`;
    try {
      const data = await res.json();
      if (data?.message) {
        msg = `${msg}: ${data.message}`;
      }
    } catch {
      // ignore json parse failure
    }
    if (res.status === 401) {
      msg = 'GitHub Token 无效或已过期，请检查后重新填入。';
    } else if (res.status === 403) {
      msg = 'GitHub 权限不足：请确保 Token 已勾选目标仓库的 Contents (Read & Write) 权限。';
    } else if (res.status === 404) {
      msg = '未找到目标仓库或分支，请核对 Owner / 仓库名 / 分支名。';
    }
    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}

export async function verifyGitHubConnection(
  cfg: Pick<GitHubTargetConfig, 'owner' | 'repo' | 'branch' | 'token'>
): Promise<{ fullName: string; defaultBranch: string }> {
  const owner = cfg.owner.trim();
  const repo = cfg.repo.trim();
  const branch = cfg.branch.trim() || 'main';
  if (!owner || !repo || !cfg.token.trim()) {
    throw new Error('请先填写完整的 GitHub 用户名、仓库名和 Token。');
  }

  const repoInfo = await ghFetch<{
    full_name: string;
    default_branch: string;
    permissions?: { push?: boolean };
  }>(`https://api.github.com/repos/${owner}/${repo}`, cfg.token);

  await ghFetch(
    `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    cfg.token
  );

  return {
    fullName: repoInfo.full_name,
    defaultBranch: repoInfo.default_branch,
  };
}

/**
 * 通过 GitHub Git Data API 生成一次原子提交：
 * 同时上传所有新增原图（public/uploads/... 或 public/images/...）、
 * 清理已删除的静态图文件、并写入最新 src/data/siteContent.json。
 */
export async function publishSiteToGitHub(params: {
  config: GitHubTargetConfig;
  content: SiteContent;
  pendingAssets: PendingUploadAsset[];
  deleteRepoPaths?: string[];
  commitMessage?: string;
  onProgress?: (status: string) => void;
}): Promise<PublishResult> {
  const {
    config,
    content,
    pendingAssets,
    deleteRepoPaths = [],
    commitMessage,
    onProgress,
  } = params;
  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const branch = config.branch.trim() || 'main';
  const token = config.token.trim();

  if (!owner || !repo || !token) {
    throw new Error('请先在「发布与 GitHub 设置」中填写仓库信息与 GitHub Token。');
  }

  const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;

  onProgress?.('正在读取 GitHub 仓库当前分支状态...');
  const refData = await ghFetch<{ object: { sha: string } }>(
    `${baseUrl}/git/ref/heads/${encodeURIComponent(branch)}`,
    token
  );
  const baseCommitSha = refData.object.sha;

  const commitData = await ghFetch<{ tree: { sha: string } }>(
    `${baseUrl}/git/commits/${baseCommitSha}`,
    token
  );
  const baseTreeSha = commitData.tree.sha;

  const treeEntries: {
    path: string;
    mode: '100644';
    type: 'blob';
    sha: string | null;
  }[] = [];

  // 1. 只上传当前 JSON 中仍在被引用的新增原图（或媒体库直接上传的新增静态图）
  const serializedJson = JSON.stringify(content, null, 2);
  const referencedAssets = pendingAssets.filter(
    (asset) => serializedJson.includes(asset.publicPath) || asset.repoPath.startsWith('public/images/') || asset.repoPath.startsWith('public/uploads/')
  );
  const uploadedRepoPathSet = new Set(referencedAssets.map((a) => a.repoPath));

  for (let i = 0; i < referencedAssets.length; i++) {
    const asset = referencedAssets[i];
    onProgress?.(
      `正在上传原图 (${i + 1}/${referencedAssets.length}): ${asset.filename}...`
    );
    const blob = await ghFetch<{ sha: string }>(`${baseUrl}/git/blobs`, token, {
      method: 'POST',
      body: JSON.stringify({
        content: asset.base64Content,
        encoding: 'base64',
      }),
    });
    treeEntries.push({
      path: asset.repoPath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  // 2. 校验并清理已删除的静态图片（仅允许 public/images/ 与 public/uploads/ 下且实际存在于远端树的文件）
  let deletedImagesCount = 0;
  const safeDeleteCandidates = Array.from(new Set(deleteRepoPaths))
    .map((p) => p.replace(/^\/+/, ''))
    .filter(
      (p) =>
        (p.startsWith('public/images/') || p.startsWith('public/uploads/')) &&
        !uploadedRepoPathSet.has(p)
    );

  if (safeDeleteCandidates.length > 0) {
    onProgress?.('正在校验需要从仓库清理的冗余静态图片...');
    const remoteTree = await ghFetch<{ tree: { path: string; type: string }[] }>(
      `${baseUrl}/git/trees/${baseTreeSha}?recursive=1`,
      token
    );
    const remoteFiles = new Set(
      (remoteTree.tree || []).filter((t) => t.type === 'blob').map((t) => t.path)
    );
    for (const delPath of safeDeleteCandidates) {
      if (remoteFiles.has(delPath)) {
        treeEntries.push({
          path: delPath,
          mode: '100644',
          type: 'blob',
          sha: null,
        });
        deletedImagesCount++;
      }
    }
  }

  // 3. 创建 siteContent.json Blob
  onProgress?.('正在打包静态站点配置数据...');
  const jsonBlob = await ghFetch<{ sha: string }>(`${baseUrl}/git/blobs`, token, {
    method: 'POST',
    body: JSON.stringify({
      content: `${serializedJson}\n`,
      encoding: 'utf-8',
    }),
  });

  treeEntries.push({
    path: config.contentFilePath.replace(/^\/+/, ''),
    mode: '100644',
    type: 'blob',
    sha: jsonBlob.sha,
  });

  // 4. 创建新 Tree
  onProgress?.('正在生成 Git 提交树...');
  const newTree = await ghFetch<{ sha: string }>(`${baseUrl}/git/trees`, token, {
    method: 'POST',
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries,
    }),
  });

  // 5. 创建 Commit
  const msg =
    commitMessage?.trim() ||
    `cms: update portfolio content${
      referencedAssets.length > 0 ? ` (+${referencedAssets.length} images)` : ''
    }${deletedImagesCount > 0 ? ` (-${deletedImagesCount} unused images)` : ''}`;
  onProgress?.('正在写入 Git 提交记录...');
  const newCommit = await ghFetch<{ sha: string; html_url?: string }>(
    `${baseUrl}/git/commits`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        message: msg,
        tree: newTree.sha,
        parents: [baseCommitSha],
      }),
    }
  );

  // 6. 推进分支引用
  onProgress?.('正在推送至 GitHub 分支...');
  await ghFetch(`${baseUrl}/git/refs/heads/${encodeURIComponent(branch)}`, token, {
    method: 'PATCH',
    body: JSON.stringify({
      sha: newCommit.sha,
      force: false,
    }),
  });

  return {
    commitSha: newCommit.sha,
    commitUrl:
      newCommit.html_url || `https://github.com/${owner}/${repo}/commit/${newCommit.sha}`,
    uploadedImagesCount: referencedAssets.length,
    deletedImagesCount,
  };
}
