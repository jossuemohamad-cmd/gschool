import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  FileText,
  GraduationCap,
  Headphones,
  Info,
  KeyRound,
  Lock,
  MapPin,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiError } from '../../lib/api';
import type { OrganizationCode } from '../../types/common';
import { useAuth } from './AuthContext';

interface FeatureItem {
  label: string;
  icon: ReactNode;
}

interface CompanyCardConfig {
  code: OrganizationCode;
  name: string;
  sector: string;
  location: string;
  tagline: string;
  logoSrc: string;
  placeholderEmail: string;
  topBorderClass: string;
  badgeClass: string;
  badgeIcon: ReactNode;
  buttonClass: string;
  accentGlowClass: string;
  features: FeatureItem[];
}

const COMPANIES: CompanyCardConfig[] = [
  {
    code: 'WAMIR',
    name: 'Wamir International School',
    sector: 'Ensino & Formação',
    location: 'Vilankulo, Moçambique',
    tagline: 'Educação de excelência para um futuro melhor.',
    logoSrc: '/logos/wamir-school.png',
    placeholderEmail: 'admin@wamir.mz',
    topBorderClass: 'border-t-[#F56A00]',
    badgeClass: 'bg-[#FFF0E5] text-[#C25100]',
    badgeIcon: <GraduationCap className="w-4 h-4 shrink-0" strokeWidth={2} />,
    buttonClass: 'bg-[#F56A00] hover:bg-[#DC5F00] text-white',
    accentGlowClass: 'from-[#F56A00]/10 via-[#F56A00]/5 to-transparent',
    features: [
      { label: 'Gestão Académica', icon: <BookOpen className="w-4 h-4" strokeWidth={1.75} /> },
      { label: 'Perfil de Alunos', icon: <Users className="w-4 h-4" strokeWidth={1.75} /> },
      { label: 'Relatórios e Estatísticas', icon: <BarChart3 className="w-4 h-4" strokeWidth={1.75} /> },
    ],
  },
  {
    code: 'REI_SEGURANCA',
    name: 'Rei Segurança Privada, Lda',
    sector: 'Segurança Privada',
    location: 'Maputo, Moçambique',
    tagline: 'Segurança e tranquilidade em primeiro lugar.',
    logoSrc: '/logos/rei-seguranca.png',
    placeholderEmail: 'admin@reiseguranca.mz',
    topBorderClass: 'border-t-[#0E76BC]',
    badgeClass: 'bg-[#E8F3FC] text-[#0B5E99]',
    badgeIcon: <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={2} />,
    buttonClass: 'bg-[#082752] hover:bg-[#051B3B] text-white',
    accentGlowClass: 'from-[#0E76BC]/10 via-[#0E76BC]/5 to-transparent',
    features: [
      { label: 'Gestão de Segurança', icon: <Shield className="w-4 h-4" strokeWidth={1.75} /> },
      { label: 'Controlo de Pessoal', icon: <Users className="w-4 h-4" strokeWidth={1.75} /> },
      { label: 'Relatórios Operacionais', icon: <FileText className="w-4 h-4" strokeWidth={1.75} /> },
    ],
  },
];

function LoginBackgroundDecor(): JSX.Element {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Top-left navy + orange corner wave */}
      <svg
        viewBox="0 0 320 220"
        fill="none"
        className="absolute top-0 left-0 w-52 sm:w-72 h-auto"
      >
        <path d="M0 0H210C165 65 95 115 0 145V0Z" fill="#082752" />
        <path d="M185 0H225C175 75 100 130 0 162V138C90 108 152 60 185 0Z" fill="#F56A00" />
      </svg>

      {/* Subtle top-left dot grid */}
      <svg
        viewBox="0 0 120 80"
        fill="none"
        className="hidden sm:block absolute top-28 left-8 w-28 opacity-40"
      >
        {[0, 20, 40, 60].map((y) =>
          [0, 20, 40, 60, 80, 100].map((x) => (
            <circle key={`${x}-${y}`} cx={x + 6} cy={y + 6} r="2.5" fill="#93B4DC" />
          )),
        )}
      </svg>

      {/* Bottom-left orange + navy corner wave */}
      <svg
        viewBox="0 0 320 220"
        fill="none"
        className="absolute bottom-0 left-0 w-52 sm:w-72 h-auto"
      >
        <path d="M0 220V80C90 112 160 162 215 220H0Z" fill="#082752" />
        <path d="M0 60C102 95 178 150 238 220H202C148 160 80 112 0 85V60Z" fill="#F56A00" />
      </svg>

      {/* Right soft translucent blue wave + orange swoosh */}
      <svg
        viewBox="0 0 360 720"
        fill="none"
        className="absolute top-0 right-0 h-full w-64 sm:w-96"
        preserveAspectRatio="none"
      >
        <path
          d="M360 0H180C120 150 240 280 150 430C90 530 160 640 220 720H360V0Z"
          fill="#DCEAF9"
          fillOpacity="0.65"
        />
        <path
          d="M360 40C250 130 220 280 300 410C330 460 345 520 360 560V40Z"
          fill="#C5DEF7"
          fillOpacity="0.55"
        />
        <path
          d="M210 470C260 420 315 395 360 385V405C315 415 268 438 210 470Z"
          fill="#F56A00"
        />
      </svg>
    </div>
  );
}

const LAST_PORTAL_KEY = 'plataforma_holding_last_portal';
type PortalKey = OrganizationCode | 'HOLDING';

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
  const [selectedOrg, setSelectedOrg] = useState<CompanyCardConfig | null>(null);
  const [selectedPortalKey, setSelectedPortalKey] = useState<PortalKey | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleSelectCompany(company: CompanyCardConfig, portalKey?: PortalKey): void {
    setSelectedOrg(company);
    setSelectedPortalKey(portalKey ?? company.code);
    setEmail('');
    setPassword('');
    setTempToken(null);
    setTotpCode('');
    setErrorMessage(null);
  }

  function persistLastPortal(): void {
    if (!selectedPortalKey) return;
    try {
      window.localStorage.setItem(LAST_PORTAL_KEY, selectedPortalKey);
    } catch {
      // ignore storage errors
    }
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedOrg) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await login(email, password, selectedOrg.code);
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
    <div className="min-h-screen relative bg-gradient-to-br from-[#F4F8FD] via-white to-[#EAF2FC] flex flex-col items-center justify-center px-4 py-10 overflow-hidden">
      <LoginBackgroundDecor />

      <div className="relative z-10 w-full max-w-5xl">
        {/* Header */}
        <div className="text-center mb-8 sm:mb-10">
          <div className="w-14 h-1.5 rounded-full bg-[#F56A00] mx-auto mb-4" />
          <h1 className="text-3xl sm:text-4xl font-bold text-[#082147] tracking-tight">
            {selectedOrg ? selectedOrg.name : 'Selecione a Instituição'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-2">
            {selectedOrg
              ? 'Introduza as suas credenciais de acesso para continuar'
              : 'Escolha a instituição onde pretende entrar para continuar'}
          </p>
        </div>

        {/* Two Institution Cards OR Login Form */}
        {!selectedOrg ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {COMPANIES.map((company) => (
              <div
                key={company.code}
                onClick={() => handleSelectCompany(company)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectCompany(company);
                  }
                }}
                className={`group relative overflow-hidden bg-white rounded-2xl border border-slate-200/90 border-t-4 ${company.topBorderClass} p-6 sm:p-7 shadow-[0_10px_30px_rgba(8,33,71,0.08)] hover:shadow-[0_14px_36px_rgba(8,33,71,0.13)] transition-all cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-[#082752]`}
              >
                {/* Soft decorative glow inside right side of card */}
                <div
                  className={`pointer-events-none absolute -right-10 top-12 w-44 h-44 rounded-full bg-gradient-to-br ${company.accentGlowClass} blur-xl`}
                  aria-hidden="true"
                />

                <div className="relative z-10">
                  {/* Top row: Logo + Sector Pill */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="h-20 flex items-center">
                      <img
                        src={company.logoSrc}
                        alt={company.name}
                        className="max-h-20 w-auto object-contain"
                      />
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold ${company.badgeClass}`}
                      >
                        {company.badgeIcon}
                        <span>{company.sector}</span>
                      </span>
                      {lastPortal === company.code ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Último acesso
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Title, Location, Tagline */}
                  <h2 className="mt-4 text-xl font-bold text-[#082147] tracking-tight">
                    {company.name}
                  </h2>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-[#082147] shrink-0" strokeWidth={2} />
                    <span>{company.location}</span>
                  </div>
                  <p className="mt-2.5 text-sm text-slate-600">{company.tagline}</p>

                  {/* 3 Feature Icons */}
                  <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2">
                    {company.features.map((feat) => (
                      <div key={feat.label} className="flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-[#EEF4FC] text-[#082147] flex items-center justify-center shrink-0">
                          {feat.icon}
                        </span>
                        <span className="text-[11px] font-medium text-slate-700 leading-tight">
                          {feat.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Full-width rounded pill CTA */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectCompany(company);
                  }}
                  className={`relative z-10 mt-6 w-full h-12 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors ${company.buttonClass}`}
                >
                  <span>Entrar no Portal</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div
            className={`w-full max-w-md mx-auto bg-white border border-slate-200/90 border-t-4 ${selectedOrg.topBorderClass} rounded-2xl shadow-[0_12px_36px_rgba(8,33,71,0.10)] overflow-hidden`}
          >
            <div className="bg-slate-50/70 border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={selectedOrg.logoSrc}
                  alt={selectedOrg.name}
                  className="h-12 w-auto object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#082147] leading-tight truncate">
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
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-100 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Trocar</span>
              </button>
            </div>

            <div className="p-6">
              {errorMessage ? (
                <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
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
                    className={`w-full h-11 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50 ${selectedOrg.buttonClass}`}
                  >
                    <Lock className="w-4 h-4" strokeWidth={1.75} />
                    <span>{submitting ? 'A validar...' : 'Entrar no Portal'}</span>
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
                      className="flex-1 rounded-full"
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
                      className={`flex-1 h-10 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${selectedOrg.buttonClass}`}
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

        {/* Bottom Support Bar */}
        <div className="mt-8 sm:mt-10 mx-auto max-w-2xl bg-[#EEF4FC]/90 border border-blue-100 rounded-2xl sm:rounded-full px-6 py-3 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-7 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-full bg-[#1580C7] text-white flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" strokeWidth={2} />
            </span>
            <div className="text-xs leading-snug">
              <p className="font-semibold text-[#082147]">Precisa de ajuda?</p>
              <p className="text-slate-600">Contacte o suporte técnico para mais informações.</p>
            </div>
          </div>

          <div className="hidden sm:block w-px h-7 bg-slate-300" aria-hidden="true" />

          <div className="flex items-center gap-2 text-xs text-slate-700">
            <Headphones className="w-5 h-5 text-[#082147] shrink-0" strokeWidth={1.75} />
            <span>
              Suporte: <strong className="text-[#082147] tabular-nums">+258 84 123 4567</strong>
            </span>
          </div>

          <div className="hidden sm:block w-px h-7 bg-slate-300" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              handleSelectCompany(
                {
                  ...COMPANIES[0],
                  name: 'Administração Holding',
                  sector: 'Super Admin Único',
                  placeholderEmail: 'jossuemohamad@gmail.com',
                  buttonClass: 'bg-[#082147] hover:bg-[#051630] text-white',
                },
                'HOLDING',
              );
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#082147] hover:text-[#1580C7] transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-[#B59449]" strokeWidth={2} />
            <span>Administração Holding</span>
            {lastPortal === 'HOLDING' ? (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                Último acesso
              </span>
            ) : null}
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          Acesso reservado a utilizadores autorizados • Política de Privacidade • Termos de Utilização
        </p>
      </div>
    </div>
  );
}
