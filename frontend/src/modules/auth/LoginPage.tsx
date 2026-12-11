import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  GraduationCap,
  KeyRound,
  Lock,
  MapPin,
  Shield,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiError } from '../../lib/api';
import type { OrganizationCode } from '../../types/common';
import { useAuth } from './AuthContext';

interface CompanyCardConfig {
  code: OrganizationCode;
  name: string;
  tag: string;
  location: string;
  subtitle: string;
  modules: string[];
  placeholderEmail: string;
}

const COMPANIES: CompanyCardConfig[] = [
  {
    code: 'WAMIR',
    name: 'Wamir International School',
    tag: 'Ensino & Formação',
    location: 'Vilankulo • Inhambane',
    subtitle: 'Portal académico-financeiro para inscrições, propinas, caixa diário e relatórios.',
    modules: ['Inscrições & Alunos', 'Propinas', 'Caixa & Recibos'],
    placeholderEmail: 'Ex.: admin@wamir.mz',
  },
  {
    code: 'REI_SEGURANCA',
    name: 'Rei Segurança',
    tag: 'Segurança Privada',
    location: 'Operações & Delegações',
    subtitle: 'Gestão operacional de postos, efectivo, contratos, facturação e processamento salarial.',
    modules: ['Postos & Escalas', 'Contratos & IVA', 'RH & Salários'],
    placeholderEmail: 'Ex.: admin@reiseguranca.mz',
  },
];

function WamirEmblemSvg(): JSX.Element {
  return (
    <svg viewBox="0 0 48 48" fill="none" className="w-11 h-11" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="rgba(255,255,255,0.12)" />
      <path
        d="M24 11L9 18.5L24 26L39 18.5L24 11Z"
        stroke="white"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M15 22.5V31C15 33.5 19 36 24 36C29 36 33 33.5 33 31V22.5"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M37 20V29" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ReiEmblemSvg(): JSX.Element {
  return (
    <svg viewBox="0 0 48 48" fill="none" className="w-11 h-11" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="rgba(255,255,255,0.12)" />
      <path
        d="M24 10L36 15V24.5C36 31.8 30.8 36.8 24 39C17.2 36.8 12 31.8 12 24.5V15L24 10Z"
        stroke="white"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 24.5L22.5 27.5L29 21"
        stroke="#93C5FD"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LoginPage(): JSX.Element {
  const { login, verifyTwoFactor } = useAuth();
  const [selectedOrg, setSelectedOrg] = useState<CompanyCardConfig | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleSelectCompany(company: CompanyCardConfig): void {
    setSelectedOrg(company);
    setEmail('');
    setPassword('');
    setTempToken(null);
    setTotpCode('');
    setErrorMessage(null);
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedOrg) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await login(email, password, selectedOrg.code);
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
      className="min-h-screen relative flex items-center justify-center p-4 sm:p-6 bg-slate-950 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
    >
      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px]" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-3xl">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-900/90 border border-blue-700/60 shadow-lg mb-3">
            <Building2 className="w-6 h-6 text-white" strokeWidth={1.75} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Plataforma Grupo Holding
          </h1>
          <p className="text-sm text-slate-300 mt-1.5">
            {selectedOrg
              ? `Autenticação exclusiva — ${selectedOrg.name}`
              : 'Seleccione a instituição para aceder ao respectivo ambiente de gestão'}
          </p>
        </div>

        {!selectedOrg ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {COMPANIES.map((company) => {
              const isWamir = company.code === 'WAMIR';
              return (
                <button
                  key={company.code}
                  type="button"
                  onClick={() => handleSelectCompany(company)}
                  className="group text-left bg-white/95 hover:bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-2xl transition-all duration-200 hover:-translate-y-1 hover:ring-2 hover:ring-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700 flex flex-col"
                >
                  <div
                    className={`px-6 py-5 text-white relative overflow-hidden ${
                      isWamir
                        ? 'bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900'
                        : 'bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      {isWamir ? <WamirEmblemSvg /> : <ReiEmblemSvg />}
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/15 text-blue-100 border border-white/15">
                        {company.tag}
                      </span>
                    </div>
                    <h2 className="mt-4 text-lg font-bold tracking-tight text-white">
                      {company.name}
                    </h2>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      <MapPin className="w-3.5 h-3.5 text-blue-300 shrink-0" strokeWidth={1.75} />
                      <span>{company.location}</span>
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {company.subtitle}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {company.modules.map((mod) => (
                          <span
                            key={mod}
                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                          >
                            {mod}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-900 group-hover:text-blue-700">
                      <span>Entrar no Portal</span>
                      <span className="w-7 h-7 rounded-full bg-blue-50 group-hover:bg-blue-900 group-hover:text-white flex items-center justify-center transition-colors">
                        <ArrowRight className="w-4 h-4" strokeWidth={2} />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="w-full max-w-md mx-auto bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-slate-900 px-6 py-5 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-blue-900 flex items-center justify-center shrink-0">
                  {selectedOrg.code === 'WAMIR' ? (
                    <GraduationCap className="w-5 h-5 text-white" strokeWidth={1.75} />
                  ) : (
                    <Shield className="w-5 h-5 text-white" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold leading-tight truncate">
                    {selectedOrg.name}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Credenciais exclusivas da instituição
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedOrg(null);
                  setErrorMessage(null);
                  setTempToken(null);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white px-2.5 py-1.5 rounded-md hover:bg-slate-800 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Trocar</span>
              </button>
            </div>

            <div className="p-6">
              {errorMessage ? (
                <div className="mb-4 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                  {errorMessage}
                </div>
              ) : null}

              {!tempToken ? (
                <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                  <Input
                    label="Endereço de E-mail"
                    type="email"
                    placeholder={selectedOrg.placeholderEmail}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="Palavra-passe"
                    type="password"
                    placeholder="Introduza a sua palavra-passe"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <Button type="submit" className="w-full" disabled={submitting}>
                    <Lock className="w-4 h-4" strokeWidth={1.75} />
                    <span>{submitting ? 'A validar...' : 'Entrar no Sistema'}</span>
                  </Button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleTwoFactorSubmit(e)} className="space-y-4">
                  <p className="text-sm text-slate-600">
                    Introduza o código de 6 dígitos da sua aplicação de autenticação (2FA).
                  </p>
                  <Input
                    label="Código 2FA (TOTP)"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    required
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1"
                      onClick={() => {
                        setTempToken(null);
                        setTotpCode('');
                        setErrorMessage(null);
                      }}
                    >
                      Voltar
                    </Button>
                    <Button type="submit" className="flex-1" disabled={submitting}>
                      <KeyRound className="w-4 h-4" strokeWidth={1.75} />
                      <span>{submitting ? 'A verificar...' : 'Confirmar 2FA'}</span>
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
