import {
  AlertTriangle,
  Home,
  Lock,
  RefreshCw,
  SearchX,
  ServerCrash,
  WifiOff,
} from 'lucide-react';
import type { AppErrorKind } from '../lib/errorBus';

interface SystemErrorScreenProps {
  kind: AppErrorKind;
  title?: string;
  message?: string;
  onRetry?: () => void;
  onGoHome?: () => void;
}

const ERROR_CONFIG: Record<
  AppErrorKind,
  {
    codeBadge: string;
    defaultTitle: string;
    defaultMessage: string;
    iconBgClass: string;
    Icon: typeof WifiOff;
  }
> = {
  OFFLINE_NO_CACHE: {
    codeBadge: 'MODO OFFLINE',
    defaultTitle: 'Sem ligação à internet',
    defaultMessage:
      'Esta página ainda não foi guardada para uso offline neste dispositivo. Ligue-se à internet para carregar os dados pela primeira vez ou volte ao início.',
    iconBgClass: 'bg-amber-50 text-amber-600 border-amber-200',
    Icon: WifiOff,
  },
  FORBIDDEN: {
    codeBadge: 'ACESSO RESTRITO',
    defaultTitle: 'Sem permissão para esta área',
    defaultMessage:
      'O seu perfil actual não tem autorização para aceder a este recurso. Contacte a Administração Holding caso precise de acesso.',
    iconBgClass: 'bg-rose-50 text-rose-600 border-rose-200',
    Icon: Lock,
  },
  NOT_FOUND: {
    codeBadge: 'ERRO 404',
    defaultTitle: 'Página não encontrada',
    defaultMessage:
      'O endereço que tentou abrir não existe ou foi movido. Volte ao painel inicial para continuar a trabalhar.',
    iconBgClass: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: SearchX,
  },
  SERVER_ERROR: {
    codeBadge: 'SERVIÇO INDISPONÍVEL',
    defaultTitle: 'Falha temporária de comunicação',
    defaultMessage:
      'Não foi possível completar o pedido no servidor neste momento. A Administração Holding já foi notificada automaticamente.',
    iconBgClass: 'bg-rose-50 text-rose-600 border-rose-200',
    Icon: ServerCrash,
  },
  UNEXPECTED: {
    codeBadge: 'FALHA INESPERADA',
    defaultTitle: 'Ocorreu um problema inesperado',
    defaultMessage:
      'O sistema encontrou um erro ao apresentar esta tela e registou o incidente automaticamente para a equipa técnica.',
    iconBgClass: 'bg-amber-50 text-amber-600 border-amber-200',
    Icon: AlertTriangle,
  },
};

export function SystemErrorScreen({
  kind,
  title,
  message,
  onRetry,
  onGoHome,
}: SystemErrorScreenProps): JSX.Element {
  const cfg = ERROR_CONFIG[kind];
  const Icon = cfg.Icon;

  const handleGoHome = (): void => {
    if (onGoHome) {
      onGoHome();
    } else {
      window.history.replaceState({}, '', '/');
      window.location.reload();
    }
  };

  const handleRetry = (): void => {
    if (onRetry) {
      onRetry();
    } else {
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-7 text-center shadow-sm space-y-5">
        <div className="flex flex-col items-center gap-3">
          <span
            className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${cfg.iconBgClass}`}
          >
            <Icon className="w-7 h-7" strokeWidth={1.75} />
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold tracking-wide">
            {cfg.codeBadge}
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {title || cfg.defaultTitle}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {message || cfg.defaultMessage}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleRetry}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-[#082147] hover:bg-[#051630] text-white text-sm font-semibold transition-colors"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={2} />
            <span>Tentar Novamente</span>
          </button>
          <button
            type="button"
            onClick={handleGoHome}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
          >
            <Home className="w-4 h-4" strokeWidth={2} />
            <span>Voltar ao Início</span>
          </button>
        </div>
      </div>
    </div>
  );
}
