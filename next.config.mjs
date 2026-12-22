/** @type {import('next').NextConfig} */

const nextConfig = {
  distDir: process.env.SC_NEXT_DIST_DIR || ".next",
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  outputFileTracingIncludes: { "/api/presupuestos/*/pdf": ["./public/images/logo-projectes.png"] },
  trailingSlash: false,
  async redirects() {
    return [
      { source: '/propuestas/construccions-germans-moya/admin', destination: '/admin', permanent: true },
      { source: '/propuestas/construccions-germans-moya', destination: '/', permanent: true },
      { source: '/propuestas/construccions-germans-moya/:path*', destination: '/images/:path*', permanent: true },
      { source: '/propuestas', destination: '/', permanent: true },
      { source: '/propuestas/acceso', destination: '/', permanent: true },
    ];
  },
  images: {
    unoptimized: false,
    qualities: [75, 85],
    // Project images are optimized WebP assets and served directly.
    localPatterns: [
      { pathname: "/images/casa-logo.png", search: "" },
      { pathname: "/images/logo-movil.png", search: "" },
      { pathname: '/logo/**' },
      { pathname: '/*.png' },
      { pathname: '/*.jpg' },
      { pathname: '/*.webp' },
      { pathname: '/*.svg' },
    ],
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  webpack: (config, { isServer }) => {
    // Optional local escape hatch for machines with very little free disk.
    if (process.env.SC_BUILD_MEMORY_CACHE === '1') config.cache = false;
    if (!isServer) {
      config.externals = [...(config.externals || []), { canvas: 'canvas' }];
    }
    return config;
  },
}

export default nextConfig;
