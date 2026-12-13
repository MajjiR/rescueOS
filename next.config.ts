import type { NextConfig } from 'next';
import os from 'os';

// Phones on the same Wi-Fi open the dev server by LAN IP; Next blocks dev
// resources for origins it doesn't know, so allow this machine's addresses.
const lanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal)
  .map((n) => n!.address);

const config: NextConfig = {
  output: 'standalone', // small self-contained server for Docker
  allowedDevOrigins: ["127.0.0.1", ...lanIps],
  devIndicators: false,
  // the demo runs the same engine in the visitor's browser, where these do not exist
  turbopack: { resolveAlias: Object.fromEntries(['pg', 'os', 'node:fs', 'node:path'].map((m) => [m, { browser: './lib/demo/none.ts' }])) },
  // the RDS certificate is read at runtime, so ship it with every server route
  outputFileTracingIncludes: { '/**': ['./lib/rds-ca.pem'] },
  async rewrites() {
    // some MCP clients ask for the resource metadata under the resource path
    return [{ source: '/.well-known/oauth-protected-resource/:path*', destination: '/.well-known/oauth-protected-resource' },
            { source: '/.well-known/oauth-authorization-server/:path*', destination: '/.well-known/oauth-authorization-server' }];
  },
  async redirects() {
    return [{ source: '/dashboard', destination: '/rescue', permanent: false }];
  },
};

export default config;
