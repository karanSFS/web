import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    remotePatterns: [],
  },
  transpilePackages: ['antd', '@ant-design/icons', '@ant-design/nextjs-registry'],
};

export default nextConfig;
