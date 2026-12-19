"use client";

export function CountryFlagSvg({
  code,
  className = "w-4 h-3 rounded-[2px] shrink-0 overflow-hidden shadow-2xs ring-1 ring-black/10",
}: {
  code: string;
  className?: string;
}) {
  switch (code) {
    case "+91": // India
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="6" fill="#FF9933" />
          <rect y="6" width="24" height="6" fill="#FFFFFF" />
          <rect y="12" width="24" height="6" fill="#138808" />
          <circle cx="12" cy="9" r="2.1" fill="none" stroke="#000080" strokeWidth="0.7" />
          <circle cx="12" cy="9" r="0.5" fill="#000080" />
        </svg>
      );
    case "+971": // UAE
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="6" fill="#00732F" />
          <rect y="6" width="24" height="6" fill="#FFFFFF" />
          <rect y="12" width="24" height="6" fill="#000000" />
          <rect width="6.5" height="18" fill="#FF0000" />
        </svg>
      );
    case "+44": // UK
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="18" fill="#012169" />
          <path d="M0 0 L24 18 M24 0 L0 18" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0 0 L24 18 M24 0 L0 18" stroke="#C8102E" strokeWidth="1.5" />
          <path d="M12 0 V18 M0 9 H24" stroke="#FFFFFF" strokeWidth="5" />
          <path d="M12 0 V18 M0 9 H24" stroke="#C8102E" strokeWidth="3" />
        </svg>
      );
    case "+1": // USA
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="18" fill="#FFFFFF" />
          <rect y="0" width="24" height="2.6" fill="#B22234" />
          <rect y="5.1" width="24" height="2.6" fill="#B22234" />
          <rect y="10.2" width="24" height="2.6" fill="#B22234" />
          <rect y="15.3" width="24" height="2.7" fill="#B22234" />
          <rect width="10.5" height="9.6" fill="#3C3B6E" />
          <circle cx="3" cy="3" r="0.7" fill="#FFFFFF" />
          <circle cx="7" cy="3" r="0.7" fill="#FFFFFF" />
          <circle cx="5" cy="5" r="0.7" fill="#FFFFFF" />
          <circle cx="3" cy="7" r="0.7" fill="#FFFFFF" />
          <circle cx="7" cy="7" r="0.7" fill="#FFFFFF" />
        </svg>
      );
    case "+65": // Singapore
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="9" fill="#EF3340" />
          <rect y="9" width="24" height="9" fill="#FFFFFF" />
          <circle cx="5.5" cy="4.5" r="2.6" fill="#FFFFFF" />
          <circle cx="6.7" cy="4.5" r="2.1" fill="#EF3340" />
        </svg>
      );
    case "+880": // Bangladesh
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="18" fill="#006A4E" />
          <circle cx="10.5" cy="9" r="4.5" fill="#F42A41" />
        </svg>
      );
    case "+61": // Australia
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="18" fill="#00008B" />
          <rect width="10" height="8" fill="#012169" />
          <path d="M5 0 V8 M0 4 H10" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M5 0 V8 M0 4 H10" stroke="#FF0000" strokeWidth="1" />
          <circle cx="18" cy="5" r="1" fill="#FFFFFF" />
          <circle cx="16" cy="11" r="1" fill="#FFFFFF" />
          <circle cx="20" cy="10" r="1" fill="#FFFFFF" />
          <circle cx="18" cy="14" r="1" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
          <rect width="24" height="18" fill="#0F766E" />
          <circle cx="12" cy="9" r="4" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );
  }
}
