import { useEffect, useState } from "react";

/** localStorage-backed state. Falls back to memory if storage is unavailable. */
export function usePersistent<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) return { ...initial, ...JSON.parse(raw) } as T;
    } catch {
      /* ignore */
    }
    return initial;
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export function usePersistentList<T>(key: string, max = 500) {
  const [value, setValue] = useState<T[]>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as T[];
    } catch {
      /* ignore */
    }
    return [];
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value.slice(0, max)));
    } catch {
      /* ignore */
    }
  }, [key, value, max]);
  return [value, setValue] as const;
}
