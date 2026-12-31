import { useEffect } from "react";

const KEY = "np_reloaded";
const MIN_GAP_MS = 60_000; // old and new servers can overlap during an update; don't reload back and forth

/** Reloads the page once the server runs a newer version, but never while something is typed in. */
export function useAutoReload(loaded: string, running: string | undefined, checkedAt: Date | undefined) {
  useEffect(() => {
    if (!loaded || !running || running === loaded) return;
    if ([...document.querySelectorAll("input")].some((input) => input.value)) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY)) < MIN_GAP_MS) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return; // without storage, a reload loop couldn't be prevented
    }
    location.reload();
  }, [loaded, running, checkedAt]); // checkedAt: look again after every refresh of the data
}
