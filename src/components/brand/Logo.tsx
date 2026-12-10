import Image from 'next/image';

type LogoProps = {
  variant?: 'icon' | 'wordmark' | 'lockup';
  className?: string;
  inverted?: boolean;
  size?: number;
};

export function Logo({ variant = 'lockup', className = '', inverted = false, size }: LogoProps) {
  const src = inverted ? '/brand/draftly-icon-white.png' : '/brand/draftly-icon-tight.png';

  if (variant === 'icon') {
    const px = size ?? 32;
    return <Image src={src} alt="Draftly" width={px} height={px} className={className} />;
  }

  if (variant === 'wordmark') {
    return (
      <span
        className={`text-[30px] font-extrabold leading-none tracking-[-0.035em] ${className}`}
        style={{ color: inverted ? '#FFFFFF' : '#0F1222' }}
      >
        Draftly
      </span>
    );
  }

  const px = size ?? 28;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Image src={src} alt="" width={px} height={px} />
      <span
        className="text-[20px] font-extrabold tracking-[-0.03em]"
        style={{ color: inverted ? '#FFFFFF' : '#0F1222' }}
      >
        Draftly
      </span>
    </span>
  );
}
