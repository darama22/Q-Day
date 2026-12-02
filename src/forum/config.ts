/**
 * Forum back end. Leave both empty for demo mode (posts stay in the visitor's browser).
 * To make the forum shared and live, create a free Supabase project, run
 * docs/forum-supabase.sql in its SQL editor and paste the project URL and the *anon public*
 * key here (both are meant to be public; security comes from Row Level Security).
 * Never put the service_role key in this file.
 */
export const FORUM_CONFIG = {
  supabaseUrl: 'https://hdkxlryxohvgzsniqrvw.supabase.co',
  // publishable key (public by design; access is limited by the Row Level Security policies)
  supabaseAnonKey: 'sb_publishable_yCiCUmUK0-7UBnVjhmvc8g_wydH6-b_',
};
