import type { Ble } from "./ble.mjs";
export class Network {
  bluetooth: Ble;
  router: { on: boolean; wan: boolean; ssid: string; password: string; rssi: number };
  setRouter(change: Partial<Network["router"]>): void;
  setWall(seconds: number): void;
  powerOn(offMs?: number): void;
  pass(ms: number): void;
  next(ns: number): number;
}
