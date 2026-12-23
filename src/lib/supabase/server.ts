import "server-only";

import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

async function createBaseClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },

        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // This can happen when called from a Server Component
            // that cannot modify cookies.
          }
        },
      },
    },
  );
}

/*
 * Asked once per page load, then reused.
 *
 * Rendering one admin page used to ask Supabase "who is signed in?" about
 * nine times (the layout gate, each permission helper, each query module)
 * and fetch the same permission keys three times — every one a separate
 * round trip of roughly 250 ms, which is most of why pages took 1–2 s.
 *
 * React's cache() keeps one answer for the duration of a single server
 * render. Outside a render (server actions, route handlers) it does not
 * memoise, so those still ask fresh each time, exactly as before.
 */
type ServerClient = Awaited<ReturnType<typeof createBaseClient>>;

const getUserOncePerRender = cache(async () => {
  const client = await createBaseClient();
  return client.auth.getUser();
});

const getMyPermissionsOncePerRender = cache(async () => {
  const client = await createBaseClient();
  const { data, error } = await client.rpc("get_my_permissions");
  return { data, error };
});

export async function createClient(): Promise<ServerClient> {
  const client = await createBaseClient();

  const originalGetUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = ((jwt?: string) =>
    jwt ? originalGetUser(jwt) : getUserOncePerRender()) as typeof client.auth.getUser;

  const originalRpc = client.rpc.bind(client);
  client.rpc = ((fn: string, args?: unknown, options?: unknown) =>
    fn === "get_my_permissions" && args === undefined && options === undefined
      ? getMyPermissionsOncePerRender()
      : (originalRpc as (f: string, a?: unknown, o?: unknown) => unknown)(
          fn,
          args,
          options,
        )) as typeof client.rpc;

  return client;
}
