import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import cascadeLayers from '@csstools/postcss-cascade-layers';
import fs from 'fs';
import {transform as transformCssWithLightning} from 'lightningcss';
import path from 'path';
import postcss, {type Plugin as PostcssPlugin} from 'postcss';
import {defineConfig} from 'vite';

const LEGACY_BROWSER_TARGETS = {
  chrome: 80 << 16,
  edge: 88 << 16,
  firefox: 78 << 16,
  safari: 14 << 16,
};

const svhFallbackPlugin = (): PostcssPlugin => ({
  postcssPlugin: 'svh-to-vh-fallback',
  Declaration(decl) {
    if (!decl.value || !/\d\s*svh\b/i.test(decl.value)) return;
    const prev = decl.prev();
    const fallbackValue = decl.value.replace(/(\d+(?:\.\d+)?)\s*svh\b/gi, '$1vh');
    if (prev && prev.type === 'decl' && prev.prop === decl.prop && prev.value === fallbackValue) {
      return;
    }
    decl.cloneBefore({value: fallbackValue});
  },
});

function collectReferencedImagePaths(rootDir: string): string[] {
  const candidates = new Set<string>();

  // 1. Collect image paths referenced in siteContent.json
  const jsonPath = path.resolve(rootDir, 'src/data/siteContent.json');
  if (fs.existsSync(jsonPath)) {
    try {
      const raw = fs.readFileSync(jsonPath, 'utf8');
      const matches = raw.match(/\/(?:images|uploads)\/[^"\\]+\.(?:png|jpe?g|webp|gif)/gi);
      if (matches) {
        for (const m of matches) {
          candidates.add(m.replace(/\\/g, '/'));
        }
      }
    } catch {
      // ignore JSON read errors
    }
  }

  // 2. Also include any uploaded assets in public/uploads
  for (const dirRel of ['public/uploads']) {
    const absDir = path.resolve(rootDir, dirRel);
    if (!fs.existsSync(absDir)) continue;
    const walk = (cur: string) => {
      for (const entry of fs.readdirSync(cur, {withFileTypes: true})) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(?:png|jpe?g|webp|gif)$/i.test(entry.name)) {
          const relFromPublic = `/${path
            .relative(path.resolve(rootDir, 'public'), full)
            .replace(/\\/g, '/')}`;
          candidates.add(relFromPublic);
        }
      }
    };
    walk(absDir);
  }

  return Array.from(candidates);
}

function lqipBlurManifestPlugin(rootDir: string) {
  const virtualId = 'virtual:lqip-manifest';
  const resolvedVirtualId = `\0${virtualId}`;
  let cachedCode: string | null = null;
  let isBuild = false;

  return {
    name: 'lqip-blur-manifest',
    configResolved(config: {command: 'build' | 'serve'}) {
      isBuild = config.command === 'build';
    },
    resolveId(id: string) {
      if (id === virtualId) return resolvedVirtualId;
      return undefined;
    },
    async load(id: string) {
      if (id !== resolvedVirtualId) return undefined;
      if (!isBuild) {
        return 'export default {};';
      }
      if (cachedCode) return cachedCode;

      const manifest: Record<string, string> = {};
      try {
        const sharpMod = await import('sharp');
        const sharp = sharpMod.default;
        const relPaths = collectReferencedImagePaths(rootDir);

        const CHUNK_SIZE = 16;
        for (let i = 0; i < relPaths.length; i += CHUNK_SIZE) {
          const chunk = relPaths.slice(i, i + CHUNK_SIZE);
          await Promise.all(
            chunk.map(async (relPath) => {
              const cleanRel = relPath.replace(/^\/+/, '');
              const absFile = path.resolve(rootDir, 'public', cleanRel);
              if (!fs.existsSync(absFile)) return;
              try {
                const buf = await sharp(absFile, {pages: 1, limitInputPixels: false})
                  .rotate()
                  .resize(16, 16, {fit: 'inside', withoutEnlargement: true})
                  .webp({quality: 28, effort: 2})
                  .toBuffer();
                manifest[relPath] = `data:image/webp;base64,${buf.toString('base64')}`;
              } catch {
                // Skip unreadable or unsupported images safely
              }
            })
          );
        }
      } catch {
        // Fallback gracefully to empty manifest if sharp is unavailable
      }

      cachedCode = `export default ${JSON.stringify(manifest)};`;
      return cachedCode;
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      lqipBlurManifestPlugin(__dirname),
      react(),
      tailwindcss(),
      // Downlevels Tailwind v4 @layer / oklab / oklch / svh CSS for older Windows Chrome (< 99 / < 111)
      {
        name: 'legacy-css-compat',
        apply: 'build',
        enforce: 'post',
        async generateBundle(_options, bundle) {
          for (const [fileName, chunk] of Object.entries(bundle)) {
            if (chunk.type !== 'asset' || !fileName.endsWith('.css')) continue;
            const rawCss =
              typeof chunk.source === 'string'
                ? chunk.source
                : Buffer.from(chunk.source).toString('utf8');

            const decoder = new TextDecoder();
            const encoder = new TextEncoder();

            const firstPass = decoder.decode(
              transformCssWithLightning({
                filename: fileName,
                code: encoder.encode(rawCss),
                minify: false,
                targets: LEGACY_BROWSER_TARGETS,
              }).code
            );

            const postRes = await postcss([cascadeLayers()]).process(firstPass, {
              from: undefined,
            });

            const finalMinified = decoder.decode(
              transformCssWithLightning({
                filename: fileName,
                code: encoder.encode(postRes.css),
                minify: true,
                targets: LEGACY_BROWSER_TARGETS,
              }).code
            );

            const withSvhFallback = await postcss([svhFallbackPlugin()]).process(finalMinified, {
              from: undefined,
            });

            chunk.source = withSvhFallback.css;
          }
        },
      },
      {
        name: 'non-blocking-main-css',
        apply: 'build',
        enforce: 'post',
        transformIndexHtml(html) {
          return html.replace(
            /<link\s+rel="stylesheet"\s+(?:crossorigin\s+)?href="(\/assets\/[^"]+\.css)"\s*\/?>/gi,
            (_match, href: string) =>
              `<link rel="preload" as="style" crossorigin href="${href}">\n    ` +
              `<link id="ellay-main-css" rel="stylesheet" crossorigin href="${href}" media="print" onload="this.media='all';this.dataset.loaded='1'">\n    ` +
              `<noscript><link rel="stylesheet" crossorigin href="${href}"></noscript>`
          );
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const distAiStudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            fs.rmSync(distAiStudio, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'local-cms-workspace-sync',
        apply: 'serve',
        configureServer(server) {
          const readJsonBody = (req: import('http').IncomingMessage): Promise<Record<string, unknown>> =>
            new Promise((resolve, reject) => {
              const chunks: Buffer[] = [];
              req.on('data', (chunk: Buffer) => chunks.push(chunk));
              req.on('end', () => {
                try {
                  const text = Buffer.concat(chunks).toString('utf8');
                  resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
                } catch (err) {
                  reject(err);
                }
              });
              req.on('error', reject);
            });

          const resolveSafePublicPath = (repoPath: string): string | null => {
            const clean = repoPath.replace(/\\/g, '/').replace(/^\/+/, '');
            if (
              clean.includes('..') ||
              (!clean.startsWith('public/images/') && !clean.startsWith('public/uploads/'))
            ) {
              return null;
            }
            const resolved = path.resolve(__dirname, clean);
            const publicRoot = path.resolve(__dirname, 'public');
            if (!resolved.startsWith(publicRoot + path.sep)) return null;
            return resolved;
          };

          server.middlewares.use('/__local-cms/save-asset', async (req, res, next) => {
            if (req.method !== 'POST') return next();
            try {
              const body = await readJsonBody(req);
              const repoPath = typeof body.repoPath === 'string' ? body.repoPath : '';
              const base64Content = typeof body.base64Content === 'string' ? body.base64Content : '';
              const onlyIfMissing = Boolean(body.onlyIfMissing);
              const target = resolveSafePublicPath(repoPath);
              if (!target || !base64Content) {
                res.statusCode = 400;
                res.end(JSON.stringify({ok: false, error: 'Invalid asset payload'}));
                return;
              }
              if (onlyIfMissing && fs.existsSync(target)) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ok: true, repoPath, existed: true}));
                return;
              }
              fs.mkdirSync(path.dirname(target), {recursive: true});
              fs.writeFileSync(target, Buffer.from(base64Content, 'base64'));
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ok: true, repoPath}));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ok: false, error: String(err)}));
            }
          });

          server.middlewares.use('/__local-cms/delete-asset', async (req, res, next) => {
            if (req.method !== 'POST') return next();
            try {
              const body = await readJsonBody(req);
              const repoPath = typeof body.repoPath === 'string' ? body.repoPath : '';
              const target = resolveSafePublicPath(repoPath);
              if (!target) {
                res.statusCode = 400;
                res.end(JSON.stringify({ok: false, error: 'Invalid path'}));
                return;
              }
              if (fs.existsSync(target)) {
                fs.unlinkSync(target);
              }
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ok: true}));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ok: false, error: String(err)}));
            }
          });

          server.middlewares.use('/__local-cms/save-content', async (req, res, next) => {
            if (req.method !== 'POST') return next();
            try {
              const body = await readJsonBody(req);
              const content = body.content as {works?: unknown[]} | undefined;
              if (!content || !Array.isArray(content.works)) {
                res.statusCode = 400;
                res.end(JSON.stringify({ok: false, error: 'Invalid siteContent payload'}));
                return;
              }
              const target = path.resolve(__dirname, 'src/data/siteContent.json');
              fs.writeFileSync(target, `${JSON.stringify(content, null, 2)}\n`, 'utf8');
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ok: true}));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ok: false, error: String(err)}));
            }
          });
        },
      },
    ],
    build: {
      target: ['chrome80', 'edge88', 'firefox78', 'safari14'],
      cssTarget: ['chrome80', 'edge88', 'firefox78', 'safari14'],
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](motion|framer-motion)[\\/]/,
                priority: 25,
              },
              {
                name: 'site-content',
                test: /src[\\/]data[\\/]siteContent\.json$/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
