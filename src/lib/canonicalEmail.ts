/**
 * One inbox, one identity, for the once-per-person free trial. Gmail ignores dots and everything after a plus in the part before
 * the @, so a.b+1@gmail.com and ab@gmail.com are the same inbox. Almost every other provider (Outlook, iCloud, Proton, Fastmail,
 * Yahoo and company domains) also delivers name+anything@ to name@, so a plus tag is dropped at every domain: it only ever gave
 * the same person a "new" address for a second trial. Dots are dropped for Gmail only, because at any other domain a dot can be
 * a different person.
 */
export function canonicalEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const at = clean.lastIndexOf("@");
  if (at === -1) return clean;
  const domain = clean.slice(at + 1);
  const withoutTag = clean.slice(0, at).split("+")[0];
  if (domain !== "gmail.com" && domain !== "googlemail.com") return `${withoutTag}@${domain}`;
  return `${withoutTag.replace(/\./g, "")}@gmail.com`;
}

/** True for the two domains Google itself runs mail for, where it is the authority on which addresses share one inbox. */
export function isGoogleMailDomain(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  return domain === "gmail.com" || domain === "googlemail.com";
}

/**
 * Whether two addresses may be treated as ONE inbox when someone proves one of them (Google sign-in). The trial's canonicalEmail is
 * too loose for that: it drops plus tags at every domain, and at a company or school domain name+x@ can be its own mailbox, so a
 * person who owns name+x@ would reach name@'s account. Only at Gmail, where Google decides delivery, do dots and plus tags never
 * make a different person; everywhere else only the exact address counts.
 */
export function sameInboxForSignIn(a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (x === y) return true;
  return isGoogleMailDomain(x) && isGoogleMailDomain(y) && canonicalEmail(x) === canonicalEmail(y);
}
