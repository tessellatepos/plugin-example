import { defineConfig } from "vite";
import { tessellatePlugin } from "@tessellatepos/plugin-sdk/vite";

// better-auth is not bundled into dist/index.js. The backend already has it,
// and the PIN method has to run on the same better-auth instance the host
// builds, so the import resolves against the backend's copy.
export default defineConfig({
    plugins: [tessellatePlugin()],
    environments: {
        ssr: {
            resolve: { external: ["better-auth"] },
        },
    },
});
