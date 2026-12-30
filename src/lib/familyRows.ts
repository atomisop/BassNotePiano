/**
 * Families on the People list (2026-12-30, the owner: "make it look like they're together ... a link, a chain"). Parents and the kids
 * they manage are kept next to each other and joined by one rail with a chain mark. Pure: the page hands in the rows already in name
 * order and the accepted parent links between them.
 */

export interface FamilyMark {
  /** Where the row sits in its family's block, so the rail can start, run and end. */
  position: "first" | "middle" | "last";
  role: "parent" | "kid";
  /** "Parent of Yosef and Sara" or "Kid of Dawit". First names only: the full names are on the rows beside it. */
  line: string;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const listOf = (names: string[]) => (names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * Puts every family together, parents first and then their kids, where its first member stood in the list. People with no link on
 * the list keep their place and get no mark. A link to someone who is not on the list (a filter hid them) joins nobody.
 */
export function groupFamilies<T extends { id: string; label: string }>(rows: T[], links: { parentId: string; childId: string }[]): (T & { family?: FamilyMark })[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const live = links.filter((l) => byId.has(l.parentId) && byId.has(l.childId) && l.parentId !== l.childId);
  if (live.length === 0) return rows;

  // Everyone joined by a link, directly or through someone else (two parents of one kid, one parent of two kids), is one family.
  const root = new Map<string, string>();
  const find = (id: string): string => {
    let at = id;
    while (root.has(at) && root.get(at) !== at) at = root.get(at)!;
    return at;
  };
  for (const l of live) {
    for (const id of [l.parentId, l.childId]) if (!root.has(id)) root.set(id, id);
    const a = find(l.parentId), b = find(l.childId);
    if (a !== b) root.set(b, a);
  }
  const parents = new Set(live.map((l) => l.parentId));
  const kidsOf = new Map<string, string[]>();
  const parentsOf = new Map<string, string[]>();
  for (const l of live) {
    kidsOf.set(l.parentId, [...(kidsOf.get(l.parentId) ?? []), l.childId]);
    parentsOf.set(l.childId, [...(parentsOf.get(l.childId) ?? []), l.parentId]);
  }
  const names = (ids: string[]) => listOf([...new Set(ids)].map((id) => firstName(byId.get(id)!.label)));

  const families = new Map<string, T[]>();
  for (const row of rows) {
    if (!root.has(row.id)) continue;
    const key = find(row.id);
    families.set(key, [...(families.get(key) ?? []), row]);
  }

  const out: (T & { family?: FamilyMark })[] = [];
  const placed = new Set<string>();
  for (const row of rows) {
    if (!root.has(row.id)) {
      out.push(row);
      continue;
    }
    const key = find(row.id);
    if (placed.has(key)) continue;
    placed.add(key);
    // Parents first, then kids; each side keeps the order the list already had.
    const members = families.get(key)!;
    const block = [...members.filter((m) => parents.has(m.id)), ...members.filter((m) => !parents.has(m.id))];
    block.forEach((m, i) => {
      const isParent = parents.has(m.id);
      out.push({
        ...m,
        family: {
          position: i === 0 ? "first" : i === block.length - 1 ? "last" : "middle",
          role: isParent ? "parent" : "kid",
          line: isParent ? `Parent of ${names(kidsOf.get(m.id) ?? [])}` : `Kid of ${names(parentsOf.get(m.id) ?? [])}`,
        },
      });
    });
  }
  return out;
}
