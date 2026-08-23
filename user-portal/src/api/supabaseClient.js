// =====================================================================
// SUPABASE CLIENT
// Ek hi Supabase client instance jo poori app mein reuse hota hai.
// Isko sirf AUTH ke liye use kar rahe hain (Google/Phone/Email login) —
// business data (checklist, scans, etc.) hamesha humare apne backend
// (apiClient) se hi aata/jaata hai, Supabase se nahi.
// =====================================================================
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[Supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set in .env — Google/Phone login will not work until configured.'
  );
}

export const supabase = createClient(supabaseUrl || 'https://placeholder.supabase.co', supabaseAnonKey || 'placeholder-key');
