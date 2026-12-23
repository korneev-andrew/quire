export function bookPath(bookId: string): string {
  return `/book/${bookId}`;
}

export function bookIdFromParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return "";
  return /^[1-9]\d*$/.test(raw) ? raw : "";
}
