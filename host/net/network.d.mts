export class Network {
  router: { on: boolean; ssid: string; password: string; rssi: number };
  setRouter(change: Partial<Network["router"]>): void;
  setWall(seconds: number): void;
  powerOn(offMs?: number): void;
  pass(ms: number): void;
  next(ns: number): number;
}
