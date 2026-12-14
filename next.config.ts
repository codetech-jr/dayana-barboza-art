import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/',
        has: [{ type: 'host', value: 'dayana-barboza-art\\.vercel\\.app' }],
        destination: 'https://www.dayanabarboza.com/es',
        permanent: true,
      },
      {
        source: '/:path+',
        has: [{ type: 'host', value: 'dayana-barboza-art\\.vercel\\.app' }],
        destination: 'https://www.dayanabarboza.com/:path+',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: '.*\\.vercel\\.app' }],
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
