const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(password, s, 64).toString('hex');
  return `${s}:${h}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [s, h] = stored.split(':');
  const computed = crypto.scryptSync(password, s, 64).toString('hex');
  return computed === h;
}

function sanitizeFilenamePart(value, fallback = '') {
  const cleaned = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}

function buildDocumentFilename(parts, ext = 'pdf') {
  const normalized = parts
    .map((part) => sanitizeFilenamePart(part === null || part === undefined ? '' : String(part)))
    .filter(Boolean);
  const base = normalized.length > 0 ? normalized.join('-') : 'Documento-Holding';
  return `${base}.${ext}`;
}

function buildMinimalPdf(title, lines) {
  const safe = (t) =>
    String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  let y = 780;
  const cmds = [`BT /F2 14 Tf 50 ${y} Td (${safe(title)}) Tj ET`];
  y -= 28;
  for (const line of lines.slice(0, 32)) {
    cmds.push(`BT /F1 10 Tf 50 ${y} Td (${safe(line)}) Tj ET`);
    y -= 16;
  }
  const stream = cmds.join('\n');
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${Buffer.byteLength(stream, 'latin1')} >> stream\n${stream}\nendstream endobj`,
  ];

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

class LocalDatabase {
  constructor(userDataDir) {
    this.dbPath = path.join(userDataDir, 'holding-local-db.json');
    this.filesDir = path.join(userDataDir, 'local-files');
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.mkdirSync(this.filesDir, { recursive: true });
    this.data = this.loadOrInit();
  }

  loadOrInit() {
    if (fs.existsSync(this.dbPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
        if (parsed && Array.isArray(parsed.organizations) && Array.isArray(parsed.users)) {
          return this.normalizeData(parsed);
        }
      } catch {
        // corrompido: recria abaixo
      }
    }
    const fresh = this.createInitialState();
    this.saveData(fresh);
    return fresh;
  }

  normalizeData(parsed) {
    const base = this.createInitialState();
    return {
      ...base,
      ...parsed,
      wamir: { ...base.wamir, ...(parsed.wamir || {}) },
      rei: { ...base.rei, ...(parsed.rei || {}) },
    };
  }

  createInitialState() {
    const wamirId = 'org-wamir-local';
    const reiId = 'org-rei-local';

    const organizations = [
      { id: wamirId, code: 'WAMIR', name: 'Wamir International School', nuit: '400100201' },
      { id: reiId, code: 'REI_SEGURANCA', name: 'Rei Segurança Privada, Lda', nuit: '400100202' },
    ];

    const users = [
      {
        id: 'user-super-admin',
        name: 'Administrador Holding',
        email: 'jossuemohamad@gmail.com',
        passwordHash: hashPassword('Joswil@8464'),
        isHoldingAdmin: true,
        twoFactorEnabled: false,
        active: true,
        createdAt: new Date().toISOString(),
        roles: [
          { id: 'role-sa-wamir', organizationId: wamirId, roleCode: 'DIRECTOR_EXECUTIVO', branchId: null, permissions: null },
          { id: 'role-sa-rei', organizationId: reiId, roleCode: 'DIRECTOR_EXECUTIVO', branchId: null, permissions: null },
        ],
      },
      {
        id: 'user-wamir-admin',
        name: 'Administração Wamir',
        email: 'admin@wamir.mz',
        passwordHash: hashPassword('Wamir@2026!'),
        isHoldingAdmin: false,
        twoFactorEnabled: false,
        active: true,
        createdAt: new Date().toISOString(),
        roles: [
          { id: 'role-wamir-admin', organizationId: wamirId, roleCode: 'ADMIN_ESCOLA', branchId: null, permissions: null },
        ],
      },
      {
        id: 'user-rei-admin',
        name: 'Direcção Rei Segurança',
        email: 'admin@reiseguranca.mz',
        passwordHash: hashPassword('Rei@2026!'),
        isHoldingAdmin: false,
        twoFactorEnabled: false,
        active: true,
        createdAt: new Date().toISOString(),
        roles: [
          { id: 'role-rei-admin', organizationId: reiId, roleCode: 'DIRECTOR_EXECUTIVO', branchId: null, permissions: null },
        ],
      },
    ];

    return {
      organizations,
      users,
      alerts: [],
      auditLogs: [],
      errorLogs: [],
      storedFiles: [],
      lastActiveUserId: null,
      syncQueue: [],
      wamir: {
        courses: [],
        classes: [],
        students: [],
        tuitions: [],
        cashRegisters: [],
        transactions: [],
        attendances: [],
        trainers: [],
        inventory: [],
        materialAssignments: [],
        studentExtras: [],
        settings: {
          defaultFinePercent: '10.00',
          alertDaysBeforeDue: 5,
          fineDaysAfterDue: 5,
          customStaffRoles: ['Secretaria', 'Contabilista', 'Segurança', 'Limpeza'],
          tuitionCategories: ['Propina Mensal', 'Taxa de Inscrição', 'Estágio', 'Certificado', 'Material Didático'],
        },
      },
      rei: {
        branches: [],
        employees: [],
        clients: [],
        contracts: [],
        posts: [],
        attendances: [],
        supervisions: [],
        incidents: [],
        assets: [],
        tenders: [],
        invoices: [],
        payrolls: [],
        trainings: [],
        documents: [],
      },
    };
  }

  saveData(obj) {
    const target = obj || this.data;
    const tmp = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmp, this.dbPath);
  }

  save() {
    this.saveData(this.data);
  }

  enqueueSync(method, apiPath, body, orgCode) {
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) return;
    if (apiPath.startsWith('/auth/') || apiPath.startsWith('/storage/') || apiPath.startsWith('/system/')) {
      return;
    }
    this.data.syncQueue.push({
      id: uuid(),
      method,
      path: apiPath,
      body,
      orgCode: orgCode || null,
      createdAt: new Date().toISOString(),
    });
    this.save();
  }

  // Espelha respostas GET da nuvem para manter o banco local sempre actualizado
  mirrorRemoteGet(apiPath, orgCode, payload) {
    try {
      const cleanPath = apiPath.split('?')[0];
      if (!payload) return;
      if (cleanPath === '/wamir/courses' && Array.isArray(payload)) {
        this.data.wamir.courses = payload;
        this.save();
      } else if (cleanPath === '/wamir/classes' && Array.isArray(payload)) {
        this.data.wamir.classes = payload;
        this.save();
      } else if (cleanPath === '/wamir/students' && Array.isArray(payload)) {
        this.data.wamir.students = payload;
        this.save();
      } else if (cleanPath === '/wamir/tuition' && Array.isArray(payload)) {
        this.data.wamir.tuitions = payload;
        this.save();
      } else if (cleanPath === '/wamir/treasury/transactions' && Array.isArray(payload)) {
        this.data.wamir.transactions = payload;
        this.save();
      } else if (cleanPath === '/wamir/ops/trainers' && Array.isArray(payload)) {
        this.data.wamir.trainers = payload;
        this.save();
      } else if (cleanPath === '/wamir/ops/inventory' && Array.isArray(payload)) {
        this.data.wamir.inventory = payload;
        this.save();
      } else if (cleanPath === '/rei/branches' && Array.isArray(payload)) {
        this.data.rei.branches = payload;
        this.save();
      } else if (cleanPath === '/rei/hr/employees' && Array.isArray(payload)) {
        this.data.rei.employees = payload;
        this.save();
      } else if (cleanPath === '/rei/clients' && Array.isArray(payload)) {
        this.data.rei.clients = payload;
        this.save();
      } else if (cleanPath === '/rei/contracts' && Array.isArray(payload)) {
        this.data.rei.contracts = payload;
        this.save();
      } else if (cleanPath === '/rei/operations/posts' && Array.isArray(payload)) {
        this.data.rei.posts = payload;
        this.save();
      } else if (cleanPath === '/rei/finance/invoices' && Array.isArray(payload)) {
        this.data.rei.invoices = payload;
        this.save();
      } else if (cleanPath === '/rei/payroll' && Array.isArray(payload)) {
        this.data.rei.payrolls = payload;
        this.save();
      } else if (cleanPath === '/rei/assets' && Array.isArray(payload)) {
        this.data.rei.assets = payload;
        this.save();
      } else if (cleanPath === '/rei/tenders' && Array.isArray(payload)) {
        this.data.rei.tenders = payload;
        this.save();
      } else if (cleanPath === '/rei/operations/incidents' && Array.isArray(payload)) {
        this.data.rei.incidents = payload;
        this.save();
      } else if (cleanPath === '/rei/operations/supervisions' && Array.isArray(payload)) {
        this.data.rei.supervisions = payload;
        this.save();
      } else if (cleanPath === '/rei/operations/attendances' && Array.isArray(payload)) {
        this.data.rei.attendances = payload;
        this.save();
      } else if (cleanPath === '/rei/hr/trainings' && Array.isArray(payload)) {
        this.data.rei.trainings = payload;
        this.save();
      } else if (cleanPath === '/rei/documents' && Array.isArray(payload)) {
        this.data.rei.documents = payload;
        this.save();
      } else if (cleanPath === '/auth/me' && payload && payload.id) {
        this.data.lastActiveUserId = payload.id;
        const idx = this.data.users.findIndex((u) => u.email === String(payload.email || '').toLowerCase());
        if (idx >= 0) {
          this.data.users[idx].id = payload.id;
        }
        this.save();
      }
    } catch {
      // ignora erro de espelhamento
    }
  }

  // Sincroniza fila local para o servidor remoto quando a internet volta
  async flushSyncQueue(forwardFn) {
    if (!this.data.syncQueue.length) return { synced: 0 };
    const remaining = [];
    let synced = 0;

    for (let i = 0; i < this.data.syncQueue.length; i++) {
      const item = this.data.syncQueue[i];
      try {
        const res = await forwardFn(item);
        if (res.ok) {
          synced += 1;
        } else if (res.status >= 400 && res.status < 500 && res.status !== 401) {
          // erro de negócio no servidor: descarta para não travar fila
        } else {
          remaining.push(...this.data.syncQueue.slice(i));
          break;
        }
      } catch {
        remaining.push(...this.data.syncQueue.slice(i));
        break;
      }
    }

    this.data.syncQueue = remaining;
    this.save();
    return { synced };
  }

  buildSession(user, orgCode) {
    const orgs = this.data.organizations;
    const activeOrg =
      orgs.find((o) => o.code === orgCode) ||
      orgs.find((o) => user.roles.some((r) => r.organizationId === o.id)) ||
      orgs[0];

    const availableOrganizations = user.isHoldingAdmin
      ? orgs
      : orgs.filter((o) => user.roles.some((r) => r.organizationId === o.id));

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      isHoldingAdmin: user.isHoldingAdmin,
      twoFactorEnabled: user.twoFactorEnabled,
      activeOrganization: activeOrg,
      availableOrganizations,
      roles: user.roles
        .filter((r) => r.organizationId === activeOrg.id)
        .map((r) => ({
          organizationId: r.organizationId,
          roleCode: r.roleCode,
          branchId: r.branchId || null,
          permissions: r.permissions || null,
        })),
    };
  }

  parseCookieUser(req) {
    const cookieHeader = req.headers.cookie || '';
    const match = cookieHeader.match(/holding_local_uid=([^;]+)/);
    const uid = match ? decodeURIComponent(match[1]) : null;
    if (uid) {
      return this.data.users.find((u) => u.id === uid && u.active) || null;
    }
    if (
      (cookieHeader.includes('accessToken=') || cookieHeader.includes('refreshToken=')) &&
      this.data.lastActiveUserId
    ) {
      return this.data.users.find((u) => u.id === this.data.lastActiveUserId && u.active) || null;
    }
    return null;
  }

  resolveOrgCode(req, user) {
    const hdr = String(req.headers['x-organization-id'] || '').toUpperCase();
    if (hdr === 'WAMIR' || hdr === 'REI_SEGURANCA') return hdr;
    if (user && user.roles && user.roles[0]) {
      const org = this.data.organizations.find((o) => o.id === user.roles[0].organizationId);
      if (org) return org.code;
    }
    return 'WAMIR';
  }

  sendJson(res, status, data, extraHeaders = {}) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Holding-Mode': 'offline-local',
      'X-Holding-Pending-Sync': String(this.data.syncQueue.length),
      ...extraHeaders,
    });
    res.end(JSON.stringify(data));
  }

  sendPdf(res, filename, title, lines) {
    const buf = buildMinimalPdf(title, lines);
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Content-Length': buf.length,
      'X-Holding-Mode': 'offline-local',
      'X-Holding-Pending-Sync': String(this.data.syncQueue.length),
    });
    res.end(buf);
  }

  async readRawBody(req) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async handleRequest(req, res) {
    const urlObj = new URL(req.url, 'http://127.0.0.1');
    const apiPath = urlObj.pathname.replace(/^\/api/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();
    const query = urlObj.searchParams;

    // 1. Health
    if (apiPath === '/health' && method === 'GET') {
      return this.sendJson(res, 200, { status: 'ok', mode: 'local-db', timestamp: new Date().toISOString() });
    }

    // 2. Auth
    if (apiPath === '/auth/login' && method === 'POST') {
      const raw = await this.readRawBody(req);
      const body = JSON.parse(raw.toString('utf8') || '{}');
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      const orgCode = body.organizationCode;

      const user = this.data.users.find((u) => u.email === email && u.active);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return this.sendJson(res, 401, { message: 'Credenciais inválidas ou conta desactivada.' });
      }
      if (orgCode && !user.isHoldingAdmin) {
        const org = this.data.organizations.find((o) => o.code === orgCode);
        if (!org || !user.roles.some((r) => r.organizationId === org.id)) {
          return this.sendJson(res, 401, {
            message: `Estas credenciais não pertencem à instituição ${org ? org.name : orgCode}.`,
          });
        }
      }
      this.data.lastActiveUserId = user.id;
      this.save();
      const session = this.buildSession(user, orgCode);
      return this.sendJson(
        res,
        200,
        { requiresTwoFactor: false, session },
        { 'Set-Cookie': `holding_local_uid=${encodeURIComponent(user.id)}; Path=/; HttpOnly; SameSite=Lax` },
      );
    }

    if (apiPath === '/auth/logout' && method === 'POST') {
      this.data.lastActiveUserId = null;
      this.save();
      return this.sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': 'holding_local_uid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' },
      );
    }

    const user = this.parseCookieUser(req);
    const orgCode = this.resolveOrgCode(req, user);

    if ((apiPath === '/auth/me' || apiPath === '/auth/refresh') && (method === 'GET' || method === 'POST')) {
      if (!user) return this.sendJson(res, 401, { message: 'Sessão expirada.' });
      const session = this.buildSession(user, orgCode);
      return this.sendJson(res, 200, apiPath === '/auth/refresh' ? { session } : session);
    }

    // 3. Storage upload / download em disco local
    if (apiPath.startsWith('/storage/upload') && method === 'POST') {
      const raw = await this.readRawBody(req);
      const id = uuid();
      const folder = (query.get('folder') || 'geral').replace(/[^a-zA-Z0-9_-]/g, '');
      const key = `${orgCode}/${folder}/${id}.bin`;
      const target = path.join(this.filesDir, key);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, raw);
      const org = this.data.organizations.find((o) => o.code === orgCode);
      this.data.storedFiles.unshift({
        id,
        organizationId: org ? org.id : orgCode,
        key,
        folder,
        size: raw.length,
        createdAt: new Date().toISOString(),
      });
      this.save();
      return this.sendJson(res, 201, { key, url: `/api/storage/files/${key}` });
    }

    if (apiPath.startsWith('/storage/files/') && method === 'GET') {
      const key = decodeURIComponent(apiPath.replace('/storage/files/', ''));
      const full = path.join(this.filesDir, key);
      if (!fs.existsSync(full)) return this.sendJson(res, 404, { message: 'Ficheiro não encontrado.' });
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      return fs.createReadStream(full).pipe(res);
    }

    // 4. Alerts
    if (apiPath === '/alerts' && method === 'GET') {
      return this.sendJson(res, 200, this.data.alerts.filter((a) => !a.isResolved && a.organizationCode === orgCode));
    }
    if (apiPath === '/alerts/check' && method === 'POST') {
      return this.sendJson(res, 200, []);
    }

    // 5. System Health / Users / Errors / Backup
    if (apiPath === '/system/health' && method === 'GET') {
      return this.sendJson(res, 200, {
        checkedAt: new Date().toISOString(),
        apiStatus: 'ONLINE',
        dbStatus: 'ONLINE',
        dbLatencyMs: 1,
        uptimeSeconds: Math.round(process.uptime()),
        memoryUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        memoryTotalMb: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
        users: {
          total: this.data.users.length,
          active: this.data.users.filter((u) => u.active).length,
          suspended: this.data.users.filter((u) => !u.active).length,
          with2FA: 0,
        },
        errors: {
          openCount: this.data.errorLogs.filter((e) => !e.resolved).length,
          last24h: this.data.errorLogs.length,
        },
        wamir: {
          usersCount: this.data.users.filter((u) => u.roles.some((r) => r.organizationId === 'org-wamir-local')).length,
          activeStudents: this.data.wamir.students.length,
          openCashRegisters: this.data.wamir.cashRegisters.filter((c) => c.status === 'OPEN').length,
          totalTransactions: this.data.wamir.transactions.length,
        },
        rei: {
          usersCount: this.data.users.filter((u) => u.roles.some((r) => r.organizationId === 'org-rei-local')).length,
          activeEmployees: this.data.rei.employees.length,
          activeContracts: this.data.rei.contracts.length,
          activePosts: this.data.rei.posts.length,
          branches: this.data.rei.branches.length,
        },
        recentAuditLogs: this.data.auditLogs.slice(0, 40),
      });
    }

    if (apiPath === '/system/errors' && method === 'GET') {
      return this.sendJson(res, 200, this.data.errorLogs);
    }
    if (apiPath === '/system/errors/report' && method === 'POST') {
      const body = JSON.parse((await this.readRawBody(req)).toString('utf8') || '{}');
      const entry = {
        id: uuid(),
        source: 'FRONTEND',
        organizationCode: orgCode,
        userEmail: user ? user.email : null,
        method: 'UI',
        path: body.path || '/',
        statusCode: body.statusCode || 0,
        message: body.message || 'Erro',
        stackTrace: body.stackTrace || null,
        resolved: false,
        createdAt: new Date().toISOString(),
      };
      this.data.errorLogs.unshift(entry);
      this.save();
      return this.sendJson(res, 201, entry);
    }
    if (apiPath === '/system/backup' && method === 'GET') {
      const targetOrg = query.get('organizationCode');
      const payload = {
        metadata: { exportedAt: new Date().toISOString(), scope: targetOrg || 'LOCAL_COMPLETO' },
        wamir: !targetOrg || targetOrg === 'WAMIR' ? this.data.wamir : undefined,
        reiSeguranca: !targetOrg || targetOrg === 'REI_SEGURANCA' ? this.data.rei : undefined,
      };
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="backup-local-${new Date().toISOString().slice(0, 10)}.json"`,
      });
      return res.end(JSON.stringify(payload, null, 2));
    }

    if (apiPath === '/users/all' && method === 'GET') {
      const filterOrg = query.get('organizationCode');
      const rows = [];
      for (const u of this.data.users) {
        for (const r of u.roles) {
          const org = this.data.organizations.find((o) => o.id === r.organizationId);
          if (!org || (filterOrg && org.code !== filterOrg)) continue;
          rows.push({
            id: u.id,
            membershipId: r.id,
            name: u.name,
            email: u.email,
            isHoldingAdmin: u.isHoldingAdmin,
            twoFactorEnabled: u.twoFactorEnabled,
            active: u.active,
            roleCode: r.roleCode,
            branchId: r.branchId,
            branchLabel: null,
            permissions: r.permissions || null,
            organizationId: org.id,
            organizationCode: org.code,
            organizationName: org.name,
            createdAt: u.createdAt,
          });
        }
      }
      return this.sendJson(res, 200, rows);
    }

    if (apiPath === '/users/branches' && method === 'GET') {
      return this.sendJson(res, 200, this.data.rei.branches);
    }

    if (apiPath === '/users' && method === 'POST') {
      const body = JSON.parse((await this.readRawBody(req)).toString('utf8') || '{}');
      const email = String(body.email || '').toLowerCase().trim();
      if (this.data.users.some((u) => u.email === email)) {
        return this.sendJson(res, 409, { message: 'Já existe um utilizador com este e-mail.' });
      }
      const targetOrg =
        this.data.organizations.find((o) => o.code === body.organizationCode) ||
        this.data.organizations[0];
      const newUser = {
        id: uuid(),
        name: String(body.name || '').trim(),
        email,
        passwordHash: hashPassword(String(body.password || 'Holding@2026')),
        isHoldingAdmin: false,
        twoFactorEnabled: false,
        active: true,
        createdAt: new Date().toISOString(),
        roles: [
          {
            id: uuid(),
            organizationId: targetOrg.id,
            roleCode: String(body.roleCode || 'TESOURARIA').toUpperCase(),
            branchId: body.branchId || null,
            permissions: Array.isArray(body.permissions) ? body.permissions : null,
          },
        ],
      };
      this.data.users.push(newUser);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, newUser);
    }

    // 6. WAMIR MODULE (Local-First)
    if (apiPath.startsWith('/wamir')) {
      return this.handleWamir(method, apiPath, query, req, res, orgCode);
    }

    // 7. REI SEGURANÇA MODULE (Local-First)
    if (apiPath.startsWith('/rei')) {
      return this.handleRei(method, apiPath, query, req, res, orgCode);
    }

    return this.sendJson(res, 200, []);
  }

  async handleWamir(method, apiPath, query, req, res, orgCode) {
    const w = this.data.wamir;
    const body =
      method === 'POST' || method === 'PATCH' || method === 'PUT'
        ? JSON.parse((await this.readRawBody(req)).toString('utf8') || '{}')
        : null;

    if (apiPath === '/wamir/dashboard' && method === 'GET') {
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN') || null;
      const rev = w.transactions
        .filter((t) => t.type === 'INCOME')
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      const exp = w.transactions
        .filter((t) => t.type === 'EXPENSE')
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      const overdue = w.tuitions.filter((t) => t.status === 'OVERDUE');
      const paidCount = w.tuitions.filter((t) => t.status === 'PAID').length;
      const paidRate = w.tuitions.length ? Math.round((paidCount / w.tuitions.length) * 100) : 0;

      return this.sendJson(res, 200, {
        generatedAt: new Date().toISOString(),
        period: query.get('period') || 'month',
        cashRegister: {
          status: openCash ? 'OPEN' : 'CLOSED',
          openedAt: openCash ? openCash.openedAt : null,
          openingBalance: openCash ? openCash.openingBalance : '0.00',
          currentBalance: openCash ? openCash.currentBalance || openCash.openingBalance : '0.00',
          todayIncome: rev.toFixed(2),
          todayExpense: exp.toFixed(2),
        },
        kpis: {
          periodRevenue: rev.toFixed(2),
          periodExpense: exp.toFixed(2),
          revenueChangePct: 0,
          activeStudents: w.students.length,
          totalStudents: w.students.length,
          totalCourses: w.courses.length,
          totalClasses: w.classes.length,
          paidRatePct: paidRate,
          overdueCount: overdue.length,
          overdueAmount: overdue.reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2),
          attendanceRatePct: 100,
          highAbsenceCount: 0,
          lowStockCount: w.inventory.filter((i) => i.stockQty <= i.minStock).length,
        },
        sparklines: {
          revenue: [0, rev],
          expense: [0, exp],
          overdue: [0, overdue.length],
          netCash: [0, Math.max(rev - exp, 0)],
        },
        monthlySeries: [
          {
            month: new Date().toISOString().slice(0, 7),
            income: rev,
            expense: exp,
            tuitionPaid: rev,
            tuitionExpected: rev,
            overdueCount: overdue.length,
          },
        ],
        revenueByCategory: [
          { category: 'Propinas', amount: rev },
          { category: 'Inscrições', amount: 0 },
          { category: 'Material Escolar', amount: 0 },
          { category: 'Outros Serviços', amount: 0 },
        ],
        overduePriority: [],
        recentTransactions: w.transactions.slice(0, 5),
        alerts: {
          lowStockItems: w.inventory.filter((i) => i.stockQty <= i.minStock).slice(0, 5),
          highAbsenceStudents: [],
        },
      });
    }

    // Courses
    if (apiPath === '/wamir/courses' && method === 'GET') {
      return this.sendJson(
        res,
        200,
        w.courses.map((c) => ({
          ...c,
          _count: { classes: w.classes.filter((cl) => cl.courseId === c.id).length },
        })),
      );
    }
    if (apiPath === '/wamir/courses' && method === 'POST') {
      const course = {
        id: uuid(),
        name: body.name,
        monthlyTuitionFee: Number(body.monthlyTuitionFee || 0).toFixed(2),
        durationMonths: body.durationMonths || null,
        active: true,
      };
      w.courses.push(course);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, course);
    }
    if (apiPath.startsWith('/wamir/courses/') && method === 'PATCH') {
      const id = apiPath.split('/').pop();
      const idx = w.courses.findIndex((c) => c.id === id);
      if (idx >= 0) {
        w.courses[idx] = { ...w.courses[idx], ...body };
        this.save();
        this.enqueueSync(method, apiPath, body, orgCode);
        return this.sendJson(res, 200, w.courses[idx]);
      }
    }

    // Classes
    if (apiPath === '/wamir/classes' && method === 'GET') {
      const cid = query.get('courseId');
      const list = w.classes
        .filter((cl) => !cid || cl.courseId === cid)
        .map((cl) => ({
          ...cl,
          course: w.courses.find((c) => c.id === cl.courseId),
          _count: { students: w.students.filter((s) => s.classId === cl.id).length },
        }));
      return this.sendJson(res, 200, list);
    }
    if (apiPath === '/wamir/classes' && method === 'POST') {
      const course = w.courses.find((c) => c.id === body.courseId);
      const cls = {
        id: uuid(),
        courseId: body.courseId,
        name: body.name,
        shift: body.shift || null,
        academicYear: body.academicYear || new Date().getFullYear(),
        monthlyTuitionFee: Number(body.monthlyTuitionFee || course?.monthlyTuitionFee || 0).toFixed(2),
        course,
      };
      w.classes.push(cls);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, cls);
    }

    // Students
    if (apiPath === '/wamir/students' && method === 'GET') {
      const list = w.students.map((s) => {
        const cls = w.classes.find((c) => c.id === s.classId) || { id: s.classId, name: 'Turma', academicYear: 2026, monthlyTuitionFee: '0.00' };
        const course = w.courses.find((c) => c.id === cls.courseId);
        return { ...s, schoolClass: { ...cls, course } };
      });
      return this.sendJson(res, 200, list);
    }
    if (apiPath === '/wamir/students' && (method === 'POST') || apiPath === '/wamir/students/portal' && method === 'POST') {
      const isPortal = apiPath === '/wamir/students/portal';
      const isBankTransfer = body.paymentMethod === 'Transferência Bancária';
      const confirmedNow = !isPortal && !isBankTransfer && body.payEnrollmentNow !== false && body.payFirstTuitionNow !== false;
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN');
      if (confirmedNow && !openCash) {
        return this.sendJson(res, 400, {
          message: 'Não existe nenhum Caixa Diário aberto. Abra o caixa antes de registar movimentos financeiros.',
        });
      }
      const cls = w.classes.find((c) => c.id === body.classId);
      const course = cls ? w.courses.find((c) => c.id === cls.courseId) : null;
      const studentCode = `WAM-${String(w.students.length + 1).padStart(4, '0')}`;
      const student = {
        id: uuid(),
        studentCode,
        fullName: body.fullName,
        birthDate: body.birthDate,
        idDocumentType: body.idDocumentType || 'BI',
        idDocumentNumber: body.idDocumentNumber,
        idDocumentUrl: body.idDocumentUrl || '',
        photoUrl: body.photoUrl || '',
        phone: body.phone || null,
        province: body.province || null,
        city: body.city || null,
        neighborhood: body.neighborhood || null,
        email: body.email || null,
        academicLevel: body.academicLevel || 'Médio',
        guardianName: body.guardianName,
        guardianDocType: body.guardianDocType || 'BI',
        guardianDocNumber: body.guardianDocNumber || null,
        guardianPhone: body.guardianPhone,
        guardianEmail: body.guardianEmail || null,
        classId: body.classId,
        enrollmentSource: isPortal ? 'PORTAL' : 'INTERNAL',
        paymentMethod: body.paymentMethod || 'Numerário',
        enrollmentFeePaid: confirmedNow,
        activationConfirmedAt: confirmedNow ? new Date().toISOString() : null,
        discountPercent: String(body.discountPercent || 0),
        discountReason: body.discountReason || null,
        status: confirmedNow ? 'ACTIVE' : 'INACTIVE',
        createdAt: new Date().toISOString(),
        schoolClass: cls ? { ...cls, course } : null,
      };
      w.students.unshift(student);

      if (confirmedNow && openCash) {
        const monthlyFee = Number(cls?.monthlyTuitionFee || course?.monthlyTuitionFee || 0);
        const enrollTx = {
          id: uuid(),
          cashRegisterId: openCash.id,
          studentId: student.id,
          type: 'INCOME',
          category: 'INSCRICAO',
          amount: '250.00',
          paymentMethod: body.paymentMethod || 'Numerário',
          description: `Taxa de inscrição — ${student.fullName} (${studentCode})`,
          receiptNumber: `REC-WAM-${String(w.transactions.length + 1).padStart(5, '0')}`,
          createdAt: new Date().toISOString(),
          student: { id: student.id, studentCode, fullName: student.fullName },
        };
        w.transactions.unshift(enrollTx);
        openCash.currentBalance = (Number(openCash.currentBalance || openCash.openingBalance) + 250).toFixed(2);

        if (monthlyFee > 0) {
          const refMonth = new Date().toISOString().slice(0, 7);
          const tuitionTx = {
            id: uuid(),
            cashRegisterId: openCash.id,
            studentId: student.id,
            type: 'INCOME',
            category: 'PROPINA',
            amount: monthlyFee.toFixed(2),
            paymentMethod: body.paymentMethod || 'Numerário',
            description: `1.ª Mensalidade (${refMonth}) — ${student.fullName} (${studentCode})`,
            receiptNumber: `REC-WAM-${String(w.transactions.length + 1).padStart(5, '0')}`,
            createdAt: new Date().toISOString(),
            student: { id: student.id, studentCode, fullName: student.fullName },
          };
          w.transactions.unshift(tuitionTx);
          openCash.currentBalance = (Number(openCash.currentBalance || openCash.openingBalance) + monthlyFee).toFixed(2);
          w.tuitions.unshift({
            id: uuid(),
            studentId: student.id,
            referenceMonth: refMonth,
            amount: monthlyFee.toFixed(2),
            discountAmount: '0.00',
            fineAmount: '0.00',
            paidAmount: monthlyFee.toFixed(2),
            dueDate: new Date().toISOString(),
            paidDate: new Date().toISOString(),
            status: 'PAID',
            student,
          });
        }
      }

      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, { student });
    }
    if (apiPath.match(/^\/wamir\/students\/[^/]+\/confirm-payment$/) && method === 'POST') {
      const studentId = apiPath.split('/')[3];
      const st = w.students.find((s) => s.id === studentId);
      if (!st) return this.sendJson(res, 404, { message: 'Aluno não encontrado.' });
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN');
      if (!openCash) return this.sendJson(res, 400, { message: 'Abra o Caixa Diário antes de confirmar pagamentos.' });
      st.status = 'ACTIVE';
      st.enrollmentFeePaid = true;
      st.activationConfirmedAt = new Date().toISOString();
      const cls = w.classes.find((c) => c.id === st.classId);
      const course = cls ? w.courses.find((c) => c.id === cls.courseId) : null;
      const monthlyFee = Number(cls?.monthlyTuitionFee || course?.monthlyTuitionFee || 0);
      const totalAmt = 250 + monthlyFee;
      const tx = {
        id: uuid(),
        cashRegisterId: openCash.id,
        studentId: st.id,
        type: 'INCOME',
        category: 'INSCRICAO',
        amount: totalAmt.toFixed(2),
        paymentMethod: body?.paymentMethod || st.paymentMethod || 'Transferência Bancária',
        description: `Confirmação Inscrição + Mensalidade — ${st.fullName} (${st.studentCode})`,
        receiptNumber: `REC-WAM-${String(w.transactions.length + 1).padStart(5, '0')}`,
        createdAt: new Date().toISOString(),
        student: { id: st.id, studentCode: st.studentCode, fullName: st.fullName },
      };
      w.transactions.unshift(tx);
      openCash.currentBalance = (Number(openCash.currentBalance || openCash.openingBalance) + totalAmt).toFixed(2);
      this.save();
      this.enqueueSync(method, apiPath, body || {}, orgCode);
      return this.sendJson(res, 200, { student: st, transaction: tx });
    }
    if (apiPath === '/wamir/students/cards/batch' && method === 'GET') {
      const fname = buildDocumentFilename(['Crachas-10-Por-Pagina-A4', new Date().toISOString().slice(0, 10)]);
      return this.sendPdf(res, fname, 'Wamir International School — Crachas A4 (10 por folha)', w.students.slice(0, 10).map((s) => `${s.studentCode} - ${s.fullName}`));
    }
    if (apiPath.match(/^\/wamir\/students\/[^/]+\/card$/) && method === 'GET') {
      const studentId = apiPath.split('/')[3];
      const st = w.students.find((s) => s.id === studentId);
      const fname = buildDocumentFilename(['Cartao-Estudante', st?.fullName || 'Aluno', st?.studentCode || null]);
      return this.sendPdf(res, fname, 'Wamir International School — Cartao de Estudante', [
        `Codigo: ${st ? st.studentCode : '-'}`,
        `Aluno: ${st ? st.fullName : '-'}`,
        `Encarregado: ${st ? st.guardianName : '-'}`,
        `Data de Emissao: ${new Date().toLocaleDateString('pt-PT')}`,
      ]);
    }
    if (apiPath.match(/^\/wamir\/students\/[^/]+\/document$/) && method === 'GET') {
      const studentId = apiPath.split('/')[3];
      const docType = (query.get('type') || 'FREQUENCY').toUpperCase();
      const st = w.students.find((s) => s.id === studentId);
      const slug =
        docType === 'CERTIFICATE'
          ? 'Certificado-Conclusao'
          : docType === 'INTERNSHIP'
            ? 'Declaracao-Estagio'
            : 'Declaracao-Frequencia';
      const titleLabel =
        docType === 'CERTIFICATE'
          ? 'Certificado de Conclusao'
          : docType === 'INTERNSHIP'
            ? 'Declaracao de Estagio'
            : 'Declaracao de Frequencia';
      const fname = buildDocumentFilename([slug, st?.fullName || 'Aluno', st?.studentCode || null]);
      return this.sendPdf(res, fname, `Wamir International School — ${titleLabel}`, [
        `Documento: ${titleLabel}`,
        `Estudante: ${st ? st.fullName : '-'} (${st ? st.studentCode : '-'})`,
        `Encarregado: ${st ? st.guardianName : '-'}`,
        `Data de Emissao: ${new Date().toLocaleDateString('pt-PT')}`,
      ]);
    }
    if (apiPath.match(/^\/wamir\/students\/[^/]+$/) && method === 'GET') {
      const id = apiPath.split('/').pop();
      const st = w.students.find((s) => s.id === id);
      if (!st) return this.sendJson(res, 404, { message: 'Aluno não encontrado.' });
      return this.sendJson(res, 200, {
        ...st,
        tuitions: w.tuitions.filter((t) => t.studentId === st.id),
        transactions: w.transactions.filter((tx) => tx.studentId === st.id),
      });
    }

    // Cash register & Treasury
    if (apiPath === '/wamir/treasury/cash-register/current' && method === 'GET') {
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN') || null;
      return this.sendJson(res, 200, { current: openCash, history: w.cashRegisters.slice(0, 10) });
    }
    if (apiPath === '/wamir/treasury/cash-register/open' && method === 'POST') {
      if (w.cashRegisters.some((c) => c.status === 'OPEN')) {
        return this.sendJson(res, 400, { message: 'Já existe um Caixa Diário aberto.' });
      }
      const reg = {
        id: uuid(),
        openedAt: new Date().toISOString(),
        closedAt: null,
        openingBalance: Number(body.openingBalance || 0).toFixed(2),
        currentBalance: Number(body.openingBalance || 0).toFixed(2),
        closingBalance: null,
        status: 'OPEN',
        transactions: [],
      };
      w.cashRegisters.unshift(reg);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, reg);
    }
    if (apiPath === '/wamir/treasury/cash-register/close' && method === 'POST') {
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN');
      if (!openCash) return this.sendJson(res, 400, { message: 'Nenhum caixa aberto.' });
      openCash.status = 'CLOSED';
      openCash.closedAt = new Date().toISOString();
      openCash.closingBalance = openCash.currentBalance || openCash.openingBalance;
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 200, openCash);
    }
    if (apiPath === '/wamir/treasury/transactions' && method === 'GET') {
      return this.sendJson(res, 200, w.transactions);
    }
    if (apiPath === '/wamir/treasury/transactions' && method === 'POST') {
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN');
      if (!openCash) {
        return this.sendJson(res, 400, { message: 'Abra o Caixa Diário antes de registar movimentos.' });
      }
      const amt = Number(body.amount || 0);
      const tx = {
        id: uuid(),
        cashRegisterId: openCash.id,
        studentId: body.studentId || null,
        type: body.type,
        category: body.category,
        amount: amt.toFixed(2),
        paymentMethod: body.paymentMethod || 'Numerário',
        description: body.description,
        receiptNumber: `REC-WAM-${String(w.transactions.length + 1).padStart(5, '0')}`,
        createdAt: new Date().toISOString(),
      };
      w.transactions.unshift(tx);
      const cur = Number(openCash.currentBalance || openCash.openingBalance);
      openCash.currentBalance = (body.type === 'INCOME' ? cur + amt : cur - amt).toFixed(2);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, tx);
    }
    if (apiPath.match(/^\/wamir\/treasury\/transactions\/[^/]+\/receipt$/) && method === 'GET') {
      const txId = apiPath.split('/')[4];
      const tx = w.transactions.find((t) => t.id === txId);
      const st = tx?.studentId ? w.students.find((s) => s.id === tx.studentId) : null;
      const fname = buildDocumentFilename([
        'Recibo',
        tx?.receiptNumber || 'Pagamento',
        st?.fullName || tx?.student?.fullName || tx?.category || 'Tesouraria',
        st?.studentCode || tx?.student?.studentCode || null,
      ]);
      return this.sendPdf(res, fname, `Wamir International School — Recibo ${tx?.receiptNumber || ''}`, [
        `Recibo N.: ${tx?.receiptNumber || '-'}`,
        `Data: ${tx?.createdAt ? new Date(tx.createdAt).toLocaleDateString('pt-PT') : new Date().toLocaleDateString('pt-PT')}`,
        `Categoria: ${tx?.category || '-'}`,
        `Aluno: ${st ? `${st.fullName} (${st.studentCode})` : tx?.student?.fullName || 'Movimento Geral'}`,
        st?.guardianName ? `Encarregado: ${st.guardianName}` : `Metodo: ${tx?.paymentMethod || 'Numerario'}`,
        `Descricao: ${tx?.description || '-'}`,
        `Valor Total: ${tx?.amount || '0.00'} MT`,
      ]);
    }
    if (apiPath.match(/^\/wamir\/tuition\/[^/]+\/invoice$/) && method === 'GET') {
      const tid = apiPath.split('/')[3];
      const tuition = w.tuitions.find((t) => t.id === tid);
      const st = tuition ? w.students.find((s) => s.id === tuition.studentId) || tuition.student : null;
      const fname = buildDocumentFilename([
        'Fatura-Propina',
        tuition?.referenceMonth || new Date().toISOString().slice(0, 7),
        st?.fullName || 'Aluno',
        st?.studentCode || null,
      ]);
      return this.sendPdf(res, fname, 'Wamir International School — Fatura de Propina', [
        `Aluno: ${st ? `${st.fullName} (${st.studentCode})` : '-'}`,
        st?.guardianName ? `Encarregado: ${st.guardianName}` : 'Encarregado: -',
        `Mes de Referencia: ${tuition?.referenceMonth || '-'}`,
        `Valor da Propina: ${tuition?.amount || '0.00'} MT`,
        `Valor Pago: ${tuition?.paidAmount || '0.00'} MT`,
        `Estado: ${tuition?.status || '-'}`,
      ]);
    }
    if (apiPath.startsWith('/wamir/treasury/reports/') && method === 'GET') {
      const reportType = apiPath.split('/').pop();
      const today = new Date().toISOString().slice(0, 10);
      const slugMap = {
        daily: ['Fecho-de-Caixa-Diario', query.get('date') || today],
        monthly: ['Relatorio-Tesouraria-Mensal', query.get('month') || today.slice(0, 7)],
        annual: ['Relatorio-Tesouraria-Anual', query.get('year') || today.slice(0, 4)],
        'by-category': ['Relatorio-Por-Categoria', query.get('year') || today.slice(0, 4)],
        'by-class': ['Relatorio-Propinas-Por-Turma', query.get('year') || today.slice(0, 4)],
      };
      const fname = buildDocumentFilename(slugMap[reportType] || ['Relatorio-Tesouraria-Wamir', today]);
      return this.sendPdf(res, fname, `Wamir International School — ${fname.replace(/\.pdf$/, '').replace(/-/g, ' ')}`, [
        `Relatorio: ${fname.replace(/\.pdf$/, '').replace(/-/g, ' ')}`,
        `Total de Movimentos Registados: ${w.transactions.length}`,
        `Data de Emissao: ${new Date().toLocaleDateString('pt-PT')}`,
      ]);
    }

    // Tuition
    if (apiPath === '/wamir/tuition/settings' && method === 'GET') {
      return this.sendJson(res, 200, w.settings);
    }
    if (apiPath === '/wamir/tuition/settings' && method === 'PATCH') {
      w.settings = { ...w.settings, ...body };
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 200, w.settings);
    }
    if (apiPath === '/wamir/ops/inventory/assign' && method === 'GET') {
      return this.sendJson(res, 200, w.materialAssignments || []);
    }
    if (apiPath === '/wamir/ops/inventory/assign' && method === 'POST') {
      const item = w.inventory.find((i) => i.id === body.itemId);
      const st = w.students.find((s) => s.id === body.studentId);
      const qty = Number(body.quantity || 1);
      if (item) {
        item.stockQty = Math.max(0, Number(item.stockQty || 0) - qty);
      }
      const rec = {
        id: uuid(),
        studentId: body.studentId,
        itemId: body.itemId,
        quantity: qty,
        notes: body.notes || null,
        assignedAt: new Date().toISOString(),
        student: st ? { id: st.id, studentCode: st.studentCode, fullName: st.fullName } : null,
        item: item ? { id: item.id, sku: item.sku, name: item.name, category: item.category } : null,
      };
      w.materialAssignments.unshift(rec);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, rec);
    }
    if (apiPath.match(/^\/wamir\/students\/[^/]+\/extras$/) && method === 'GET') {
      const sid = apiPath.split('/')[3];
      return this.sendJson(res, 200, (w.studentExtras || []).filter((e) => e.studentId === sid));
    }
    if (apiPath.match(/^\/wamir\/students\/[^/]+\/extras$/) && method === 'POST') {
      const sid = apiPath.split('/')[3];
      const rec = { id: uuid(), studentId: sid, ...body, recordedAt: new Date().toISOString() };
      w.studentExtras.unshift(rec);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, rec);
    }
    if (apiPath === '/wamir/tuition' && method === 'GET') {
      return this.sendJson(res, 200, w.tuitions);
    }
    if (apiPath === '/wamir/tuition/generate' && method === 'POST') {
      let created = 0;
      for (const st of w.students) {
        const exists = w.tuitions.some(
          (t) => t.studentId === st.id && t.referenceMonth === body.referenceMonth,
        );
        if (!exists) {
          const cls = w.classes.find((c) => c.id === st.classId);
          w.tuitions.push({
            id: uuid(),
            studentId: st.id,
            referenceMonth: body.referenceMonth,
            amount: cls ? cls.monthlyTuitionFee : '1550.00',
            discountAmount: '0.00',
            fineAmount: '0.00',
            paidAmount: '0.00',
            dueDate: body.dueDate,
            paidDate: null,
            status: 'PENDING',
            student: st,
          });
          created += 1;
        }
      }
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, { created });
    }
    if (apiPath.match(/^\/wamir\/tuition\/[^/]+\/pay$/) && method === 'POST') {
      const tid = apiPath.split('/')[3];
      const openCash = w.cashRegisters.find((c) => c.status === 'OPEN');
      if (!openCash) {
        return this.sendJson(res, 400, { message: 'Abra o Caixa Diário antes de liquidar propinas.' });
      }
      const tuition = w.tuitions.find((t) => t.id === tid);
      if (!tuition) return this.sendJson(res, 404, { message: 'Propina não encontrada.' });
      const payAmt = Number(body.paidAmount || tuition.amount);
      tuition.paidAmount = (Number(tuition.paidAmount || 0) + payAmt).toFixed(2);
      if (Number(tuition.paidAmount) >= Number(tuition.amount)) {
        tuition.status = 'PAID';
        tuition.paidDate = new Date().toISOString();
      }
      const tx = {
        id: uuid(),
        cashRegisterId: openCash.id,
        studentId: tuition.studentId,
        type: 'INCOME',
        category: 'PROPINA',
        amount: payAmt.toFixed(2),
        paymentMethod: body.paymentMethod || 'Numerário',
        description: `Propina ${tuition.referenceMonth} — ${tuition.student?.fullName || ''}`,
        receiptNumber: `REC-WAM-${String(w.transactions.length + 1).padStart(5, '0')}`,
        createdAt: new Date().toISOString(),
      };
      w.transactions.unshift(tx);
      openCash.currentBalance = (Number(openCash.currentBalance || openCash.openingBalance) + payAmt).toFixed(2);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 200, { tuition, transaction: tx });
    }

    // Ops (Attendance, Trainers, Inventory)
    if (apiPath === '/wamir/ops/attendance' && method === 'GET') {
      return this.sendJson(res, 200, { records: w.attendances, absenceCounts: {} });
    }
    if (apiPath === '/wamir/ops/attendance/batch' && method === 'POST') {
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, { saved: (body.records || []).length });
    }
    if (apiPath === '/wamir/ops/trainers' && method === 'GET') {
      return this.sendJson(res, 200, w.trainers);
    }
    if (apiPath === '/wamir/ops/trainers' && method === 'POST') {
      const tr = {
        id: uuid(),
        trainerCode: `FRM-${String(w.trainers.length + 1).padStart(4, '0')}`,
        ...body,
        active: true,
      };
      w.trainers.push(tr);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, tr);
    }
    if (apiPath === '/wamir/ops/inventory' && method === 'GET') {
      return this.sendJson(res, 200, w.inventory);
    }
    if (apiPath === '/wamir/ops/inventory' && method === 'POST') {
      const item = {
        id: uuid(),
        sku: `MAT-${String(w.inventory.length + 1).padStart(4, '0')}`,
        ...body,
        active: true,
      };
      w.inventory.push(item);
      this.save();
      this.enqueueSync(method, apiPath, body, orgCode);
      return this.sendJson(res, 201, item);
    }

    return this.sendJson(res, 200, []);
  }

  async handleRei(method, apiPath, query, req, res, orgCode) {
    const r = this.data.rei;
    const body =
      method === 'POST' || method === 'PATCH' || method === 'PUT'
        ? JSON.parse((await this.readRawBody(req)).toString('utf8') || '{}')
        : null;

    if (apiPath === '/rei/dashboard' && method === 'GET') {
      return this.sendJson(res, 200, {
        generatedAt: new Date().toISOString(),
        period: query.get('period') || 'month',
        lockedBranchId: null,
        canViewFinancials: true,
        totalGuards: r.employees.filter((e) => e.roleHierarchy === 'VIGILANTE').length,
        totalEmployees: r.employees.length,
        biExpiringCount: 0,
        totalClients: r.clients.length,
        activeContracts: r.contracts.length,
        activePosts: r.posts.length,
        totalBranches: r.branches.length,
        monthlyRevenue: '0.00',
        monthlyExpense: '0.00',
        netProfit: '0.00',
        clientDebts: '0.00',
        pendingPayrolls: r.payrolls.filter((p) => p.status === 'PENDING').length,
        monthlyIncidents: r.incidents.length,
        tendersInPrep: r.tenders.length,
        expiringContracts: 0,
        todayAttendance: { present: 0, absent: 0, substituted: 0, total: 0 },
        sparklines: { revenue: [0, 0], expense: [0, 0], incidents: [0, r.incidents.length] },
        monthlySeries: [{ month: new Date().toISOString().slice(0, 7), revenue: 0, expense: 0, incidents: r.incidents.length }],
        contractsByType: [],
        topContracts: r.contracts.slice(0, 4),
        recentIncidents: r.incidents.slice(0, 4),
        branchCoverage: r.branches.map((b) => ({
          id: b.id,
          name: b.name,
          province: b.province,
          postsCount: r.posts.filter((p) => p.branchId === b.id).length,
          employeesCount: r.employees.filter((e) => e.branchId === b.id).length,
        })),
      });
    }

    const mapEndpoint = (prefix, storeKey, codePrefix, codeField) => {
      if (apiPath === prefix && method === 'GET') {
        this.sendJson(res, 200, r[storeKey]);
        return true;
      }
      if (apiPath === prefix && method === 'POST') {
        const item = {
          id: uuid(),
          ...(codeField ? { [codeField]: `${codePrefix}-${String(r[storeKey].length + 1).padStart(4, '0')}` } : {}),
          ...body,
          createdAt: new Date().toISOString(),
        };
        r[storeKey].unshift(item);
        this.save();
        this.enqueueSync(method, apiPath, body, orgCode);
        this.sendJson(res, 201, item);
        return true;
      }
      return false;
    };

    if (mapEndpoint('/rei/branches', 'branches', null, null)) return;
    if (mapEndpoint('/rei/hr/employees', 'employees', 'RS', 'employeeCode')) return;
    if (mapEndpoint('/rei/clients', 'clients', null, null)) return;
    if (mapEndpoint('/rei/contracts', 'contracts', 'CTR', 'referenceCode')) return;
    if (mapEndpoint('/rei/operations/posts', 'posts', null, null)) return;
    if (mapEndpoint('/rei/operations/attendance', 'attendances', null, null)) return;
    if (mapEndpoint('/rei/supervision', 'supervisions', null, null)) return;
    if (mapEndpoint('/rei/supervision/incidents', 'incidents', null, null)) return;
    if (mapEndpoint('/rei/assets', 'assets', null, null)) return;
    if (mapEndpoint('/rei/tenders', 'tenders', null, null)) return;
    if (mapEndpoint('/rei/finance/invoices', 'invoices', 'FAT', 'invoiceNumber')) return;
    if (mapEndpoint('/rei/payroll', 'payrolls', null, null)) return;
    if (mapEndpoint('/rei/training', 'trainings', null, null)) return;
    if (mapEndpoint('/rei/archive', 'documents', null, null)) return;

    if (apiPath.match(/^\/rei\/payroll\/[^/]+\/payslip$/) && method === 'GET') {
      const pid = apiPath.split('/')[3];
      const payroll = r.payrolls.find((p) => p.id === pid);
      const emp = payroll ? r.employees.find((e) => e.id === payroll.employeeId) || payroll.employee : null;
      const fname = buildDocumentFilename([
        'Recibo-Vencimento',
        emp?.fullName || 'Funcionario',
        emp?.employeeCode || null,
        payroll?.referenceMonth || new Date().toISOString().slice(0, 7),
      ]);
      return this.sendPdf(res, fname, 'Rei Seguranca Privada — Recibo de Vencimento', [
        `Funcionario: ${emp ? `${emp.fullName} (${emp.employeeCode || ''})` : '-'}`,
        `Mes de Referencia: ${payroll?.referenceMonth || '-'}`,
        `Vencimento Liquido: ${payroll?.netSalary || payroll?.baseSalary || '0.00'} MT`,
        `Data de Emissao: ${new Date().toLocaleDateString('pt-PT')}`,
      ]);
    }
    if (apiPath.startsWith('/rei/finance/reports/') && method === 'GET') {
      const reportType = apiPath.split('/').pop();
      const today = new Date().toISOString().slice(0, 10);
      const reiSlugMap = {
        cashflow: ['Relatorio-Fluxo-Caixa-Rei', today],
        debts: ['Relatorio-Dividas-Clientes-Rei', today],
        payroll: ['Relatorio-Folha-Salarial-Rei', today],
        profitability: ['Relatorio-Rentabilidade-Contratos-Rei', today],
        employees: ['Relatorio-Efectivos-Rei', today],
        incidents: ['Relatorio-Ocorrencias-Rei', today],
      };
      const fname = buildDocumentFilename(reiSlugMap[reportType] || ['Relatorio-Rei-Seguranca', today]);
      return this.sendPdf(res, fname, `Rei Seguranca Privada — ${fname.replace(/\.pdf$/, '').replace(/-/g, ' ')}`, [
        `Relatorio: ${fname.replace(/\.pdf$/, '').replace(/-/g, ' ')}`,
        `Data de Emissao: ${new Date().toLocaleDateString('pt-PT')}`,
      ]);
    }

    return this.sendJson(res, 200, []);
  }
}

module.exports = { LocalDatabase };
