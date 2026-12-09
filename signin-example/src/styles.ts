import type { CSSProperties } from "react";

// Tailwind classes only exist in the host's CSS if the host itself uses
// them, so plugin UI is styled inline.
export const cardStyle: CSSProperties = {
    display: "grid",
    gap: "0.5rem",
    padding: "0.75rem",
    borderRadius: "0.5rem",
    border: "1px solid rgb(59 130 246 / 0.35)",
    background: "rgb(59 130 246 / 0.08)",
    fontSize: "0.875rem",
    lineHeight: 1.4,
};

export const keyStyle: CSSProperties = {
    padding: "0.75rem 0",
    borderRadius: "0.375rem",
    border: "1px solid currentColor",
    background: "transparent",
    color: "inherit",
    fontSize: "1.125rem",
    cursor: "pointer",
};
