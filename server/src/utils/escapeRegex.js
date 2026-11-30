// Escapes regex metacharacters in user-supplied search input before it's used
// to build a RegExp — without this, a crafted search string is both a ReDoS
// vector (e.g. catastrophic backtracking patterns) and can inject unintended
// regex behavior into search matching.
export const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
