"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { applyPrefs, defaultPrefs, loadPrefs, savePrefs, type Prefs } from "@/lib/prefs";

type PrefsContextValue = {
  prefs: Prefs;
  setPrefs: (next: Prefs | ((current: Prefs) => Prefs)) => void;
  ready: boolean;
};

const PrefsContext = createContext<PrefsContextValue | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const next = loadPrefs();
    setPrefs(next);
    applyPrefs(next);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    applyPrefs(prefs);
    savePrefs(prefs);
  }, [prefs, ready]);

  const value = useMemo(() => ({ prefs, setPrefs, ready }), [prefs, ready]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  const value = useContext(PrefsContext);
  if (!value) throw new Error("PrefsProvider is missing");
  return value;
}
