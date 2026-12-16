import Image from "next/image";

export function BrandMark({
  className = "brand-mark",
  size = 24,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <span className={className} aria-hidden="true">
      <Image
        src="/brand/mark-dark.png"
        alt=""
        width={size}
        height={size}
        className="brand-img brand-img-dark"
        priority
        decoding="async"
        unoptimized
      />
      <Image
        src="/brand/mark-light.png"
        alt=""
        width={size}
        height={size}
        className="brand-img brand-img-light"
        loading="lazy"
        decoding="async"
        unoptimized
      />
    </span>
  );
}

export function BrandLockup({ width = 164 }: { width?: number }) {
  const darkHeight = Math.round((width * 628) / 857);
  const lightHeight = Math.round((width * 746) / 954);
  return (
    <span className="brand-lockup">
      <Image
        src="/brand/logo-dark.png"
        alt="Imperiial Software Solutions — Build, Scale, Together"
        width={width}
        height={darkHeight}
        className="brand-lockup-img brand-img-dark"
        loading="lazy"
        decoding="async"
        unoptimized
      />
      <Image
        src="/brand/logo-light.png"
        alt="Imperiial Software Solutions — Build, Scale, Together"
        width={width}
        height={lightHeight}
        className="brand-lockup-img brand-img-light"
        loading="lazy"
        decoding="async"
        unoptimized
      />
    </span>
  );
}
