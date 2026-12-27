/** Generates a URL-safe lowercase slug matching backend `^[a-z0-9]+(-[a-z0-9]+)*$`. */
export function slugify(input: string, maxLength = 80): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}
