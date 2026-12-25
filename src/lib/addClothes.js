// Opens the "Add clothes" and "Edit" panels from anywhere in the app (see AddFlow).
const open = (detail) => window.dispatchEvent(new CustomEvent('capsul_add', { detail }));

/** Add clothes. `from` ('camera' | 'gallery') skips the question and opens that straight away. */
export const openAdd = (from) => open({ from });
export const openEdit = (item) => open({ item });
