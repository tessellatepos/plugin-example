import { useEffect, useState, type FormEvent } from "react";
import { PIN_PROVIDER_ID } from "../pin.ts";
import { cardStyle, keyStyle } from "../styles.ts";

const MAX_DIGITS = 8;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "del"];

/**
 * Mount: AUTH_METHOD — the PIN pad on the login screen.
 *
 * The host renders every AUTH_METHOD component, enabled or not, so this
 * asks the public provider list first and draws nothing until the owner has
 * enabled the method in Settings.
 *
 * Signing in posts to the better-auth endpoint the plugin's betterAuthPlugin
 * adds. The plugin client has no host auth client, so it calls the route
 * directly with fetch. On success the page reloads so the app picks up the
 * new session.
 */
export function PinPad() {
    const [enabled, setEnabled] = useState(false);
    const [email, setEmail] = useState("");
    const [pin, setPin] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        fetch("/api/v1/auth-providers/public", { credentials: "include" })
            .then((res) => (res.ok ? res.json() : []))
            .then((list: { id: string }[]) => {
                if (!cancelled) {
                    setEnabled(list.some((p) => p.id === PIN_PROVIDER_ID));
                }
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    if (!enabled) return null;

    function press(key: string) {
        if (key === "clear") setPin("");
        else if (key === "del") setPin((p) => p.slice(0, -1));
        else setPin((p) => (p.length < MAX_DIGITS ? p + key : p));
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setError("");
        setBusy(true);
        try {
            const res = await fetch("/api/v1/auth/pin/sign-in", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, pin }),
            });
            if (res.ok) {
                window.location.assign("/");
                return;
            }
            const body = (await res.json().catch(() => ({}))) as {
                message?: string;
            };
            setError(body.message ?? "Sign-in failed");
            setPin("");
        } catch {
            setError("Could not reach the server");
        } finally {
            setBusy(false);
        }
    }

    return (
        <form
            onSubmit={submit}
            style={cardStyle}
            data-plugin="signin-example">
            <p style={{ fontWeight: 600 }}>Sign in with PIN</p>
            <input
                type="email"
                autoComplete="username"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
            />
            <input
                type="password"
                readOnly
                aria-label="PIN"
                value={"•".repeat(pin.length)}
                placeholder="PIN"
            />
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: "0.375rem",
                }}>
                {KEYS.map((key) => (
                    <button
                        key={key}
                        type="button"
                        style={keyStyle}
                        onClick={() => press(key)}>
                        {key === "del" ? "⌫" : key === "clear" ? "C" : key}
                    </button>
                ))}
            </div>
            <button
                type="submit"
                disabled={busy || pin.length < 4 || !email}>
                {busy ? "Signing in…" : "Sign in"}
            </button>
            {error && <p role="alert">{error}</p>}
        </form>
    );
}
