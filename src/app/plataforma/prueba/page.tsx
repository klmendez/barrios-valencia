import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { initialPlatformSnapshot } from "@/lib/platform-defaults";
import { readPlatformSnapshot } from "@/lib/platform-storage";
import { LocalReview } from "./review";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  let snapshot;
  try {
    const content = await readFile(path.join(process.cwd(), ".local-data", "platform-review.json"), "utf8");
    snapshot = readPlatformSnapshot(JSON.parse(content), initialPlatformSnapshot);
  } catch {
    return <main className="p-8 text-sm">Los datos de revisión local todavía no están preparados.</main>;
  }
  return <LocalReview initialSnapshot={snapshot} />;
}
