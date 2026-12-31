import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@sipaling/shared', '@sipaling/config'],
};

export default nextConfig;
