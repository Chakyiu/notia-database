const STUB = new URL("./notia-stub.mjs", import.meta.url).href;

/** @param {string} specifier @param {object} context @param {(s: string, c: object) => Promise<object>} next */
export async function resolve(specifier, context, next) {
  if (specifier === "notia") return { url: STUB, shortCircuit: true };
  return next(specifier, context);
}
