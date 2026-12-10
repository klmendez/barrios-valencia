import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.includes("/src/lib/") && /^\.\/[^.]+$/.test(specifier)) return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
});
const { driveUploadChunkBytes, driveUploadKeyInput } = await import("../src/lib/platform-drive-documents.ts");
const { uploadCaseDocumentToDrive } = await import("../src/lib/case-drive-browser.ts");
hooks.deregister();

test("sube un archivo en fragmentos para Vercel y recupera un fragmento ya confirmado por Drive", async (context) => {
  const file = new File([Buffer.alloc(driveUploadChunkBytes + 101, 42)], "Expediente.pdf", { type: "application/pdf" });
  const category = "Otros";
  const caseId = "BV-12345678";
  const documented = { document: { id: "D-drive-demo", caseId }, revision: 25 };
  const key = createHash("sha256").update(driveUploadKeyInput(caseId, file.name, category)).update(Buffer.from(await file.arrayBuffer())).digest("hex");
  const steps = [];
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, request) => {
    assert.equal(url, "/api/plataforma/documentos");
    assert.equal(request.headers.Authorization, "Bearer demo");
    if (request.method === "POST") {
      const data = JSON.parse(request.body);
      assert.equal(data.uploadKey, key);
      assert.equal(data.size, file.size);
      steps.push("inicio");
      return Response.json({ uploadToken: "demo" });
    }
    assert.equal(request.method, "PUT");
    assert.equal(request.headers["X-BV-Upload-Token"], "demo");
    const offset = request.headers["X-BV-Upload-Offset"];
    if (offset === undefined) {
      steps.push("consulta de progreso");
      return Response.json({ nextOffset: driveUploadChunkBytes });
    }
    if (offset === "0") {
      assert.equal(request.body.size, driveUploadChunkBytes);
      steps.push("primer fragmento");
      return Response.json({ error: "Conexión interrumpida" }, { status: 502 });
    }
    assert.equal(offset, String(driveUploadChunkBytes));
    assert.equal(request.body.size, 101);
    steps.push("último fragmento");
    return Response.json(documented);
  };
  assert.deepEqual(await uploadCaseDocumentToDrive({ Authorization: "Bearer demo" }, caseId, file, category), documented);
  assert.deepEqual(steps, ["inicio", "primer fragmento", "consulta de progreso", "último fragmento"]);
});
