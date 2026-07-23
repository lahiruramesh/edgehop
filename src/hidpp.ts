import HID from 'node-hid';

// HID++ 2.0 over long reports (0x11, 20 bytes).
// We always talk to the per-device hidraw node with device index 0xFF;
// for receiver-paired devices the hid-logitech-dj kernel driver rewrites
// the index to the real slot, and Bluetooth devices use 0xFF natively.
const REPORT_LONG = 0x11;
const LONG_LEN = 20;
const SWID = 0x0e; // arbitrary software id nibble, echoed back in responses

export const FEATURE_ROOT = 0x0000;
export const FEATURE_CHANGE_HOST = 0x1814;

export class HidppError extends Error {}

export class HidppDevice {
  private dev: HID.HID;

  constructor(public readonly path: string, public readonly label: string) {
    // nonExclusive: macOS otherwise opens HID devices in "seize" mode, which
    // requires root and fails with kIOReturnNotPrivileged. No effect elsewhere.
    this.dev = new (HID.HID as any)(path, { nonExclusive: true });
  }

  close(): void {
    try { this.dev.close(); } catch { /* already closed */ }
  }

  private request(featIdx: number, fn: number, params: number[] = [], timeoutMs = 2000): number[] {
    const fnSw = ((fn & 0x0f) << 4) | SWID;
    const msg = new Array(LONG_LEN).fill(0);
    msg[0] = REPORT_LONG;
    msg[1] = 0xff;
    msg[2] = featIdx;
    msg[3] = fnSw;
    params.forEach((p, i) => { msg[4 + i] = p & 0xff; });
    this.dev.write(msg);

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const data = this.dev.readTimeout(Math.max(1, deadline - Date.now())) as number[];
      if (!data || data.length < 6) continue;
      const [rid, , b2, b3, b4, b5] = data;
      if (rid !== 0x10 && rid !== 0x11) continue;
      // HID++ 2.0 error: featIdx byte is 0xFF; HID++ 1.0 / receiver error: 0x8F
      if (b2 === 0xff && b3 === featIdx && b4 === fnSw) {
        throw new HidppError(`${this.label}: HID++ error 0x${b5.toString(16)} on feature index 0x${featIdx.toString(16)}`);
      }
      if (b2 === 0x8f && b3 === featIdx && b4 === fnSw) {
        throw new HidppError(`${this.label}: receiver error 0x${b5.toString(16)} (device offline?)`);
      }
      if (b2 === featIdx && b3 === fnSw) return data.slice(4);
      // anything else is an unrelated event (battery, keypress, ...) — keep reading
    }
    throw new HidppError(`${this.label}: timed out waiting for HID++ response`);
  }

  /** Returns the feature index for a HID++ 2.0 feature id, or 0 if unsupported. */
  getFeatureIndex(featureId: number): number {
    const resp = this.request(FEATURE_ROOT, 0, [(featureId >> 8) & 0xff, featureId & 0xff]);
    return resp[0];
  }

  /** Returns { hostCount, currentHost } (currentHost is 0-based). */
  getHostInfo(changeHostIdx: number): { hostCount: number; currentHost: number } {
    const resp = this.request(changeHostIdx, 0);
    return { hostCount: resp[0], currentHost: resp[1] };
  }

  /**
   * Switches the device to the given 0-based host slot. Fire-and-forget: the
   * device drops off this machine the moment it processes the command, so no
   * response ever arrives and waiting for one only adds latency.
   */
  setCurrentHost(changeHostIdx: number, host: number): void {
    const fnSw = (1 << 4) | SWID;
    const msg = new Array(LONG_LEN).fill(0);
    msg[0] = REPORT_LONG;
    msg[1] = 0xff;
    msg[2] = changeHostIdx;
    msg[3] = fnSw;
    msg[4] = host & 0xff;
    this.dev.write(msg);
  }
}
