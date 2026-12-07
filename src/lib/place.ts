import type { Sector } from "@/types/citytrace";

/**
 * A place, written once and plainly: "Begum Rokeya Sarani Link Road, Central-West".
 *
 * Record locations sometimes already end in a ward ("…, Ward 14") and pages
 * used to add the neighbourhood and ward again, which read as
 * "…, Ward 14 — Central-West, Ward 14". This drops ward-only parts and adds the
 * neighbourhood name only when the location does not already contain it.
 */
export function placeName(location: string, sector?: Pick<Sector, "name"> | null): string {
  const parts = location
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^ward\s+\d+$/i.test(part));
  const base = parts.join(", ");
  if (!sector) return base;
  return base.toLowerCase().includes(sector.name.toLowerCase()) ? base : `${base}, ${sector.name}`;
}

/** The first part of a location ("Begum Rokeya Sarani Link Road"), for headings. */
export function shortPlace(location: string): string {
  return location.split(",")[0]?.trim() || location;
}
