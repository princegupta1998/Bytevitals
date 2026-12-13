/**
 * ByteVitals brand constants — the single place to change the product's
 * name, tagline and defaults. The company name shown inside the app comes
 * from Settings (seeded as "ByteVitals"); these are the fallbacks.
 */
export const BRAND = {
  name: "ByteVitals",
  product: "ByteVitals",
  tagline: "Websites, stores, AI tools & brands — run from one panel",
  panelLabel: "Operations panel",
  domain: "bytevitals.com",
  invoicePrefix: "BV-",
} as const;

/** "ByteVitals" → "BV", "Pixel Pine Studio" → "PP", "acme" → "AC". */
export function brandInitials(name: string | null | undefined): string {
  const n = (name ?? BRAND.name).trim();
  const words = n.split(/\s+/).filter(Boolean);
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  const caps = n.match(/[A-Z]/g);
  if (caps && caps.length >= 2) return (caps[0] + caps[1]).toUpperCase();
  return n.slice(0, 2).toUpperCase();
}
