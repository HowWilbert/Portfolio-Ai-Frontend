import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * The backend origin the browser may call (CSP connect-src). Read at build
 * time, like every NEXT_PUBLIC_* value, so each environment needs its own
 * build.
 */
function apiOrigin(): string | null {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_BASE_URL ?? "").origin;
  } catch {
    return null;
  }
}

/**
 * Content Security Policy without nonces (docs/ADR/0002). The page is
 * statically prerendered, so Next.js's inline bootstrap scripts need
 * 'unsafe-inline'; nonces would force dynamic rendering on every request.
 * The main protections: scripts only from this site, network requests only
 * to this site and the backend, no framing, no plugins.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${apiOrigin() ? ` ${apiOrigin()}` : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Only when the backend is HTTPS: otherwise the browser would rewrite
  // requests to a local http:// backend to https:// and they would fail.
  ...(apiOrigin()?.startsWith("https:") ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  // Don't advertise the framework in an X-Powered-By header.
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Admin uploads go through Server Actions (docs/ADR/0003). This is the
      // hard ceiling: the backend's 10 MB limit plus multipart overhead. The
      // configured ADMIN_MAX_UPLOAD_MB (default 4) is enforced in the app,
      // and Vercel itself caps requests at 4.5 MB.
      bodySizeLimit: "11mb",
    },
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        // The admin area must never appear in search engines (docs/ADR/0003).
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
