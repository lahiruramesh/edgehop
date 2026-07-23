import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { DeviceConfig, findDevicePaths, openDevice } from './devices.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const devices: DeviceConfig[] = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8')).devices;

const paths = findDevicePaths(devices);
for (const cfg of devices) {
  const path = paths.get(cfg.productId);
  if (!path) {
    console.log(`[${cfg.name}] not connected (pid ${cfg.productId})`);
    continue;
  }
  const open = openDevice(cfg, path);
  if (!open) continue;
  try {
    const { hostCount, currentHost } = open.dev.getHostInfo(open.changeHostIdx);
    console.log(`[${cfg.name}] ${path} — on host ${currentHost + 1} of ${hostCount}${cfg.enabled ? '' : ' (disabled)'}`);
  } finally {
    open.dev.close();
  }
}
