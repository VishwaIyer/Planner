const OPENABLE = /\.(html|pdf)$/i;

/** Address of a document in the laptop's `library` folder, or null when the name isn't one. */
export function libraryUrl(fileName: string): string | null {
  const name = fileName.split('#')[0] ?? '';
  return OPENABLE.test(name) ? `/api/library/${encodeURIComponent(name)}` : null;
}
