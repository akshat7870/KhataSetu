interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({ message = 'Preparing your workspace...' }: LoadingScreenProps) {
  return (
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0B0A22] via-[#171444] to-[#0F172A] px-6 text-white"
      role="status"
      aria-live="polite"
    >
      {/* Subtle atmospheric ambient glow */}
      <div className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-indigo-500/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-28 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl" />

      <div className="relative flex w-full max-w-xs flex-col items-center text-center">
        <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
          <div className="ks-pulse-ring absolute inset-0 rounded-3xl border border-indigo-400/40" />
          <div className="ks-float relative flex h-20 w-20 items-center justify-center rounded-2xl bg-white/5 p-1 shadow-2xl shadow-indigo-950/60 ring-1 ring-white/15 backdrop-blur-sm">
            <img
              src="/logo.svg"
              alt="Khata Setu"
              className="h-full w-full rounded-xl object-contain"
            />
          </div>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white">Khata Setu</h1>
        <p className="mt-1 text-xs font-medium tracking-widest text-indigo-200/80 uppercase">
          Billing &middot; Inventory &middot; GST
        </p>

        {/* Sleek indeterminate progress bar */}
        <div className="mt-8 h-1 w-48 overflow-hidden rounded-full bg-white/10">
          <div className="ks-shimmer-bar h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-400 via-emerald-400 to-indigo-400" />
        </div>

        <p className="mt-3 text-xs font-medium text-slate-300/90">{message}</p>
      </div>
    </div>
  );
}
