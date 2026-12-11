import { useState } from 'react';
import type { FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch } from '../../lib/api';
import { useAuth } from './AuthContext';

interface TwoFactorModalProps {
  open: boolean;
  onClose: () => void;
}

export function TwoFactorModal({ open, onClose }: TwoFactorModalProps): JSX.Element {
  const { user, refreshSession } = useAuth();
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleStartSetup(): Promise<void> {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ secret: string; otpauthUrl: string }>('/auth/2fa/setup', {
        method: 'POST',
      });
      setSecret(res.secret);
      setOtpauthUrl(res.otpauthUrl);
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleEnable(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await apiFetch('/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      await refreshSession();
      setSecret(null);
      setOtpauthUrl(null);
      setCode('');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Segurança — Autenticação de Dois Factores (2FA)">
      {user?.twoFactorEnabled ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" strokeWidth={1.75} />
            <Badge variant="success">2FA Activo na sua Conta</Badge>
          </div>
          <p className="text-sm text-slate-600">
            A sua conta já está protegida com verificação TOTP de 6 dígitos no início de sessão.
          </p>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>Fechar</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {errorMsg ? (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}

          {!secret ? (
            <>
              <p className="text-sm text-slate-600">
                Active o 2FA utilizando uma aplicação autenticadora (Google Authenticator, Microsoft Authenticator ou Authy).
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                <Button onClick={() => void handleStartSetup()} disabled={loading}>
                  {loading ? 'A gerar chave...' : 'Gerar Chave 2FA'}
                </Button>
              </div>
            </>
          ) : (
            <form onSubmit={(e) => void handleEnable(e)} className="space-y-4">
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-800">
                  1. Introduza esta chave secreta na sua aplicação autenticadora:
                </p>
                <p className="font-mono text-sm bg-white p-2 rounded border border-slate-200 select-all">
                  {secret}
                </p>
                {otpauthUrl ? (
                  <p className="text-slate-500 break-all">URI: {otpauthUrl}</p>
                ) : null}
              </div>

              <Input
                label="2. Confirme com o código de 6 dígitos gerado"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                required
              />

              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                <Button type="submit" disabled={loading}>
                  {loading ? 'A activar...' : 'Activar 2FA'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
