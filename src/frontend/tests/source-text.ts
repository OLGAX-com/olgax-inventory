/** Removes spaces and line breaks, so a source check does not depend on how the file is formatted. */
export const withoutLayout = (source: string) => source.replace(/\s+/g, '')
