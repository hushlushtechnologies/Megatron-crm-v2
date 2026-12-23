export type GlobalSearchGroupKey =
  "customers" | "leads" | "inventory" | "test-drives" | "sales" | "reservations";

export interface GlobalSearchItem {
  id: string;
  /** Main line, e.g. a customer's name or a car's title. */
  title: string;
  /** Second line: reference number, phone, stock ID, status. */
  subtitle: string;
  href: string;
}

export interface GlobalSearchGroup {
  key: GlobalSearchGroupKey;
  label: string;
  items: GlobalSearchItem[];
  /** The module's own list, pre-filtered with the same term. */
  viewAllHref: string;
}

export interface GlobalSearchResult {
  term: string;
  groups: GlobalSearchGroup[];
  /** True when at least one module could not be searched (the rest still show). */
  partial: boolean;
}
