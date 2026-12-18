import { createClient } from '@supabase/supabase-js';

// The publishable key is intended for browser use; write access is protected by RLS.
export const supabase = createClient(
  'https://ohekujtztpvkfqwasklv.supabase.co',
  'sb_publishable_u63RK3ja4sZ88Z8tSs1N6A_mdOwTYgW',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
