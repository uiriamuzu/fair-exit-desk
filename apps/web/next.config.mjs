import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export default {
  ...(process.env.NEXT_PUBLIC_DESK_BASE_PATH?{output:'export',basePath:process.env.NEXT_PUBLIC_DESK_BASE_PATH,trailingSlash:true}:{}),
  allowedDevOrigins: ["127.0.0.1"],
  agentRules: false,
  // A cold mint lookup walks every pool page and can take several minutes.
  experimental: { agentUpgrade: false, proxyTimeout: 600_000 },
  outputFileTracingRoot: root,
  webpack(config) {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
    };
    return config;
  },
  async rewrites() {
    if(process.env.NEXT_PUBLIC_DESK_BASE_PATH)return [];
    return [
      {
        source: "/pricing/:path*",
        destination:
          (process.env.DEPTH_API_URL || "http://127.0.0.1:8787") + "/:path*",
      },
    ];
  },
};
