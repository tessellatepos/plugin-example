import type { PluginContext } from "@tessellatepos/plugin-sdk";
import { PLUGIN_NAME, type SummaryResponse } from "../loyalty.ts";
import { cardStyle, headingStyle } from "../styles.ts";
import { usePluginApi } from "../usePluginApi.ts";

/**
 * Mount: CUSTOMER_PANEL — a panel beside the customer attached to the cart.
 *
 * `context.customer` is the host's view of that customer. It is undefined
 * when no customer is attached, and the panel renders nothing then. The
 * summary is keyed by customer id so switching customers never shows the
 * previous customer's points.
 */
export function CustomerPanel({ context }: { context: PluginContext }) {
    const customerId = context.customer?.id;
    if (!customerId) return null;

    return (
        <div
            style={cardStyle}
            data-plugin={PLUGIN_NAME}>
            <p style={headingStyle}>Loyalty</p>
            <CustomerSummary
                key={customerId}
                context={context}
                customerId={customerId}
            />
        </div>
    );
}

function CustomerSummary({
    context,
    customerId,
}: {
    context: PluginContext;
    customerId: string;
}) {
    const summary = usePluginApi<SummaryResponse>(
        context.api,
        `/api/customers/${encodeURIComponent(customerId)}/summary`,
    );

    if (summary.status === "loading") return <p>Loading…</p>;
    if (summary.status === "error") return <p>{summary.message}</p>;
    return (
        <p>
            {summary.data.points} points across {summary.data.orders} orders.
        </p>
    );
}
