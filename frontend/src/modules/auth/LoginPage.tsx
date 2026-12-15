import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiError } from '../../lib/api';
import type { OrganizationCode } from '../../types/common';
import { useAuth } from './AuthContext';

type PortalKey = OrganizationCode | 'HOLDING';

interface PortalOption {
  key: PortalKey;
  code: OrganizationCode;
  name: string;
  location: string;
  logoSrc?: string;
  placeholderEmail: string;
  buttonClass: string;
  ringClass: string;
}

const PORTALS: PortalOption[] = [
  {
    key: 'WAMIR',
    code: 'WAMIR',
    name: 'Wamir International School',
    location: 'Vilankulo, Moçambique',
    logoSrc: '/logos/wamir-school.png',
    placeholderEmail: 'admin@wamir.mz',
    buttonClass: 'bg-[#1A2942] hover:bg-[#233759] text-white',
    ringClass: 'hover:border-[#1A2942]/40 focus:ring-[#1A2942]',
  },
  {
    key: 'REI_SEGURANCA',
    code: 'REI_SEGURANCA',
    name: 'Rei Segurança Privada, Lda',
    location: 'Maputo, Moçambique',
    logoSrc: '/logos/rei-seguranca.png',
    placeholderEmail: 'admin@reiseguranca.mz',
    buttonClass: 'bg-[#1580C7] hover:bg-[#0B5E7D] text-white',
    ringClass: 'hover:border-[#1580C7]/40 focus:ring-[#1580C7]',
  },
];

const HOLDING_PORTAL: PortalOption = {
  key: 'HOLDING',
  code: 'WAMIR',
  name: 'Administração Holding',
  location: 'Gestão Global das Plataformas',
  placeholderEmail: 'jossuemohamad@gmail.com',
  buttonClass: 'bg-[#082147] hover:bg-[#051630] text-white',
  ringClass: 'hover:border-[#082147]/40 focus:ring-[#082147]',
};

const LAST_PORTAL_KEY = 'plataforma_holding_last_portal';

function readLastPortal(): PortalKey | null {
  try {
    const val = window.localStorage.getItem(LAST_PORTAL_KEY);
    if (val === 'WAMIR' || val === 'REI_SEGURANCA' || val === 'HOLDING') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function LoginPage(): JSX.Element {
  const { login, verifyTwoFactor } = useAuth();
  const [lastPortal] = useState<PortalKey | null>(() => readLastPortal());
  const [selected, setSelected] = useState<PortalOption | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleSelectPortal(portal: PortalOption): void {
    setSelected(portal);
    setEmail('');
    setPassword('');
    setTempToken(null);
    setTotpCode('');
    setErrorMessage(null);
  }

  function persistLastPortal(): void {
    if (!selected) return;
    try {
      window.localStorage.setItem(LAST_PORTAL_KEY, selected.key);
    } catch {
      // ignore storage errors
    }
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selected) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await login(email, password, selected.code);
      persistLastPortal();
      if (response.requiresTwoFactor && response.tempToken) {
        setTempToken(response.tempToken);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Não foi possível iniciar sessão. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTwoFactorSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!tempToken) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      await verifyTwoFactor(tempToken, totpCode);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Código 2FA inválido.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-screen relative bg-[#F8FAFC] bg-cover bg-center bg-no-repeat flex flex-col items-center justify-between px-4 py-10"
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
    >
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/55 via-white/35 to-white/65"
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-3xl my-auto">
        {!selected ? (
          <div className="space-y-8">
            <div className="text-center">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Selecione a Instituição
              </h1>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {PORTALS.map((portal) => (
                <button
                  key={portal.key}
                  type="button"
                  onClick={() => handleSelectPortal(portal)}
                  className={`group relative bg-white/95 backdrop-blur-md rounded-2xl border border-white/80 p-7 text-left shadow-[0_12px_36px_rgba(15,23,42,0.08)] hover:shadow-[0_16px_44px_rgba(15,23,42,0.13)] transition-all flex flex-col justify-between min-h-[240px] focus:outline-none focus:ring-2 ${portal.ringClass}`}
                >
                  {lastPortal === portal.key ? (
                    <span className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Último acesso
                    </span>
                  ) : null}

                  <div>
                    <div className="h-16 flex items-center">
                      {portal.logoSrc ? (
                        <img
                          src={portal.logoSrc}
                          alt={portal.name}
                          className="max-h-16 w-auto object-contain"
                        />
                      ) : null}
                    </div>
                    <h2 className="mt-5 text-lg font-bold text-slate-900 tracking-tight">
                      {portal.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">{portal.location}</p>
                  </div>

                  <div
                    className={`mt-6 w-full h-11 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${portal.buttonClass}`}
                  >
                    <span>Entrar</span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                      strokeWidth={2}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-sm mx-auto">
            <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/80 shadow-[0_12px_36px_rgba(15,23,42,0.10)] p-6 sm:p-7">
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setTempToken(null);
                  setErrorMessage(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Voltar</span>
              </button>

              <div className="mt-5 mb-6 flex flex-col items-center text-center">
                {selected.logoSrc ? (
                  <img
                    src={selected.logoSrc}
                    alt={selected.name}
                    className="h-14 w-auto object-contain mb-3"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-xl bg-[#082147] text-white flex items-center justify-center mb-3">
                    <ShieldCheck className="w-6 h-6 text-[#B59449]" strokeWidth={2} />
                  </span>
                )}
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                  {selected.name}
                </h1>
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                >
                  {errorMessage}
                </div>
              ) : null}

              {!tempToken ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <Input
                    label="E-mail"
                    type="email"
                    autoComplete="email"
                    placeholder={selected.placeholderEmail}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="Palavra-passe"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full h-11 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${selected.buttonClass}`}
                  >
                    <Lock className="w-4 h-4" strokeWidth={1.75} />
                    <span>{submitting ? 'A autenticar...' : 'Entrar'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
                  <Input
                    label="Código de Verificação (6 dígitos)"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    required
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      type="button"
                      onClick={() => {
                        setTempToken(null);
                        setTotpCode('');
                      }}
                    >
                      Voltar
                    </Button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`flex-1 h-10 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${selected.buttonClass}`}
                    >
                      <KeyRound className="w-4 h-4" strokeWidth={1.75} />
                      <span>{submitting ? 'A verificar...' : 'Confirmar'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Rodapé minimalista */}
      <footer className="relative z-10 mt-8 px-4 py-2 rounded-full bg-white/80 backdrop-blur-md border border-white/80 shadow-sm flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500">
        <span>Suporte: +258 84 123 4567</span>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          onClick={() => handleSelectPortal(HOLDING_PORTAL)}
          className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#B59449]" strokeWidth={2} />
          <span>Administração Holding</span>
          {lastPortal === 'HOLDING' ? (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
              Último acesso
            </span>
          ) : null}
        </button>
        <span aria-hidden="true">•</span>
        <span>Privacidade &amp; Termos</span>
      </footer>
    </div>
  );
}
