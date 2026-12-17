import type { NextConfig } from "next";

// Server-only (no NEXT_PUBLIC_), e.g. https://pulse-server-g89f.onrender.com
const API_PROXY_TARGET = process.env.API_PROXY_TARGET;

const nextConfig: NextConfig = {
  // The browser calls /api/v1/* on our own origin; Next forwards it to the
  // backend server-side. Same-origin → no CORS check in the browser.
  async rewrites() {
    if (!API_PROXY_TARGET) return [];
    return [
      {
        source: "/api/v1/:path*",
        destination: `${API_PROXY_TARGET}/api/v1/:path*`,
      },
    ];
  },
  experimental: {
    // The proxy above gives up after 30 s by default, but running the AI
    // analysis (POST /forms/{id}/analysis) can take a minute or more while
    // the ML service wakes up. Matches RUN_TIMEOUT_MS in insights-api.ts.
    proxyTimeout: 150_000,
  },
  // Who may show our pages inside an <iframe>. Only our own site — so
  // nobody can put the sign-in or admin pages in a hidden frame and trick
  // people into clicking (clickjacking) — EXCEPT the feedback widget,
  // /embed/*, which exists to be framed by any site. When two rules set
  // the same header, the later one wins, so /embed's rule comes last.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }],
      },
      {
        source: "/embed/:path*",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }],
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
