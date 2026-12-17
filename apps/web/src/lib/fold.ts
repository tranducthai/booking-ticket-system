/** Lower-case and strip Vietnamese accents ("Thể thao" → "the thao"), so a search typed without accents still matches. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
}
