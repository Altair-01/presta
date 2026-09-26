'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@presta/types';
import { optionsCookies } from './cookies';

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/** Client du navigateur : la session vit dans des cookies, lus aussi par le serveur. */
export function supabaseNavigateur() {
  client ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookieOptions: optionsCookies },
  );
  return client;
}
