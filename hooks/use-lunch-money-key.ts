"use client";

import { useCallback, useEffect, useState } from "react";

const keyName = "lm_api_key";
const disconnected = "paisa:lm:disconnected";

export function useLunchMoneyKey() {
  // null while hydrating, then an empty string when disconnected.
  const [key, setKey] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(keyName);
    const legacy = sessionStorage.getItem(keyName);
    if (!saved && legacy && !localStorage.getItem(disconnected)) {
      localStorage.setItem(keyName, legacy);
    }
    sessionStorage.removeItem(keyName);

    const sync = () => setKey(localStorage.getItem(keyName) ?? "");
    function onStorage(event: StorageEvent) {
      if (
        event.storageArea === localStorage &&
        (event.key === keyName || event.key === null)
      ) {
        sync();
      }
    }
    sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

  const connect = useCallback((token: string) => {
    if (token) {
      localStorage.setItem(keyName, token);
      localStorage.removeItem(disconnected);
    } else {
      // An older tab may still hold a session key when this one disconnects.
      localStorage.setItem(disconnected, "1");
      localStorage.removeItem(keyName);
    }
    sessionStorage.removeItem(keyName);
    setKey(token);
  }, []);

  return [key, connect] as const;
}
