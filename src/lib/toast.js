/** A short message at the bottom that goes away by itself. `action` is an optional { label, run }. */
export const toast = (text, action) => window.dispatchEvent(new CustomEvent('capsul_toast', { detail: { text, action } }));
