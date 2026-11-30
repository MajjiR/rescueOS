// npm run dev:https — start the dev server over HTTPS so phones on the same
// Wi-Fi can use the microphone and GPS (browsers only allow those on HTTPS).
//
// Makes a self-signed certificate for this computer's current addresses with
// openssl, without touching the system trust store and without a password.
// A phone shows a certificate warning once; tap "Advanced" and continue.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = path.resolve('certificates'); // git-ignored
const key = path.join(dir, 'dev-key.pem');
const cert = path.join(dir, 'dev-cert.pem');
const stamp = path.join(dir, 'dev-addresses.txt');

const ips = Object.values(os.networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal)
  .map((n) => n.address);
const addresses = ['127.0.0.1', ...ips].join(',');

// a new certificate whenever the computer's addresses change (a different Wi-Fi)
if (!existsSync(cert) || !existsSync(key) || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== addresses) {
  mkdirSync(dir, { recursive: true });
  const conf = path.join(dir, 'dev-openssl.cnf');
  writeFileSync(
    conf,
    [
      '[req]', 'distinguished_name = dn', 'x509_extensions = ext', 'prompt = no',
      '[dn]', 'CN = RescueOS dev',
      '[ext]', 'basicConstraints = CA:FALSE', 'keyUsage = digitalSignature, keyEncipherment', 'extendedKeyUsage = serverAuth',
      `subjectAltName = DNS:localhost, ${addresses.split(',').map((a) => `IP:${a}`).join(', ')}`,
    ].join('\n'),
  );
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30', '-keyout', key, '-out', cert, '-config', conf], { stdio: 'ignore' });
  writeFileSync(stamp, addresses);
  console.log('Made a development certificate for', addresses);
}

const port = process.env.PORT ?? '3000';
console.log('\nOn a phone on the same Wi-Fi, open:');
for (const ip of ips) console.log(`  https://${ip}:${port}/m`);
console.log('and tap through the certificate warning once.\n');

spawn('npx', ['next', 'dev', '--experimental-https', '--experimental-https-key', key, '--experimental-https-cert', cert, '-p', port], { stdio: 'inherit' })
  .on('exit', (code) => process.exit(code ?? 0));
