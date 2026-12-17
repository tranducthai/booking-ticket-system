/**
 * Organizer-written text (RichText's markdown subset) flattened to one line for a short preview:
 * headings dropped (they usually repeat the name), `**` removed, list items joined with commas.
 */
export function plainText(text: string | null | undefined): string {
  if (!text) return "";
  let out = "";
  let prevWasItem = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || /^#{1,6}\s/.test(line)) continue;
    const isItem = /^[-*]\s+/.test(line);
    const content = line.replace(/^[-*]\s+/, "").replace(/\*\*/g, "").trim();
    if (!content) continue;
    out += out ? (isItem && prevWasItem ? ", " : " ") + content : content;
    prevWasItem = isItem;
  }
  return out.replace(/\s+/g, " ").trim();
}
