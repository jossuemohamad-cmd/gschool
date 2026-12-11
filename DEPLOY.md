# Guia de Deploy & Configuração — Plataforma Holding

## 1. Variáveis de Ambiente (`backend/.env`)
Consulte [backend/.env.example](backend/.env.example):
- `DATABASE_URL`: String de ligação PostgreSQL 16/18 (`postgresql://USER:PASSWORD@HOST:5432/plataforma_holding?schema=public`)
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`: Segredos criptográficos fortes em produção
- `FRONTEND_URL`: URL do frontend para CORS com credenciais (`HttpOnly` cookies)
- `STORAGE_DRIVER`: `local` (desenvolvimento) ou `s3` (Cloudflare R2 / AWS S3 / MinIO)
- `PUPPETEER_EXECUTABLE_PATH`: Caminho para Chromium/Edge/Chrome caso não seja detectado automaticamente

## 2. Base de Dados e Seed Inicial
```bash
cd backend
npx prisma migrate deploy
npx prisma db seed
```
O seed inicial cria:
- Organizações: `WAMIR` (Wamir International School) e `REI_SEGURANCA` (Rei Segurança)
- Utilizador inicial: `director@holding.mz` (`Holding@2026!` — alterar imediatamente após o primeiro login e activar 2FA)

## 3. Execução em Produção
- **Backend:** `cd backend && npm run build && npm run start:prod`
- **Frontend:** `cd frontend && npm run build` (servir `frontend/dist/` via Nginx/CDN com proxy `/api` para o backend)

## 4. Backups Automáticos
Agendar `scripts/backup-postgres.sh` via cron diário (`0 2 * * *`) apontando para um bucket S3 isolado com política de retenção mínima de 30 dias.
