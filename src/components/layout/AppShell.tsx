"use client";

import { usePathname } from "next/navigation";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPlatform = pathname.startsWith("/plataforma");

  return isPlatform ? <div className="flex-1">{children}</div> : <main className="flex-1 pt-20">{children}</main>;
}
