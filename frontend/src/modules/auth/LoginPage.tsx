import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Lock,
  MapPin,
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
  logoSrc: string;
  placeholderEmail: string;
  topBorderClass: string;
  badgeClass: string;
  linkClass: string;
  buttonClass: string;
}

const COMPANIES: CompanyCardConfig[] = [
  {
    code: 'WAMIR',
    name: 'Wamir International School',
    sector: 'Ensino & Formação',
    location: 'Vilankulo, Inhambane',
    subtitle: 'Inscrições, propinas, caixa diário e relatórios escolares.',
    logoSrc: '/logos/wamir-school.png',
    placeholderEmail: 'admin@wamir.mz',
    topBorderClass: 'border-t-[#1A2942] hover:border-[#B59449]',
    badgeClass: 'text-[#8C6D2E] bg-[#B59449]/10 border-[#B59449]/30',
    linkClass: 'text-[#1A2942] group-hover:text-[#B59449]',
    buttonClass: 'bg-[#1A2942] hover:bg-[#142034] text-white border-[#1A2942]',
  },
  {
    code: 'REI_SEGURANCA',
    name: 'Rei Segurança Privada, Lda',
    sector: 'Segurança Privada',
    location: 'Operações & Delegações',
    subtitle: 'Postos, escalas, contratos, facturação, RH e salários.',
    logoSrc: '/logos/rei-seguranca.png',
    placeholderEmail: 'admin@reiseguranca.mz',
    topBorderClass: 'border-t-[#1580C7] hover:border-[#1580C7]',
    badgeClass: 'text-[#0B5E7D] bg-[#1580C7]/10 border-[#1580C7]/30',
    linkClass: 'text-[#0B5E7D] group-hover:text-[#1580C7]',
    buttonClass: 'bg-[#1580C7] hover:bg-[#0B5E7D] text-white border-[#1580C7]',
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
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Plataforma de Gestão Empresarial
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {selectedOrg
              ? `Iniciar sessão em ${selectedOrg.name}`
              : 'Seleccione a instituição onde pretende entrar'}
          </p>
        </div>

        {!selectedOrg ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {COMPANIES.map((company) => (
              <button
                key={company.code}
                type="button"
                onClick={() => handleSelectCompany(company)}
                className={`group text-left bg-white rounded-lg border border-slate-200 border-t-4 ${company.topBorderClass} p-6 shadow-sm hover:shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-slate-400 flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="h-20 flex items-center">
                      <img
                        src={company.logoSrc}
                        alt={company.name}
                        className="max-h-20 w-auto object-contain"
                      />
                    </div>
                    <span
                      className={`text-xs font-medium border px-2.5 py-1 rounded shrink-0 ${company.badgeClass}`}
                    >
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

                <div
                  className={`mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-semibold transition-colors ${company.linkClass}`}
                >
                  <span>Entrar no Portal</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2} />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div
            className={`w-full max-w-md mx-auto bg-white border border-slate-200 border-t-4 ${
              selectedOrg.code === 'WAMIR' ? 'border-t-[#1A2942]' : 'border-t-[#1580C7]'
            } rounded-lg shadow-sm overflow-hidden`}
          >
            <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={selectedOrg.logoSrc}
                  alt={selectedOrg.name}
                  className="h-12 w-auto object-contain shrink-0"
                />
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
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 shrink-0"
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
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full h-10 px-4 rounded-md text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${selectedOrg.buttonClass}`}
                  >
                    <Lock className="w-4 h-4" strokeWidth={1.75} />
                    <span>{submitting ? 'A validar...' : 'Entrar no Sistema'}</span>
                  </button>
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
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`flex-1 h-10 px-4 rounded-md text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${selectedOrg.buttonClass}`}
                    >
                      <KeyRound className="w-4 h-4" strokeWidth={1.75} />
                      <span>{submitting ? 'A verificar...' : 'Confirmar 2FA'}</span>
                    </button>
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
