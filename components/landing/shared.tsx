import Link from "next/link";

export const Mark = () => (
  <div className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#111111] border border-white/15 shadow-sm overflow-hidden">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img
      src="/brand/logos/synthycon-symbol-reverse.svg"
      alt="Synthycon"
      className="w-5 h-5 object-contain"
    />
  </div>
);

export const Logo = ({ reverse = false }: { reverse?: boolean }) => (
  <Link href="/" className="flex items-center gap-2 group">
    <div className="relative h-8 w-[148px] overflow-hidden flex items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={reverse ? "/brand/logos/synthycon-logo-reverse.svg" : "/brand/logos/synthycon-logo.svg"}
        alt="Synthycon"
        className="object-contain w-full h-full"
      />
    </div>
  </Link>
);
