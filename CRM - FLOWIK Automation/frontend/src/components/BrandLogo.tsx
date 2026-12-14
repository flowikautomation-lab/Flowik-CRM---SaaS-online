export function BrandLogo({
  layout = 'horizontal',
  collapsed = false,
  className = '',
}: {
  layout?: 'horizontal' | 'vertical'
  collapsed?: boolean
  className?: string
}) {
  if (layout === 'vertical') {
    return (
      <div className={`inline-flex flex-col items-center gap-3 select-none ${className}`}>
        <div className="rounded-xl bg-[#141419] border border-white/12 px-3 py-2 shadow-[0_0_28px_rgba(139,92,246,0.22)]">
          <img
            src="/crm/flowik-logo.png"
            alt="FLOWIK"
            className="h-11 w-auto object-contain invert mix-blend-screen select-none"
          />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-xl font-semibold tracking-tight text-[#F5F5F7]">FLOWIK</span>
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#C4B5FD] bg-[#8B5CF6]/12 border border-[#8B5CF6]/25 px-1.5 py-0.5 rounded">
            CRM
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="shrink-0 rounded-lg bg-[#141419] border border-white/12 px-1.5 py-1 shadow-[0_0_20px_rgba(139,92,246,0.20)]">
        <img
          src="/crm/flowik-logo.png"
          alt="FLOWIK"
          className="h-6 w-auto object-contain invert mix-blend-screen select-none"
        />
      </div>
      {!collapsed && (
        <div className="flex items-baseline gap-1.5">
          <span className="text-base font-semibold tracking-tight text-[#F5F5F7]">FLOWIK</span>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#C4B5FD] bg-[#8B5CF6]/12 border border-[#8B5CF6]/25 px-1.5 py-0.5 rounded">
            CRM
          </span>
        </div>
      )}
    </div>
  )
}
