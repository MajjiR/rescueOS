import type { NextConfig } from 'next';
import os from 'os';

// Phones on the same Wi-Fi open the dev server by LAN IP; Next blocks dev
// resources for origins it doesn't know, so allow this machine's addresses.
const lanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal)
  .map((n) => n!.address);

const config: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", ...lanIps],
  devIndicators: false,
};

export default config;
