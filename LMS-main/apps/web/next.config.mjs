/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@lms/shared-types', '@lms/design-tokens', '@lms/api-client'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const apiOrigin = (process.env.INTERNAL_API_ORIGIN || 'http://127.0.0.1:4000').replace(
      /\/+$/,
      ''
    );
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
