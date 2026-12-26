export class Ble {
  scan(on: boolean): void;
  connect(addr: string): void;
  disconnect(): void;
  read(handle: number): Promise<unknown>;
  write(handle: number, value: Uint8Array): Promise<unknown>;
  subscribe(handle: number, on: boolean): Promise<unknown>;
  requestMtu(mtu?: number): void;
  add(addr: string): void;
}
export const PROP: { READ: number; WRITE_NO_RESPONSE: number; WRITE: number; NOTIFY: number; INDICATE: number };
export function parseAdv(bytes: Uint8Array): { type: number; data: Uint8Array }[];
export function uuidText(bytes: Uint8Array): string;
