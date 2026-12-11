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
  sector: string;
  location: string;
  subtitle: string;
  placeholderEmail: string;
}

const COMPANIES: CompanyCardConfig[] = [
  {
    code: 'WAMIR',
    name: 'Wamir International School',
    sector: 'Ensino & Formação',
    location: 'Vilankulo, Inhambane',
    subtitle: 'Inscrições, propinas, caixa diário e relatórios escolares.',
    placeholderEmail: 'admin@wamir.mz',
  },
  {
    code: 'REI_SEGURANCA',
    name: 'Rei Segurança',
    sector: 'Segurança Privada',
    location: 'Operações & Delegações',
    subtitle: 'Postos, escalas, contratos, facturação, RH e salários.',
    placeholderEmail: 'admin@reiseguranca.mz',
  },
];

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
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-3xl">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-blue-900 text-white mb-3">
            <Building2 className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Plataforma Grupo Holding
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {selectedOrg
              ? `Iniciar sessão em ${selectedOrg.name}`
              : 'Seleccione a instituição onde pretende entrar'}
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
                  className={`group text-left bg-white rounded-lg border border-slate-200 border-t-4 ${
                    isWamir ? 'border-t-blue-900' : 'border-t-slate-700'
                  } p-6 shadow-sm hover:shadow-md hover:border-blue-900 transition-all focus:outline-none focus:ring-2 focus:ring-blue-900 flex flex-col justify-between`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 text-blue-900 flex items-center justify-center shrink-0">
                        {isWamir ? (
                          <GraduationCap className="w-6 h-6" strokeWidth={1.75} />
                        ) : (
                          <Shield className="w-6 h-6" strokeWidth={1.75} />
                        )}
                      </div>
                      <span className="text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded">
                        {company.sector}
                      </span>
                    </div>

                    <h2 className="mt-4 text-lg font-semibold text-slate-900">
                      {company.name}
                    </h2>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                      <span>{company.location}</span>
                    </div>
                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                      {company.subtitle}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-medium text-blue-900 group-hover:text-blue-700">
                    <span>Entrar</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="w-full max-w-md mx-auto bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 text-blue-900 flex items-center justify-center shrink-0">
                  {selectedOrg.code === 'WAMIR' ? (
                    <GraduationCap className="w-5 h-5" strokeWidth={1.75} />
                  ) : (
                    <Shield className="w-5 h-5" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 leading-tight truncate">
                    {selectedOrg.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedOrg.sector}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedOrg(null);
                  setErrorMessage(null);
                  setTempToken(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 shrink-0"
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
