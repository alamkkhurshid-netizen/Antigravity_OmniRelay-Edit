import { useId } from "react";

export function AnimatedGridPattern({
  className = "",
  strokeColor = "rgba(8, 127, 185, 0.10)",
}: {
  className?: string;
  strokeColor?: string;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <defs>
        <pattern
          id={`grid-${id}`}
          width="44"
          height="44"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 44 0 L 0 0 0 44"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1"
          />
        </pattern>
        <radialGradient id={`fade-${id}`} cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`mask-${id}`}>
          <rect width="100%" height="100%" fill={`url(#fade-${id})`} />
        </mask>
      </defs>
      <rect
        width="100%"
        height="100%"
        fill={`url(#grid-${id})`}
        mask={`url(#mask-${id})`}
      />
    </svg>
  );
}
