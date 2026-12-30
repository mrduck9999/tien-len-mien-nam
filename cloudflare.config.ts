import { bindings, defineConfig } from "cf/config";

// Supply the existing D1 identifier through the Cloudflare build environment.
// Fail closed rather than create or bind an unintended database.
const databaseId = process.env.TIENLEN_D1_ID;
if (!databaseId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(databaseId)) {
  throw new Error("Set TIENLEN_D1_ID to the existing D1 database UUID.");
}
export default defineConfig({
  worker: {
    name: "tien-len-mien-nam",
    entrypoint: "./worker/index.js",
    compatibilityDate: "2026-12-29",
    workersDev: true,
    previewUrls: false,
    observability: { enabled: false },
    env: { DB: bindings.d1({ id: databaseId, name: "tien-len-mien-nam-v5" }) },
  },
});
