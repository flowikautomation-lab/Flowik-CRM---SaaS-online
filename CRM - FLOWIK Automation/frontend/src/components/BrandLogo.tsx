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
        <div className="rounded-xl bg-[#14161F] border border-[#272835] px-3 py-2">
          <img
            src="/crm/flowik-logo.png"
            alt="FLOWIK"
            className="h-10 w-auto object-contain invert mix-blend-screen select-none"
          />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-[20px] font-semibold tracking-[-0.02em] text-[#F8F9FB]">FLOWIK</span>
          <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A4ABB8] bg-[#1A1B25] border border-[#272835] px-1.5 py-0.5 rounded-md">
            CRM
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="shrink-0 rounded-lg bg-[#14161F] border border-[#272835] p-1.5">
        <img
          src="/crm/flowik-logo.png"
          alt="FLOWIK"
          className="h-5 w-auto object-contain invert mix-blend-screen select-none"
        />
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">FLOWIK</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#808897] mt-0.5">
            CRM
          </span>
        </div>
      )}
    </div>
  )
}
