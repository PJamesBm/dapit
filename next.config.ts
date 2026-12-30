import type { NextConfig } from "next";

const config: NextConfig = {
  // These packages run on the server only and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "onnxruntime-node", "phonemizer"],
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // The list of every place in Cebu travels with the code when Dapit goes online.
  outputFileTracingIncludes: { "/**": ["./data/*.gz"] },
  outputFileTracingExcludes: { "/**": ["./.data/**", "./.data-practice/**", "./data/voice/**", "./node_modules/onnxruntime-node/**", "./node_modules/phonemizer/**"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Stops other websites from showing this site inside a frame to trick users.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
        ],
      },
    ];
  },
};
export default config;
