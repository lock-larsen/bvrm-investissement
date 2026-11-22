import type { NextConfig } from "next";

const config: NextConfig = {
  images: { unoptimized: true },
  async redirects() {
    return [
      { source: "/compte", destination: "/connexion", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
export default config;
