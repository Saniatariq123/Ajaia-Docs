import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_key!
  );
}