import os from 'node:os';
import { createBackendApp } from './app.ts';
import { env } from './config/env.ts';

const app = createBackendApp();

function getLanIpv4Addresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.')) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

app.listen(env.port, '0.0.0.0', () => {
  console.log(`FoundCredit Backend API listening on http://localhost:${env.port}/api/v1/health`);
  for (const ip of getLanIpv4Addresses()) {
    console.log(`  LAN / Expo Go : http://${ip}:${env.port}/api/v1`);
  }
});
