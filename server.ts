import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface ResolvedConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function resolveSupabaseConfig(): ResolvedConfig {
  const rawUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const rawKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';

  let supabaseUrl = 'https://cysziwwcbtlqifedpbjz.supabase.co';
  let supabaseAnonKey = '';

  const candidates = [rawUrl, rawKey].filter(Boolean);

  for (const c of candidates) {
    if (c.startsWith('http://') || c.startsWith('https://')) {
      supabaseUrl = c.trim();
    } else if (c.startsWith('sb_') || c.length > 20) {
      supabaseAnonKey = c.trim();
    }
  }

  // Fallback default if URL is somehow invalid
  if (!supabaseUrl.startsWith('http://') && !supabaseUrl.startsWith('https://')) {
    supabaseUrl = 'https://cysziwwcbtlqifedpbjz.supabase.co';
  }

  return { supabaseUrl, supabaseAnonKey };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = Number(process.env.DEFAULT_APP_PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  const config = resolveSupabaseConfig();

  console.log('[Server Startup] Resolved Supabase URL:', config.supabaseUrl);
  console.log('[Server Startup] Resolved Anon Key present:', Boolean(config.supabaseAnonKey), 'Length:', config.supabaseAnonKey.length);

  app.use((req, res, next) => {
    const isHttps =
      req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      process.env.NODE_ENV === 'production';
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self' https://cysziwwcbtlqifedpbjz.supabase.co wss://cysziwwcbtlqifedpbjz.supabase.co; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' data: blob: https://cysziwwcbtlqifedpbjz.supabase.co; connect-src 'self' https://cysziwwcbtlqifedpbjz.supabase.co wss://cysziwwcbtlqifedpbjz.supabase.co;"
    );
    next();
  });

  const safeJson = (val: unknown) => JSON.stringify(val).replace(/</g, '\\u003c');

  // API endpoint for runtime config
  app.get('/api/config', (req, res) => {
    res.json({
      supabaseUrl: config.supabaseUrl,
      supabaseAnonKey: config.supabaseAnonKey ? '[PRESENT]' : '[MISSING]',
      configured: Boolean(config.supabaseUrl && config.supabaseAnonKey),
    });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      const url = req.originalUrl;
      if (url === '/' || url.endsWith('.html') || (req.headers.accept && req.headers.accept.includes('text/html'))) {
        try {
          let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
          template = await vite.transformIndexHtml(url, template);
          const injected = template.replace(
            '</head>',
            `<script>
              window.__SUPABASE_URL__ = ${safeJson(config.supabaseUrl)};
              window.__SUPABASE_ANON_KEY__ = ${safeJson(config.supabaseAnonKey)};
            </script></head>`
          );
          return res.status(200).set({ 'Content-Type': 'text/html' }).end(injected);
        } catch (e) {
          vite.ssrFixStacktrace(e as Error);
          next(e);
        }
      } else {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));

    app.use('*', (req, res) => {
      let html = fs.readFileSync(path.resolve(distPath, 'index.html'), 'utf-8');
      html = html.replace(
        '</head>',
        `<script>
          window.__SUPABASE_URL__ = ${safeJson(config.supabaseUrl)};
          window.__SUPABASE_ANON_KEY__ = ${safeJson(config.supabaseAnonKey)};
        </script></head>`
      );
      res.status(200).send(html);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Salão da Lili server running on port ${PORT}`);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} in use, trying 3001...`);
      app.listen(3001, '0.0.0.0', () => {
        console.log(`Salão da Lili server running on port 3001`);
      });
    }
  });
}

startServer();
