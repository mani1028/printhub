import { invoke } from "@tauri-apps/api/core";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type PrinterInfo = { name: string; status: string; is_default: boolean };
export type ServerStatus = { running: boolean; address: string; url: string; port: number; inbox: string };
export type PrintResult = { submitted: boolean; physical_confirmed: boolean; message: string };

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!inTauri) throw new Error("Desktop app only — this action runs in the installed Windows/macOS app.");
  return invoke<T>(cmd, args);
}

export const listPrinters = () => call<PrinterInfo[]>("list_printers");
export const getLocalIp = () => call<string>("get_local_ip");
export const startServer = (args: { port: number; token: string; shopName: string; pricingEnabled: boolean; bwRate: number; colourRate: number; minimumOrder: number }) =>
  call<ServerStatus>("start_local_server", args);
export const stopServer = () => call<ServerStatus>("stop_local_server");
export const serverStatus = () => call<ServerStatus>("local_server_status");
export const saveDocument = (name: string, dataBase64: string) => call<string>("save_document", { name, dataBase64 });
export const printFile = (args: { path: string; printer: string; copies: number; duplex: boolean }) =>
  call<PrintResult>("print_file", args);
