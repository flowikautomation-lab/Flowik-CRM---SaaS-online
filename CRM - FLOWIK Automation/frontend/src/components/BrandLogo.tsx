export function BrandLogo({
  layout = 'horizontal',
  collapsed = false,
  surface = 'sidebar',
  className = '',
}: {
  layout?: 'horizontal' | 'vertical'
  collapsed?: boolean
  surface?: 'sidebar' | 'canvas'
  className?: string
}) {
  const isCanvas = surface === 'canvas'
  const titleColor = isCanvas ? 'text-[var(--crm-text)]' : 'text-[var(--crm-sidebar-text)]'
  const subtitleColor = isCanvas
    ? 'text-[var(--crm-text-subtle)]'
    : 'text-[var(--crm-sidebar-text-subtle)]'
  const markClass = isCanvas ? 'crm-logo-mark-canvas' : ''

  if (layout === 'vertical') {
    return (
      <div className={`inline-flex flex-col items-center gap-2.5 select-none ${className}`}>
        <img
          src="/crm/flowik-mark.svg"
          alt="Flowik"
          width={44}
          height={26}
          className={`h-8 w-auto object-contain select-none ${markClass}`}
        />
        <div className="flex flex-col items-center leading-none">
          <span
            className={`text-[18px] leading-[22px] font-semibold tracking-[-0.015em] ${titleColor}`}
          >
            Flowik
          </span>
          <span className={`text-[12px] leading-[16px] font-normal mt-0.5 ${subtitleColor}`}>
            CRM
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src="/crm/flowik-mark.svg"
        alt="Flowik"
        width={37}
        height={22}
        className={`w-auto shrink-0 object-contain select-none ${markClass} ${
          collapsed ? 'h-[17px]' : 'h-[22px]'
        }`}
      />
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-[15px] leading-[18px] font-semibold tracking-[-0.015em] ${titleColor}`}
          >
            Flowik
          </span>
          <span className={`text-[12px] leading-[16px] font-normal ${subtitleColor}`}>CRM</span>
        </div>
      )}
    </div>
  )
}
