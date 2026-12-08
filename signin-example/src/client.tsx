import {
    PluginUIMountPoint,
    type FrontendPlugin,
} from "@tessellatepos/plugin-sdk";
import { PinPad } from "./mounts/PinPad.tsx";

/**
 * Client entry. The host calls this once with a FrontendPlugin, and each
 * `register("ui", …)` places a component at a mount point. The OIDC method
 * needs no UI: the host draws its login button from the provider list.
 */
export default function register(plugin: FrontendPlugin) {
    plugin.register("ui", {
        mount: PluginUIMountPoint.AUTH_METHOD,
        component: PinPad,
    });
}
