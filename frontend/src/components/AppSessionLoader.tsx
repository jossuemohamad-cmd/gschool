export function AppSessionLoader(): JSX.Element {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white/95 border border-slate-200/80 shadow-xl shadow-slate-200/60 px-8 py-9 flex flex-col items-center text-center">
        {/* Anéis animados com cores oficiais Holding (Wamir & Rei Segurança) */}
        <div className="relative w-20 h-20 flex items-center justify-center mb-6">
          <span
            className="absolute inset-0 rounded-full border-[3px] border-transparent animate-spin"
            style={{
              borderTopColor: '#1A2942',
              borderRightColor: '#B59449',
              animationDuration: '1.3s',
            }}
          />
          <span
            className="absolute inset-2 rounded-full border-[3px] border-transparent animate-spin"
            style={{
              borderBottomColor: '#1580C7',
              borderLeftColor: '#0B5E7D',
              animationDuration: '1.9s',
              animationDirection: 'reverse',
            }}
          />
          <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shadow-sm">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-6 h-6 animate-pulse"
              stroke="#1A2942"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z" />
              <path d="M9 12l2 2 4-4" stroke="#B59449" strokeWidth="2.1" />
            </svg>
          </div>
        </div>

        <p className="text-base font-semibold tracking-tight text-slate-900">
          Grupo Holding
        </p>
        <p className="text-xs font-medium text-slate-500 mt-1">
          Wamir International School &amp; Rei Segurança
        </p>

        {/* Barra de progresso animada */}
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-6">
          <div
            className="h-full w-1/2 rounded-full animate-pulse"
            style={{
              background: 'linear-gradient(90deg, #1A2942 0%, #B59449 50%, #1580C7 100%)',
            }}
          />
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span>A preparar ambiente e sessão</span>
          <span className="inline-flex gap-1 ml-0.5">
            <span className="w-1 h-1 rounded-full bg-[#1A2942] animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1 h-1 rounded-full bg-[#B59449] animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1 h-1 rounded-full bg-[#1580C7] animate-bounce" style={{ animationDelay: '300ms' }} />
          </span>
        </div>
      </div>
    </div>
  );
}
