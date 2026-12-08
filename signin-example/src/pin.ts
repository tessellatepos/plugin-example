/** Id of the PIN sign-in method. The login screen checks it before showing the pad. */
export const PIN_PROVIDER_ID = "signin-example-pin";

/** A PIN is 4 to 8 digits. Anything else is refused before any lookup. */
export const PIN_PATTERN = /^\d{4,8}$/;

export function isValidPin(value: unknown): value is string {
    return typeof value === "string" && PIN_PATTERN.test(value);
}
