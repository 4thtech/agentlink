/** A tint picked from the name, so a person keeps their colour on every page (no image, no key). */
export function tintOf(name: string): string {
  let tint = 0;
  for (const ch of name) tint = (tint * 31 + (ch.codePointAt(0) ?? 0)) % 2;
  return String(tint);
}
