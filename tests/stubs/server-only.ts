/**
 * Test stub for Next's `server-only` marker package.
 *
 * `server-only` exists purely to make the bundler fail if server code is
 * imported into a client bundle; it has no runtime behaviour. Vitest runs
 * outside Next's resolver, so it is aliased to this empty module, letting
 * pure domain logic in `src/server/**` be unit-tested directly.
 */
export {};
