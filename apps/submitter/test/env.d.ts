// Types for the `cloudflare:test` module of @cloudflare/vitest-plugin, narrowed to what the
// submitter's tests use (the plugin's own declarations need @cloudflare/workers-types, which this
// repo does not add as a dependency). Tests cast `env` to the Worker's SubmitterEnv.
declare module 'cloudflare:test' {
  export const env: unknown;
  export const SELF: {
    fetch(input: string | URL | Request, init?: RequestInit): Promise<Response>;
  };
  export function runDurableObjectAlarm(stub: unknown): Promise<boolean>;
  export function createExecutionContext(): ExecutionContext;
  export function runInDurableObject<R>(
    stub: unknown,
    callback: (
      instance: unknown,
      state: {
        storage: {
          get<T>(key: string): Promise<T | undefined>;
          list<T = unknown>(): Promise<Map<string, T>>;
          put(key: string, value: unknown): Promise<void>;
          setAlarm(scheduledTime: number): Promise<void>;
        };
      },
    ) => R | Promise<R>,
  ): Promise<R>;
}
