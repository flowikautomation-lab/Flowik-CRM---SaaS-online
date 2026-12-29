export function IntegrationBrandLogo({
  id,
  size = 'md',
}: {
  id: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const boxClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 rounded-xl'
        : 'w-11 h-11 rounded-xl'
  const iconClass =
    size === 'sm'
      ? 'w-5 h-5'
      : size === 'lg'
        ? 'w-7 h-7'
        : 'w-6 h-6'

  switch (id) {
    case 'google_calendar':
      return (
        <div
          className={`${boxClass} bg-white border border-[var(--crm-border)] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <rect x="4" y="4" width="24" height="24" rx="4" fill="#FFFFFF" />
            <path d="M4 8a4 4 0 0 1 4-4h16v6H4V8Z" fill="#4285F4" />
            <path d="M24 4a4 4 0 0 1 4 4v2h-4V4Z" fill="#1967D2" />
            <path d="M28 10v14h-4V10h4Z" fill="#FBBC04" />
            <path d="M28 24l-4 4v-4h4Z" fill="#EA4335" />
            <path d="M8 28h16v-4H8v4Z" fill="#34A853" />
            <path d="M4 24a4 4 0 0 0 4 4v-4H4Z" fill="#188038" />
            <path d="M4 10h4v14H4V10Z" fill="#4285F4" />
            <rect x="8" y="10" width="16" height="14" fill="#FFFFFF" />
            <text
              x="16"
              y="21"
              textAnchor="middle"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="700"
              fontSize="11"
              fill="#4285F4"
            >
              31
            </text>
          </svg>
        </div>
      )

    case 'google_sheets':
      return (
        <div
          className={`${boxClass} bg-white border border-[var(--crm-border)] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path d="M8 3h11l7 7v17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="#0F9D58" />
            <path d="M19 3l7 7h-5a2 2 0 0 1-2-2V3Z" fill="#87CEAC" />
            <rect x="10" y="14" width="12" height="10" rx="1" stroke="#FFFFFF" strokeWidth="1.6" />
            <path d="M10 17.3h12M10 20.6h12M15.2 14v10" stroke="#FFFFFF" strokeWidth="1.4" />
          </svg>
        </div>
      )

    case 'google_business':
      return (
        <div
          className={`${boxClass} bg-white border border-[var(--crm-border)] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path d="M6.5 13h19v11.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V13Z" fill="#4285F4" />
            <path
              d="M8.2 5.5h15.6l3 5.7a2.6 2.6 0 0 1-2.3 3.8 2.7 2.7 0 0 1-2.6-2 2.7 2.7 0 0 1-2.7 2 2.7 2.7 0 0 1-2.7-2 2.7 2.7 0 0 1-2.7 2 2.7 2.7 0 0 1-2.6-2 2.7 2.7 0 0 1-2.6 2 2.6 2.6 0 0 1-2.3-3.8l2.9-5.7Z"
              fill="#70A7FA"
            />
            <path d="M11.8 13v-1.9l1.1-5.6h3v7.5h-4.1Zm7.2 0V5.5h3l1.1 5.6V13H19Z" fill="#2A6EDB" />
            <path
              d="M16 19.6h4.2c-.18 1.02-1.15 2.9-4.2 2.9-2.53 0-4.6-2.05-4.6-4.58s2.07-4.58 4.6-4.58c1.45 0 2.42.6 2.98 1.12l1.62-1.56A6.5 6.5 0 0 0 16 11.1c-3.7 0-6.7 3-6.7 6.82s3 6.82 6.7 6.82c3.87 0 6.44-2.72 6.44-6.55 0-.44-.05-.77-.1-1.1H16v2.51Z"
              fill="#FFFFFF"
              transform="translate(3.4 5.4) scale(0.78)"
            />
          </svg>
        </div>
      )

    case 'custom_email':
      return (
        <div
          className={`${boxClass} bg-white border border-[var(--crm-border)] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path d="M4.5 10v13.5c0 1 .8 1.8 1.8 1.8H9v-10L16 20.6l7-5.3v10h2.7c1 0 1.8-.8 1.8-1.8V10l-3.8-2.8L16 13 8.3 7.2 4.5 10Z" fill="#EA4335" />
            <path d="M4.5 10v13.5c0 1 .8 1.8 1.8 1.8H9v-10L4.5 10Z" fill="#4285F4" />
            <path d="M27.5 10v13.5c0 1-.8 1.8-1.8 1.8H23v-10l4.5-5.3Z" fill="#34A853" />
            <path d="M23 7.4v7.9l4.5-5.3V8.6c0-1.7-1.95-2.7-3.35-1.65L23 7.4Z" fill="#FBBC04" />
            <path d="M9 7.4v7.9L4.5 10V8.6c0-1.7 1.95-2.7 3.35-1.65L9 7.4Z" fill="#C5221F" />
          </svg>
        </div>
      )

    case 'whatsapp':
      return (
        <div
          className={`${boxClass} bg-[#25D366] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M16.02 4.5C9.72 4.5 4.6 9.57 4.6 15.81c0 2.09.58 4.13 1.67 5.91L4.5 27.5l5.97-1.73a11.46 11.46 0 0 0 5.55 1.43c6.3 0 11.42-5.07 11.42-11.31 0-6.24-5.12-11.39-11.42-11.39Z"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M12.66 10.9c-.25-.55-.52-.56-.76-.57h-.65c-.22 0-.59.08-.9.42-.31.34-1.18 1.15-1.18 2.81 0 1.66 1.21 3.26 1.38 3.49.17.22 2.33 3.72 5.75 5.06 2.84 1.11 3.42.89 4.04.83.62-.06 1.99-.81 2.27-1.6.28-.78.28-1.46.2-1.6-.09-.14-.31-.22-.65-.39-.34-.17-1.99-.98-2.3-1.09-.31-.11-.53-.17-.76.17-.22.34-.87 1.09-1.06 1.32-.2.22-.39.25-.73.08-.34-.17-1.42-.52-2.71-1.67-1-.89-1.68-1.99-1.88-2.33-.2-.34-.02-.52.15-.69.15-.15.34-.39.5-.59.17-.2.22-.34.34-.56.11-.22.06-.42-.03-.59-.08-.17-.74-1.83-1.04-2.5Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      )

    case 'notion':
      return (
        <div
          className={`${boxClass} bg-white border border-[var(--crm-border)] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M7.6 6.2l13.7-1c1.7-.14 2.1-.04 3.2.72l4.1 2.86c.62.45.82.58.82 1.1v16.1c0 1-.36 1.6-1.6 1.7l-15.4.92c-.95.05-1.4-.1-1.9-.7l-3.1-4.05c-.55-.72-.78-1.26-.78-1.9V7.96c0-.9.36-1.62 1.96-1.76Z"
              fill="#FFFFFF"
              stroke="#111111"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M11.6 12.6v10.2m0-10.2 2.4-.14 5.9 9.2v-9.4m-8.3.34-1.2-.22m9.5-.12 1.5-.1m-1.5 9.5 1.5-.08m-9.5.42-1.2.05"
              stroke="#111111"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )

    case 'webhooks':
      return (
        <div
          className={`${boxClass} bg-[#18181B] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M16 11a4 4 0 1 0-3.3-1.75M16 11l3.6 6.2a4 4 0 1 1 3.4 6.1M10.5 19.3A4 4 0 1 0 14 23.3l7-.1"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="9" r="2.2" fill="#A78BFA" />
            <circle cx="10.2" cy="22.3" r="2.2" fill="#34D399" />
            <circle cx="22.6" cy="21.5" r="2.2" fill="#60A5FA" />
          </svg>
        </div>
      )

    case 'telegram':
      return (
        <div
          className={`${boxClass} bg-[#229ED9] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M25.4 8.2c.24-.98-.66-1.78-1.6-1.42L6.26 13.52c-.98.37-.93 1.77.08 2.08l4.52 1.38 1.74 5.36c.24.75 1.19.98 1.74.41l2.54-2.58 4.65 3.43c.73.54 1.78.15 1.98-.73l1.89-14.67Z"
              fill="#FFFFFF"
            />
            <path d="M11.65 16.58l9.88-6.23-7.65 7.4-.28 3.63-1.95-4.8Z" fill="#229ED9" fillOpacity="0.28" />
          </svg>
        </div>
      )

    case 'instagram_direct':
      return (
        <div
          className={`${boxClass} bg-gradient-to-tr from-[#FEDA75] via-[#D62976] to-[#4F5BD5] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <rect x="6" y="6" width="20" height="20" rx="5.5" stroke="#FFFFFF" strokeWidth="2.3" />
            <circle cx="16" cy="16" r="4.6" stroke="#FFFFFF" strokeWidth="2.3" />
            <circle cx="21.9" cy="10.1" r="1.35" fill="#FFFFFF" />
          </svg>
        </div>
      )

    case 'facebook_messenger':
      return (
        <div
          className={`${boxClass} bg-gradient-to-tr from-[#0099FF] via-[#A033FF] to-[#FF5280] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M16 5.2c-6.19 0-11 4.53-11 10.65 0 3.2 1.31 5.97 3.45 7.88.18.16.29.39.3.63l.06 1.97c.02.63.67 1.04 1.24.79l2.2-.97c.19-.08.4-.1.59-.04 1 .27 2.06.42 3.16.42 6.19 0 11-4.53 11-10.68C27 9.73 22.19 5.2 16 5.2Z"
              fill="#FFFFFF"
            />
            <path
              d="M9.4 19.05l3.23-5.12a1.65 1.65 0 0 1 2.38-.44l2.57 1.93a.66.66 0 0 0 .8 0l3.47-2.63c.46-.35 1.07.2.76.69l-3.23 5.12a1.65 1.65 0 0 1-2.38.44l-2.57-1.93a.66.66 0 0 0-.8 0l-3.47 2.63c-.46.35-1.07-.2-.76-.69Z"
              fill="#7C3AED"
            />
          </svg>
        </div>
      )

    case 'meta_ads':
      return (
        <div
          className={`${boxClass} bg-[#0081FB] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 22" className="w-7 h-4.5" fill="none">
            <path
              d="M4.2 15.6C4.2 11.4 6.9 5.2 11.2 5.2C14.1 5.2 16.2 7.8 18 11.2C19.8 14.6 21.9 17.2 24.8 17.2C29.1 17.2 31.8 11 31.8 6.8C31.8 4.9 30.6 3.8 29 3.8C26.4 3.8 24 6.4 21.8 10.6L20.1 13.8"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M31.8 6.8C31.8 11 29.1 17.2 24.8 17.2C21.9 17.2 19.8 14.6 18 11.2C16.2 7.8 14.1 5.2 11.2 5.2C6.9 5.2 4.2 11.4 4.2 15.6C4.2 17.5 5.4 18.6 7 18.6C9.6 18.6 12 16 14.2 11.8L15.9 8.6"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeOpacity="0.92"
            />
          </svg>
        </div>
      )

    case 'olx':
      return (
        <div
          className={`${boxClass} bg-[#6E0AD6] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <span className="text-white font-black tracking-tight text-[13px] leading-none">
            OLX
          </span>
        </div>
      )

    case 'webmotors':
      return (
        <div
          className={`${boxClass} bg-[#E31C23] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <span className="text-white font-black tracking-tighter text-[17px] leading-none">
            W
          </span>
        </div>
      )

    case 'tiktok_business':
    case 'tiktok':
      return (
        <div
          className={`${boxClass} bg-[#09090B] border border-white/10 flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M21.2 6c.4 2.5 2.1 4.4 4.6 4.8v3.6c-1.8 0-3.4-.5-4.7-1.4v6.7a6.6 6.6 0 1 1-6.6-6.6c.4 0 .8 0 1.2.1v3.7a3 3 0 1 0 1.8 2.8V6h3.7Z"
              fill="#25F4EE"
              transform="translate(-1.1 -0.8)"
            />
            <path
              d="M21.2 6c.4 2.5 2.1 4.4 4.6 4.8v3.6c-1.8 0-3.4-.5-4.7-1.4v6.7a6.6 6.6 0 1 1-6.6-6.6c.4 0 .8 0 1.2.1v3.7a3 3 0 1 0 1.8 2.8V6h3.7Z"
              fill="#FE2C55"
              transform="translate(1.1 0.8)"
            />
            <path
              d="M21.2 6c.4 2.5 2.1 4.4 4.6 4.8v3.6c-1.8 0-3.4-.5-4.7-1.4v6.7a6.6 6.6 0 1 1-6.6-6.6c.4 0 .8 0 1.2.1v3.7a3 3 0 1 0 1.8 2.8V6h3.7Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      )

    case 'custom_form':
      return (
        <div
          className={`${boxClass} bg-[#4F46E5] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <rect x="6" y="4" width="20" height="24" rx="4" fill="#FFFFFF" />
            <rect x="10" y="9" width="12" height="2.4" rx="1.2" fill="#4F46E5" />
            <rect x="10" y="14" width="12" height="3.2" rx="1" fill="#E0E7FF" />
            <rect x="10" y="19.2" width="12" height="3.2" rx="1" fill="#E0E7FF" />
            <rect x="10" y="24" width="7" height="2" rx="1" fill="#6366F1" />
          </svg>
        </div>
      )

    case 'ai_phone_calls':
      return (
        <div
          className={`${boxClass} bg-[#0F172A] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className={iconClass} fill="none">
            <path
              d="M11.6 7.5c.8-.5 1.8-.3 2.3.5l1.6 2.6c.4.7.3 1.6-.3 2.1l-1.3 1.1c.9 1.8 2.4 3.3 4.2 4.2l1.1-1.3c.5-.6 1.4-.7 2.1-.3l2.6 1.6c.8.5 1 1.5.5 2.3l-1.1 1.8c-.6 1-1.8 1.5-2.9 1.3-5.7-.9-10.3-5.5-11.2-11.2-.2-1.1.3-2.3 1.3-2.9l1.1-.8Z"
              fill="#FFFFFF"
            />
            <path d="M21 6.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z" fill="#38BDF8" />
          </svg>
        </div>
      )

    default:
      return (
        <div
          className={`${boxClass} bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center shrink-0 text-[12px] font-bold text-[var(--crm-text)]`}
          aria-hidden="true"
        >
          {id.slice(0, 2).toUpperCase()}
        </div>
      )
  }
}
