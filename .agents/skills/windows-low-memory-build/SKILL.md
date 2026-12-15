---
name: windows-low-memory-build
description: >-
  Use this skill when installing dependencies, building, typechecking, or running
  Jest/Prisma/Vite commands in this Windows workspace, or when connecting to
  Supabase PostgreSQL over IPv4.
---

# Windows Low-Memory Build & Supabase Pooler Runbook

## 1. Instalação de Dependências (`npm install`)
Evitar descargas pesadas do Chromium do Puppeteer e limitar concorrência de sockets:
- `$env:NODE_OPTIONS="--max-old-space-size=512"; $env:PUPPETEER_SKIP_DOWNLOAD="true"; npm --prefix <dir> install --maxsockets=1 --no-audit --no-fund`

## 2. Compilação & Testes (`tsc`, `jest`, `vite`, `prisma`)
Evitar processos aninhados (`npm` -> `nest` -> `tsc`) e limitar o `NewSpace` do V8:
- **Backend TypeScript:** `node --max-semi-space-size=8 --max-old-space-size=768 .\node_modules\typescript\bin\tsc -p tsconfig.build.json`
- **Backend Jest:** `node --max-semi-space-size=8 --max-old-space-size=768 .\node_modules\jest\bin\jest.js --runInBand`
- **Frontend Typecheck & Build:** `node --max-semi-space-size=8 --max-old-space-size=768 .\node_modules\typescript\bin\tsc --noEmit` seguido de `node --max-semi-space-size=8 --max-old-space-size=768 .\node_modules\vite\bin\vite.js build`
- **Prisma Validate:** `node --max-semi-space-size=8 --max-old-space-size=768 .\node_modules\prisma\build\index.js validate`

## 3. Ligação Supabase (IPv4)
- Se `db.<ref>.supabase.co:5432` falhar com `Can't reach database server` em redes IPv4, usar o **Session Pooler** na porta `5432` (ex.: `aws-1-eu-west-1.pooler.supabase.com:5432`) com utilizador `postgres.<ref>` e caracteres especiais da palavra-passe codificados em URL (`@` -> `%40`).

## 4. Vercel Serverless, Prisma & PDF Nativo
- **Password hashing:** Usar `bcryptjs` (JS puro) em vez de `bcrypt` nativo (bloqueado em builds serverless da Vercel).
- **Build de Produção (`backend/package.json`):** `vercel-build` executa `prisma generate && prisma migrate deploy && ts-node --transpile-only prisma/seed.ts && nest build`.
- **PDFs A4 em Serverless:** Como a Vercel não inclui Chromium, o fallback nativo PDF 1.4 (`backend/src/core/documents-export/pdf-fallback.ts`) embute os logótipos JPEG (`logos/*.jpg`). Garantir `"assets": ["**/*.jpg"]` em `backend/nest-cli.json` e validar `Test-Path .\dist\core\documents-export\logos\*.jpg` após `nest build`.
