import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: root,
  serverExternalPackages: ['mongoose'],
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_TRANSCRIBE_PATH:
      process.env.NEXT_PUBLIC_TRANSCRIBE_PATH
      || (process.env.NODE_ENV === 'production' ? '/api/transcribe' : '/hirelens-ws/transcribe'),
  },
};

export default nextConfig;