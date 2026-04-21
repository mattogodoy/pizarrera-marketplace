import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-text-muted/10 py-6 text-center text-xs text-text-muted">
      <div className="mx-auto max-w-5xl px-4">
        <Link href="/terms" className="mx-2 hover:text-primary">
          Términos
        </Link>
        ·
        <Link href="/privacy" className="mx-2 hover:text-primary">
          Privacidad
        </Link>
      </div>
    </footer>
  );
}
