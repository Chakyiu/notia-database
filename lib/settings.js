/** What the plugin does until the user changes it. */
export const DEFAULTS = {
  folder: "",
  openOnDatabase: true,
};

/**
 * @param {unknown} data
 * @returns {{ folder: string, openOnDatabase: boolean }}
 */
export function settingsFrom(data) {
  const source = /** @type {{ folder?: unknown, openOnDatabase?: unknown }} */ (
    data !== null && typeof data === "object" ? data : {}
  );
  return {
    folder: typeof source.folder === "string" ? source.folder : DEFAULTS.folder,
    openOnDatabase:
      typeof source.openOnDatabase === "boolean" ? source.openOnDatabase : DEFAULTS.openOnDatabase,
  };
}
