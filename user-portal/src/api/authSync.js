// =====================================================================
// AUTH SYNC HELPER
// Supabase se login hone ke baad (Google/Phone), yeh function hamare
// APNE backend ko batata hai "yeh insaan authenticate ho chuka hai" —
// backend Company/User profile find/create karta hai aur hamara apna
// app-level JWT wapas deta hai (jo baaki saare API calls use karenge).
// =====================================================================
import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export async function syncWithBackend(supabaseAccessToken, onboardingData) {
  const res = await axios.post(
    `${BASE_URL}/api/user/auth/supabase-sync`,
    onboardingData || {},
    { headers: { Authorization: `Bearer ${supabaseAccessToken}` } }
  );
  return res.data; // { isNewUser, needsOnboarding, token, user, company }
}
