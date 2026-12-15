/**
 * Hides `setImmediate` and `scheduler` from the global scope while bcryptjs's module runs; see
 * `bcryptjs.ts`. Importing this module hides them, and `restoreImmediate` puts them back.
 */
const HIDDEN = ['setImmediate', 'scheduler'] as const;

const scope = globalThis as Record<string, unknown>;
const saved = HIDDEN.filter((name) => name in scope).map((name) => [name, scope[name]] as const);
for (const [name] of saved) delete scope[name];

export function restoreImmediate() {
  for (const [name, value] of saved) scope[name] = value;
}
