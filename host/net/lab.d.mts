import type { Network } from "./network.mjs";
export class Lab {
  constructor(options: { wall?: number; seed?: number; packages?: Record<string, Record<string, string>> });
  net: Network;
  packages: Record<string, Record<string, string>>;
  broker: { anonymous: boolean };
  telegram: { say(chat: number, text: string): void };
  models: { up: boolean };
  agent: { ask(ip: string, token: string, text: string): void };
  onChange: () => void;
  release(files: Record<string, string>, version: string, key?: string): void;
  command(id: string, value: boolean | string): void;
  publish(broker: "home" | "public", topic: string, payload: string, retain: boolean): void;
  phoneJoin(password: string): Promise<"gone" | "password" | "address" | null>;
  phoneHome(): void;
  fetch(url: string, options?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<unknown>;
  snapshot(): unknown;
}
