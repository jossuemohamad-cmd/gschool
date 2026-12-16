const { app, BrowserWindow, shell } = require('electron');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { LocalDatabase } = require('./local-db');

const API_TARGET = process.env.HOLDING_API_URL || 'https://gschool2.vercel.app';
const RENDERER_DIR = fs.existsSync(path.join(__dirname, 'renderer'))
  ? path.join(__dirname, 'renderer')
  : path.resolve(__dirname, '../frontend/dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

let localDb = null;
let lastRemoteCookies = '';

function forwardJsonToRemote(item) {
  return new Promise((resolve, reject) => {
    const targetUrl = new URL(`/api${item.path}`, API_TARGET);
    const client = targetUrl.protocol === 'https:' ? https : http;
    const payload = item.body ? JSON.stringify(item.body) : '';
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
      host: targetUrl.host,
    };
    if (item.orgCode) headers['X-Organization-ID'] = item.orgCode;
    if (lastRemoteCookies) headers.cookie = lastRemoteCookies;

    const req = client.request(
      targetUrl,
      { method: item.method, headers, timeout: 6000 },
      (res) => {
        res.resume();
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

function handleApiWithLocalFallback(req, res) {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const rawBody = Buffer.concat(chunks);
    const targetUrl = new URL(req.url, API_TARGET);
    const client = targetUrl.protocol === 'https:' ? https : http;

    const headers = { ...req.headers };
    headers.host = targetUrl.host;
    delete headers.origin;
    delete headers.referer;
    if (rawBody.length > 0) {
      headers['content-length'] = String(rawBody.length);
    }

    const fallbackToLocalDb = () => {
      // Cria um stream sintético com o body já lido para o LocalDatabase processar instantaneamente
      const { Readable } = require('node:stream');
      const syntheticReq = Readable.from(rawBody.length > 0 ? [rawBody] : []);
      syntheticReq.url = req.url;
      syntheticReq.method = req.method;
      syntheticReq.headers = req.headers;
      void localDb.handleRequest(syntheticReq, res);
    };

    const proxyReq = client.request(
      targetUrl,
      {
        method: req.method,
        headers,
        timeout: 4500,
      },
      (proxyRes) => {
        if (proxyRes.statusCode >= 502 && proxyRes.statusCode <= 504) {
          proxyRes.resume();
          fallbackToLocalDb();
          return;
        }

        const outHeaders = { ...proxyRes.headers };
        if (Array.isArray(outHeaders['set-cookie'])) {
          outHeaders['set-cookie'] = outHeaders['set-cookie'].map((cookie) =>
            cookie
              .replace(/;\s*Domain=[^;]+/gi, '')
              .replace(/;\s*Secure/gi, '')
              .replace(/SameSite=None/gi, 'SameSite=Lax'),
          );
          lastRemoteCookies = outHeaders['set-cookie']
            .map((c) => c.split(';')[0])
            .join('; ');
        }

        const resChunks = [];
        proxyRes.on('data', (c) => resChunks.push(c));
        proxyRes.on('end', () => {
          const fullBuf = Buffer.concat(resChunks);
          if (
            req.method === 'GET' &&
            proxyRes.statusCode === 200 &&
            String(proxyRes.headers['content-type'] || '').includes('application/json')
          ) {
            try {
              const parsed = JSON.parse(fullBuf.toString('utf8'));
              const apiPath = req.url.replace(/^\/api/, '');
              const orgCode = String(req.headers['x-organization-id'] || '').toUpperCase();
              localDb.mirrorRemoteGet(apiPath, orgCode, parsed);
            } catch {
              // ignore mirror errors
            }
          }
          res.writeHead(proxyRes.statusCode || 200, outHeaders);
          res.end(fullBuf);
        });
      },
    );

    proxyReq.on('timeout', () => {
      proxyReq.destroy(new Error('timeout'));
    });

    proxyReq.on('error', () => {
      fallbackToLocalDb();
    });

    if (rawBody.length > 0) proxyReq.write(rawBody);
    proxyReq.end();
  });
}

function serveStaticFile(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(RENDERER_DIR, safePath === '/' || safePath === '\\' ? 'index.html' : safePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(RENDERER_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
  });
  fs.createReadStream(filePath).pipe(res);
}

function startLocalServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if ((req.url || '').startsWith('/api')) {
        handleApiWithLocalFallback(req, res);
      } else {
        serveStaticFile(req, res);
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

let mainWindow = null;
let localServer = null;
let syncTimer = null;

async function createWindow() {
  localDb = new LocalDatabase(app.getPath('userData'));
  const { server, port } = await startLocalServer();
  localServer = server;

  // Sincronização automática da fila local quando houver internet
  syncTimer = setInterval(() => {
    if (localDb && localDb.data.syncQueue.length > 0) {
      void localDb.flushSyncQueue(forwardJsonToRemote);
    }
  }, 15_000);

  const iconPath = path.join(RENDERER_DIR, 'logos', 'wamir-school.png');
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: 'Plataforma Holding — Wamir & Rei Segurança',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    backgroundColor: '#F8FAFC',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://wa.me/') || url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('did-fail-load', () => {
    const fallbackHtml = `<!doctype html>
<html lang="pt-MZ">
  <head>
    <meta charset="UTF-8" />
    <title>Plataforma Holding</title>
    <style>
      body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background:#F8FAFC; color:#0F172A; display:flex; align-items:center; justify-content:center; min-height:100vh; }
      .card { background:#fff; border:1px solid #E2E8F0; border-radius:16px; padding:32px; max-width:420px; text-align:center; box-shadow:0 4px 18px rgba(15,23,42,0.06); }
      h1 { font-size:20px; margin:0 0 8px; }
      p { font-size:14px; color:#475569; line-height:1.5; margin:0 0 20px; }
      button { background:#082147; color:#fff; border:none; border-radius:10px; padding:10px 20px; font-size:14px; font-weight:600; cursor:pointer; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Não foi possível carregar a aplicação</h1>
      <p>Verifique o estado do computador ou tente recarregar a aplicação novamente.</p>
      <button onclick="location.href='http://127.0.0.1:${port}/'">Tentar Novamente</button>
    </div>
  </body>
</html>`;
    void mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fallbackHtml)}`);
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (syncTimer) clearInterval(syncTimer);
  if (localServer) localServer.close();
  if (process.platform !== 'darwin') app.quit();
});
