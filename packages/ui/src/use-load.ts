import { useEffect, useState } from "react";

/** Loads a value whenever `deps` change; the last one stays until the next arrives (or when a load failed). */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let live = true;
    load().then(
      (next) => {
        if (live) setValue(next);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, deps);
  return value;
}
