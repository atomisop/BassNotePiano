// Which sections of an admin person page start open. Pure, so it is tested without a browser.
//
// The page keeps its six sections and its index (owner decision, docs/ADMIN-PATTERN.md), but on a phone all six open made it 4,000 to
// 5,500px long: there only the first two start open. Each section remembers being opened or closed on this device, by its header.

export const PHONE_OPEN_BY_DEFAULT = 2;

export const personSectionKey = (id: string) => `bnp-person-section:${id}`;

/** `saved` holds what this device remembers per section ("1" open, "0" closed, null nothing yet). */
export function initialOpenSections<T extends string>(ids: readonly T[], opts: { phone: boolean; saved: (id: T) => string | null }): Set<T> {
  const open = new Set<T>();
  ids.forEach((id, i) => {
    const saved = opts.saved(id);
    const byDefault = !opts.phone || i < PHONE_OPEN_BY_DEFAULT;
    if (saved === "1" || (saved === null && byDefault)) open.add(id);
  });
  return open;
}
