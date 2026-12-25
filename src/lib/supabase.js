import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://edhyaeulpflazycfgpdq.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_3cTKC6sjiBz8VwjmO_i58g_4gPwOcCM';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Only for "Continue with Google" in the phone app. The answer comes back through a link, which
 * another app could catch. This way (PKCE) the link holds just a one-time code that is worthless
 * without the secret kept on this phone. The website keeps the usual way.
 */
export const GOOGLE_KEY = 'capsul-google';
let google = null;
export const googleClient = () =>
  (google ||= createClient(supabaseUrl, supabaseAnonKey, {
    auth: { flowType: 'pkce', storageKey: GOOGLE_KEY, autoRefreshToken: false, detectSessionInUrl: false },
  }));
