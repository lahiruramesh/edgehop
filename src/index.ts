import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import { createInterface } from 'readline';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { DeviceConfig, EdgeTarget, findDevicePaths, openDevice } from './devices.js';

interface Config {
  dwellMs: number;
  cooldownMs: number;
  edges: { left: EdgeTarget; right: EdgeTarget };
  devices: DeviceConfig[];
}

type Edge = 'left' | 'right';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const config: Config = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8'));

const LAYER_SHELL_PRELOAD = '/usr/lib/x86_64-linux-gnu/libgtk4-layer-shell.so.0';

function spawnEdgeHelper() {
  if (process.platform === 'darwin') {
    return spawn(join(root, 'helper', 'edge-macos'), [], { stdio: ['ignore', 'pipe', 'inherit'] });
  }
  return spawn('python3', [join(root, 'helper', 'edge-windows.py')], {
    env: { ...process.env, LD_PRELOAD: LAYER_SHELL_PRELOAD },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

function resolveTargetHost(edge: 'next' | 'prev' | number, current: number, count: number): number {
  if (edge === 'next') return (current + 1) % count;
  if (edge === 'prev') return (current - 1 + count) % count;
  return edge - 1; // config uses 1-based host numbers, protocol is 0-based
}

function targetFor(cfg: DeviceConfig, edge: Edge): EdgeTarget {
  return cfg.edges?.[edge] ?? config.edges[edge] ?? null;
}

function edgeActive(edge: Edge): boolean {
  return config.devices.some(d => d.enabled && targetFor(d, edge) != null);
}

function switchDevices(edge: Edge): void {
  const enabled = config.devices.filter(d => d.enabled);
  const paths = findDevicePaths(enabled);
  for (const cfg of enabled) {
    const target = targetFor(cfg, edge);
    if (target == null) continue;
    const path = paths.get(cfg.productId);
    if (!path) {
      console.error(`[${cfg.name}] not connected, skipping`);
      continue;
    }
    const open = openDevice(cfg, path);
    if (!open) continue;
    try {
      let host: number;
      if (typeof target === 'number') {
        host = target - 1; // fixed target: no need to query the current host first
      } else {
        const { hostCount, currentHost } = open.dev.getHostInfo(open.changeHostIdx);
        host = resolveTargetHost(target, currentHost, hostCount);
        if (host === currentHost || host < 0 || host >= hostCount) {
          console.log(`[${cfg.name}] already on host ${host + 1} or target out of range, skipping`);
          continue;
        }
      }
      console.log(`[${cfg.name}] switching to host ${host + 1}`);
      open.dev.setCurrentHost(open.changeHostIdx, host);
    } catch (err) {
      console.error(`[${cfg.name}] ${(err as Error).message}`);
    } finally {
      open.dev.close();
    }
  }
}

function reportDevices(): void {
  const enabled = config.devices.filter(d => d.enabled);
  const paths = findDevicePaths(enabled);
  for (const cfg of enabled) {
    const path = paths.get(cfg.productId);
    if (!path) { console.log(`[${cfg.name}] not currently connected`); continue; }
    const open = openDevice(cfg, path);
    if (!open) continue;
    try {
      const { hostCount, currentHost } = open.dev.getHostInfo(open.changeHostIdx);
      console.log(`[${cfg.name}] ${path} — on host ${currentHost + 1} of ${hostCount}`);
    } catch (err) {
      console.error(`[${cfg.name}] ${(err as Error).message}`);
    } finally {
      open.dev.close();
    }
  }
}

function main(): void {
  for (const d of config.devices.filter(d => d.enabled)) {
    console.log(`edgehop: [${d.name}] left->${targetFor(d, 'left')} right->${targetFor(d, 'right')}, dwell ${config.dwellMs}ms`);
  }
  reportDevices();

  const helper = spawnEdgeHelper();
  helper.on('exit', code => {
    console.error(`edge helper exited with code ${code}`);
    process.exit(1); // systemd restarts us
  });

  let dwellTimer: NodeJS.Timeout | null = null;
  let cooldownUntil = 0;

  const rl = createInterface({ input: helper.stdout });
  rl.on('line', line => {
    const [event, edge] = line.trim().split(' ');
    if (event === 'ready') { console.log('edge windows active'); return; }
    if (event === 'error') { console.error(line); return; }
    if (edge !== 'left' && edge !== 'right') return;

    if (event === 'enter') {
      if (!edgeActive(edge) || Date.now() < cooldownUntil) return;
      if (dwellTimer) clearTimeout(dwellTimer);
      dwellTimer = setTimeout(() => {
        dwellTimer = null;
        cooldownUntil = Date.now() + config.cooldownMs;
        console.log(`edge "${edge}" held ${config.dwellMs}ms — switching devices`);
        switchDevices(edge);
      }, config.dwellMs);
    } else if (event === 'leave' && dwellTimer) {
      clearTimeout(dwellTimer);
      dwellTimer = null;
    }
  });

  const shutdown = () => { helper.kill(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
