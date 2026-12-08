import {
    PluginUIMountPoint,
    type FrontendPlugin,
} from "@tessellatepos/plugin-sdk";
import { CheckoutFooter } from "./mounts/CheckoutFooter.tsx";
import { CustomerPanel } from "./mounts/CustomerPanel.tsx";
import { DashboardWidget } from "./mounts/DashboardWidget.tsx";
import { LedgerPage } from "./mounts/LedgerPage.tsx";
import { CustomersPage } from "./mounts/CustomersPage.tsx";
import { LoyaltySidebar } from "./mounts/LoyaltySidebar.tsx";
import { ReceiptPoints } from "./mounts/ReceiptPoints.tsx";
import { SettingsCard } from "./mounts/SettingsCard.tsx";

/**
 * Client entry. The frontend's PluginLoader import()s the built bundle
 * (dist/client.js) and calls this once with a FrontendPlugin. Each
 * `register("ui", …)` places a component at one of the host's mount points.
 * Every component receives `{ context }`: the cart, order, settings,
 * navigate, and this plugin's scoped API client.
 */
export default function register(plugin: FrontendPlugin) {
    plugin.register("ui", {
        mount: PluginUIMountPoint.CART_SIDEBAR,
        component: LoyaltySidebar,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.CHECKOUT_FOOTER,
        component: CheckoutFooter,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.RECEIPT_EXTRA,
        component: ReceiptPoints,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.SETTINGS_TAB,
        label: "Loyalty",
        component: SettingsCard,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.DASHBOARD_WIDGET,
        component: DashboardWidget,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.PAGE,
        path: "",
        label: "Ledger",
        component: LedgerPage,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.PAGE,
        path: "customers",
        label: "Customers",
        component: CustomersPage,
    });
    plugin.register("ui", {
        mount: PluginUIMountPoint.CUSTOMER_PANEL,
        component: CustomerPanel,
    });
}
