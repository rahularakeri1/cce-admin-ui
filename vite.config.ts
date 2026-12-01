import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// cce-admin-ui — Vite dev server on :3002, proxying /admin/v1/* to the real
// cce-admin-service on :8085 (no mocking at the network layer in dev — see
// docs/developer-setup.md). /v1/protocol/* goes to the local GATEWAY on :8090 (Milestone 8): the Protocols page
// calls cce-protocol-service through it with the user's token, as it does in a real environment; the gateway
// routes it to the protocol service on :8091 (cce-admin-service/scripts/run-gateway-local.sh).
// MSW is used only inside unit tests (U4, see vitest.config.ts).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  cacheDir: process.env.VITE_CACHE_DIR ?? "node_modules/.vite", // a second copy needs its own, or the two re-optimise each other's dependencies
  server: {
    // PORT / ADMIN_SERVICE_URL let a second copy run beside the demo one (e.g. a branch against its own admin service)
    port: Number(process.env.PORT ?? 3002),
    proxy: {
      "/admin/v1": process.env.ADMIN_SERVICE_URL ?? "http://localhost:8085",
      "/v1/protocol": "http://localhost:8090",
    },
  },
});
