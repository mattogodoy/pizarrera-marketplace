import Image from 'next/image';

type Size = 'sm' | 'md' | 'lg';

const PIXELS: Record<Size, number> = { sm: 28, md: 48, lg: 72 };
const TEXT: Record<Size, string> = { sm: 'text-xs', md: 'text-base', lg: 'text-xl' };

export function Avatar({
  path,
  name,
  size = 'md',
  className = '',
}: {
  path: string | null | undefined;
  name: string;
  size?: Size;
  className?: string;
}) {
  const px = PIXELS[size];
  const style = { width: px, height: px };
  if (path) {
    return (
      <span
        className={`relative inline-block overflow-hidden rounded-full bg-mint-soft flex-shrink-0 ${className}`}
        style={style}
      >
        <Image
          src={`/${path}`}
          alt={name}
          fill
          sizes={`${px}px`}
          className="object-cover"
        />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden rounded-full bg-mint-soft flex-shrink-0 font-semibold leading-none text-primary ${TEXT[size]} ${className}`}
      style={style}
      aria-hidden
    >
      {initialsOf(name)}
    </span>
  );
}

function initialsOf(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const parts = trimmed.split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
