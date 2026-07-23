import HID from 'node-hid';
import { HidppDevice, FEATURE_CHANGE_HOST } from './hidpp.js';

export type EdgeTarget = 'next' | 'prev' | number | null;

export interface DeviceConfig {
  name: string;
  productId: string; // hex, e.g. "405e"
  enabled: boolean;
  /** Per-device targets, overriding the global "edges" setting. */
  edges?: { left?: EdgeTarget; right?: EdgeTarget };
}

const RECEIVER_PIDS = new Set([0xc52b, 0xc52f, 0xc531, 0xc532, 0xc534, 0xc548]);

/** Finds the hidraw path for each configured Logitech device (one path per device). */
export function findDevicePaths(configs: DeviceConfig[]): Map<string, string> {
  const paths = new Map<string, string>();
  const all = HID.devices().filter(d => d.vendorId === 0x046d && d.path && !RECEIVER_PIDS.has(d.productId));
  for (const cfg of configs) {
    const pid = parseInt(cfg.productId, 16);
    const match = all.find(d => d.productId === pid);
    if (match?.path) paths.set(cfg.productId, match.path);
  }
  return paths;
}

export interface OpenDevice {
  cfg: DeviceConfig;
  dev: HidppDevice;
  changeHostIdx: number;
}

// The feature table of a device never changes, so remember the Change Host
// feature index across switches to save a round trip.
const featureIdxCache = new Map<string, number>();

/** Opens a device and resolves its Change Host feature index. Returns null if unavailable. */
export function openDevice(cfg: DeviceConfig, path: string): OpenDevice | null {
  let dev: HidppDevice;
  try {
    dev = new HidppDevice(path, cfg.name);
  } catch (err) {
    console.error(`[${cfg.name}] cannot open ${path}: ${(err as Error).message}`);
    return null;
  }
  try {
    let changeHostIdx = featureIdxCache.get(cfg.productId);
    if (changeHostIdx === undefined) {
      changeHostIdx = dev.getFeatureIndex(FEATURE_CHANGE_HOST);
      if (changeHostIdx !== 0) featureIdxCache.set(cfg.productId, changeHostIdx);
    }
    if (changeHostIdx === 0) {
      console.error(`[${cfg.name}] does not support the Change Host feature (0x1814)`);
      dev.close();
      return null;
    }
    return { cfg, dev, changeHostIdx };
  } catch (err) {
    console.error(`[${cfg.name}] ${(err as Error).message}`);
    dev.close();
    return null;
  }
}
