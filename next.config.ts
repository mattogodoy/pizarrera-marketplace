import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n.ts');

const config: NextConfig = {
  // Bundles a self-contained server into .next/standalone for the Docker runtime stage.
  output: 'standalone',
};

export default withNextIntl(config);
