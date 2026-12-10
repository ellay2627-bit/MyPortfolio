import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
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
              const target = resolveSafePublicPath(repoPath);
              if (!target || !base64Content) {
                res.statusCode = 400;
                res.end(JSON.stringify({ok: false, error: 'Invalid asset payload'}));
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
