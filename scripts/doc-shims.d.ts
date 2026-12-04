// Declarations for the doc check of the parts of Tauri the documentation's code blocks import. Tauri is not a
// dependency of this package (invoke is typed structurally), so these stand in for @tauri-apps/api 2.x.
declare module '@tauri-apps/api/core' {
  export function invoke<T = unknown>(command: string, args?: Record<string, unknown>): Promise<T>;
}
declare module '@tauri-apps/api/event' {
  export function listen<T>(event: string, handler: (event: { payload: T }) => void): Promise<() => void>;
}
