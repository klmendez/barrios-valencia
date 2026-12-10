"use client";

import { useCallback, useEffect, useState } from "react";
import { PlatformWorkspace } from "../_components/PlatformWorkspace";
import type { PlatformSnapshot } from "@/lib/platform-types";
import { readPlatformSnapshot } from "@/lib/platform-storage";

const STORAGE_KEY = "bv-local-review-v1";

export function LocalReview({ initialSnapshot }: { initialSnapshot: PlatformSnapshot }) {
  const [snapshot, setSnapshot] = useState<PlatformSnapshot | null>(null);
  /* eslint-disable react-hooks/set-state-in-effect -- Restore the isolated browser copy after hydration. */
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      setSnapshot(saved ? readPlatformSnapshot(JSON.parse(saved), initialSnapshot) : initialSnapshot);
    } catch {
      setSnapshot(initialSnapshot);
    }
  }, [initialSnapshot]);
  /* eslint-enable react-hooks/set-state-in-effect */
  const save = useCallback((next: PlatformSnapshot) => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);
  if (!snapshot) return <main className="p-8 text-sm">Preparando revisión local…</main>;
  return <><div className="bg-[#e7edf2] px-4 py-2 text-center text-xs text-[#263e54]">Entorno de revisión local · Los cambios se guardan solo en este navegador</div><PlatformWorkspace cloudSnapshot={snapshot} onCloudSave={save} signedInUser="Juan Valencia" /></>;
}
