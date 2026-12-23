"use server";

import { createClient } from "@/src/lib/supabase/server";
import { getMySalesPermissions } from "@/src/lib/supabase/sales-permissions";
import { buildLeadListQuery } from "@/src/lib/supabase/lead-list-query";
import { buildTestDriveListQuery } from "@/src/lib/supabase/test-drive-queries";
import { buildSalesListQuery } from "@/src/lib/supabase/sales-list-queries";
import { buildReservationListQuery } from "@/src/lib/supabase/reservation-queries";
import { phoneDigitsForSearch } from "@/src/lib/utils/test-drive-list-filters";
import type { GlobalSearchGroup, GlobalSearchItem, GlobalSearchResult } from "@/src/lib/types/global-search";

/*
|--------------------------------------------------------------------------
| GLOBAL SEARCH (top bar)
|--------------------------------------------------------------------------
|
| One term, searched across the main modules at once, a few matches each.
|
| Every query runs with the signed-in user's own session, so row-level
| security decides what they can see exactly as it does on each module's own
| page (e.g. someone without sales.view_all only finds their own deals).
| Deals and reservations are also skipped outright for people without
| sales.view / reservations.view, matching those pages' own gates.
|
| Leads, test drives, deals and reservations reuse each module's list-query
| builder, so "what global search matches" and "what the module's own search
| box matches" are the same definition.
*/

const PER_GROUP = 5;
const MIN_LENGTH = 2;

/** Characters with meaning inside a PostgREST .or() filter or an ilike pattern. */
function cleanTerm(raw: string): string {
  return raw
    .replace(/[%,()\\*"]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function compact(parts: Array<string | null | undefined>): string {
  return parts.filter((part) => part && String(part).trim() !== "").join(" · ");
}

type Row = Record<string, unknown>;
const str = (row: Row, key: string) => (row[key] == null ? "" : String(row[key]));

export async function globalSearchAction(rawTerm: string): Promise<GlobalSearchResult> {
  const term = cleanTerm(typeof rawTerm === "string" ? rawTerm : "");
  if (term.length < MIN_LENGTH) return { term, groups: [], partial: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { term, groups: [], partial: false };

  const sales = await getMySalesPermissions(supabase);
  const like = `%${term}%`;
  const q = encodeURIComponent(term);
  /*
   * Phones are stored as +9715XXXXXXXX, so a local "0559876321" would never
   * match as typed. Deals, reservations and test drives already match on
   * digits without the leading zero; customers and leads do the same here.
   */
  const phoneDigits = phoneDigitsForSearch(term);

  const customers = supabase
    .from("customer_profiles")
    .select("id, full_name, customer_number, phone, email")
    .is("archived_at", null)
    .or(
      [
        `full_name.ilike.${like}`,
        `customer_number.ilike.${like}`,
        `email.ilike.${like}`,
        `phone.ilike.${like}`,
        ...(phoneDigits ? [`phone.ilike.%${phoneDigits}%`] : []),
      ].join(","),
    )
    .order("updated_at", { ascending: false })
    .limit(PER_GROUP);

  const leads = buildLeadListQuery(supabase, { search: term })
    .order("created_at", { ascending: false })
    .limit(PER_GROUP);

  const inventory = supabase
    .from("cars")
    .select("id, display_title, stock_id, manufacturing_year")
    .is("archived_at", null)
    .or(`display_title.ilike.${like},stock_id.ilike.${like},vin.ilike.${like}`)
    .order("created_at", { ascending: false })
    .limit(PER_GROUP);

  const testDrives = buildTestDriveListQuery(supabase, {
    columns: "id, test_drive_number, customer_name, vehicle_title, status",
    search: term,
  })
    .order("scheduled_start", { ascending: false })
    .limit(PER_GROUP);

  const deals = sales.view
    ? buildSalesListQuery(supabase, {
        columns: "id, deal_number, customer_name, vehicle_title, status",
        search: term,
      })
        .order("updated_at", { ascending: false })
        .limit(PER_GROUP)
    : null;

  const reservations = sales.reservationsView
    ? buildReservationListQuery(supabase, {
        columns: "id, reservation_number, customer_name, vehicle_title, status",
        search: term,
        tab: "all",
      })
        .order("requested_at", { ascending: false })
        .limit(PER_GROUP)
    : null;

  const [c, l, i, t, d, r] = await Promise.all([
    customers,
    leads,
    inventory,
    testDrives,
    deals ?? Promise.resolve(null),
    reservations ?? Promise.resolve(null),
  ]);

  let partial = false;
  const rowsOf = (
    res: { data: unknown; error: { message?: string } | null } | null,
    label: string,
  ): Row[] => {
    if (!res) return [];
    if (res.error) {
      console.error(`globalSearchAction ${label} error: ${JSON.stringify(res.error)}`);
      partial = true;
      return [];
    }
    return (res.data ?? []) as Row[];
  };

  const groups: GlobalSearchGroup[] = [];
  const push = (group: Omit<GlobalSearchGroup, "items">, items: GlobalSearchItem[]) => {
    if (items.length > 0) groups.push({ ...group, items });
  };

  push(
    { key: "customers", label: "Customers", viewAllHref: `/admin/customers?q=${q}` },
    rowsOf(c, "customers").map((row) => ({
      id: str(row, "id"),
      title: str(row, "full_name") || "Unnamed customer",
      subtitle: compact([str(row, "customer_number"), str(row, "phone"), str(row, "email")]),
      href: `/admin/customers/${str(row, "id")}`,
    })),
  );

  push(
    { key: "leads", label: "Leads", viewAllHref: `/admin/leads?q=${q}` },
    rowsOf(l, "leads").map((row) => ({
      id: str(row, "id"),
      title: str(row, "customer_name") || "Lead",
      subtitle: compact([str(row, "lead_number"), str(row, "vehicle_title"), str(row, "stage_name")]),
      href: `/admin/leads/${str(row, "id")}`,
    })),
  );

  push(
    { key: "inventory", label: "Inventory", viewAllHref: `/admin/inventory?q=${q}` },
    rowsOf(i, "inventory").map((row) => ({
      id: str(row, "id"),
      title: str(row, "display_title") || "Vehicle",
      subtitle: compact([str(row, "stock_id"), str(row, "manufacturing_year")]),
      href: `/admin/inventory/${str(row, "id")}`,
    })),
  );

  push(
    { key: "test-drives", label: "Test drives", viewAllHref: `/admin/test-drives?q=${q}` },
    rowsOf(t, "test drives").map((row) => ({
      id: str(row, "id"),
      title: str(row, "customer_name") || "Test drive",
      subtitle: compact([str(row, "test_drive_number"), str(row, "vehicle_title"), str(row, "status")]),
      href: `/admin/test-drives/${str(row, "id")}`,
    })),
  );

  push(
    { key: "sales", label: "Deals", viewAllHref: `/admin/sales?q=${q}` },
    rowsOf(d, "deals").map((row) => ({
      id: str(row, "id"),
      title: str(row, "customer_name") || "Deal",
      subtitle: compact([str(row, "deal_number"), str(row, "vehicle_title"), str(row, "status")]),
      href: `/admin/sales/${str(row, "id")}`,
    })),
  );

  push(
    { key: "reservations", label: "Reservations", viewAllHref: `/admin/reservations?tab=all&q=${q}` },
    rowsOf(r, "reservations").map((row) => ({
      id: str(row, "id"),
      title: str(row, "customer_name") || "Reservation",
      subtitle: compact([str(row, "reservation_number"), str(row, "vehicle_title"), str(row, "status")]),
      href: `/admin/reservations/${str(row, "id")}`,
    })),
  );

  return { term, groups, partial };
}
