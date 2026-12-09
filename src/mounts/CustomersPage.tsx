import { cardStyle, headingStyle } from "../styles.ts";

export function CustomersPage() {
    return (
        <div style={{ ...cardStyle, maxWidth: "48rem", margin: "1.5rem auto" }}>
            <p style={{ ...headingStyle, fontSize: "1.125rem" }}>Customers</p>
            <p>
                Loyalty customer tools. Customer details are loaded only when a
                customer is selected.
            </p>
        </div>
    );
}
