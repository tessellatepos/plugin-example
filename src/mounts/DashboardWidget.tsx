import type { PluginContext } from "@tessellatepos/plugin-sdk";
import { PLUGIN_NAME, type SummaryResponse } from "../loyalty.ts";
import { buttonStyle, cardStyle, headingStyle } from "../styles.ts";
import { usePluginApi } from "../usePluginApi.ts";

/**
 * Mount: DASHBOARD_WIDGET — a card on the owner's dashboard.
 *
 * Shows the same totals as the settings card, from the same /summary route,
 * and links to the ledger page.
 */
export function DashboardWidget({ context }: { context: PluginContext }) {
    const summary = usePluginApi<SummaryResponse>(context.api, "/api/summary");

    return (
        <div
            style={cardStyle}
            data-plugin={PLUGIN_NAME}>
            <p style={headingStyle}>Loyalty</p>
            {summary.status === "loading" && <p>Loading…</p>}
            {summary.status === "error" && <p>{summary.message}</p>}
            {summary.status === "ok" && (
                <p>
                    {summary.data.points} points awarded across{" "}
                    {summary.data.orders} orders.
                </p>
            )}
            <button
                type="button"
                style={buttonStyle}
                onClick={() => context.navigate(`/plugins/${PLUGIN_NAME}`)}>
                View ledger
            </button>
        </div>
    );
}
