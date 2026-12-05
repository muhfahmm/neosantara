import type { NextConfig } from "next";

const isTauriStaticExport = process.env.NEXT_TAURI_EXPORT === "1";
const apiServerUrl = process.env.API_SERVER_URL?.trim().replace(/\/+$/, "");
const publicApiOrigin = (() => {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim() || apiServerUrl;
  if (!configuredUrl) return "";
  try {
    const url = new URL(configuredUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
})();
const allowedDevOrigins = process.env.NEXT_ALLOWED_DEV_ORIGINS
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean) ?? [];

const cspHeader = `
  default-src 'self';
  script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' data: https://fonts.gstatic.com;
  img-src 'self' data: blob: https://flagcdn.com https://lh3.googleusercontent.com https://*.googleusercontent.com https://www.transparenttextures.com https://api.sandbox.midtrans.com https://api.midtrans.com;
  connect-src 'self' http://localhost:* https://neosantara.com https://*.neosantara.com ${publicApiOrigin} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com https://*.googleapis.com http://127.0.0.1:8000;
  frame-src 'self' https://accounts.google.com https://*.firebaseapp.com;
  frame-ancestors 'none';
  object-src 'none';
  base-uri 'self';
  form-action 'self';
`.replace(/\s{2,}/g, ' ').trim();

const serverOnlyConfig: Partial<NextConfig> = isTauriStaticExport
  ? {}
  : {
      async headers() {
        return [
          {
            source: '/:path*',
            headers: [
              { key: 'Content-Security-Policy', value: cspHeader },
              { key: 'X-Frame-Options', value: 'DENY' },
              { key: 'X-Content-Type-Options', value: 'nosniff' },
              { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
              { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
              { key: 'X-XSS-Protection', value: '1; mode=block' },
            ],
          },
          {
            source: '/images/:path*',
            headers: [
              { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
            ],
          },
          {
            source: '/api/:path*',
            headers: [
              { key: 'Access-Control-Allow-Methods', value: 'GET,OPTIONS,PATCH,DELETE,POST,PUT' },
              { key: 'Access-Control-Allow-Headers', value: 'Authorization, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, If-None-Match' },
              { key: 'Access-Control-Expose-Headers', value: 'ETag, Retry-After' },
              { key: 'Access-Control-Allow-Credentials', value: 'true' },
            ],
          },
        ];
      },
      async rewrites() {
        if (!apiServerUrl) return [];
        return {
          beforeFiles: [
            {
              source: "/api/:path*",
              destination: `${apiServerUrl}/api/:path*`,
            },
          ],
        };
      },
      async redirects() {
        return [
          {
            source: '/game',
            destination: '/',
            permanent: true,
          },
          {
            source: '/pages',
            destination: '/',
            permanent: true,
          },
        ];
      },
    };

const nextConfig: NextConfig = {
  ...serverOnlyConfig,
  output: isTauriStaticExport ? ("export" as const) : ("standalone" as const),
  allowedDevOrigins,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  env: {
    NEXT_PUBLIC_TAURI_ANDROID_HMR_PORT: process.env.TAURI_ANDROID_HMR_PORT ?? "",
  },
  images: {
    // Tauri tidak menjalankan Next image optimizer (`/_next/image`).
    unoptimized: true,
    dangerouslyAllowSVG: true,
  },
  typescript: {
    tsconfigPath: process.env.NEXT_TSCONFIG_PATH ?? "tsconfig.json",
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion'],
    reactDebugChannel: false,
  },
  turbopack: {},
  webpack: (config) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };
    return config;
  },
};

export default nextConfig;
