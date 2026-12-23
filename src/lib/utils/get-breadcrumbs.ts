import { NAV_SECTIONS } from "@/src/config/nav";

export interface Breadcrumb {
  label: string;
  href: string;
}

// Dynamic route segments with no matching sidebar entry get a friendlier label here.
const SEGMENT_LABEL_OVERRIDES: Record<string, string> = {
  edit: "Edit",
};

/*
 * "new" and record ids mean different things in each section, so they are
 * labelled by the section they sit under (the segment before them).
 */
const NEW_LABELS: Record<string, string> = {
  inventory: "Add Car",
  customers: "Add Customer",
  leads: "Add Lead",
  enquiries: "New Enquiry",
  "test-drives": "Book Test Drive",
  sales: "New Deal",
  reservations: "New Reservation",
  offers: "New Campaign",
};

const RECORD_LABELS: Record<string, string> = {
  inventory: "Vehicle",
  customers: "Customer",
  leads: "Lead",
  enquiries: "Enquiry",
  "test-drives": "Test Drive",
  sales: "Deal",
  reservations: "Reservation",
  offers: "Campaign",
  users: "Staff Member",
  documents: "Document",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function findNavLabel(href: string): string | null {
  for (const section of NAV_SECTIONS) {
    const match = section.items.find((item) => item.href === href);
    if (match) return match.label;
  }
  return null;
}

function toTitleCase(segment: string): string {
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function getBreadcrumbs(pathname: string): Breadcrumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Breadcrumb[] = [];

  let path = "";
  segments.forEach((segment, index) => {
    path += `/${segment}`;
    const parent = segments[index - 1] ?? "";
    const label = UUID_PATTERN.test(segment)
      ? (RECORD_LABELS[parent] ?? "Details")
      : segment === "new"
        ? (NEW_LABELS[parent] ?? "New")
        : (findNavLabel(path) ?? SEGMENT_LABEL_OVERRIDES[segment] ?? toTitleCase(segment));
    crumbs.push({ label, href: path });
  });

  return crumbs;
}

export function getPageTitle(pathname: string): string {
  const crumbs = getBreadcrumbs(pathname);
  return crumbs[crumbs.length - 1]?.label ?? "Dashboard";
}
