import 'server-only';
import { supabaseService } from '@/lib/supabase/admin';

// E-mailadresser ligger i auth.users og kan kun læses med service-role. Kun kaldt fra personalesider.
export async function loadEmails(): Promise<Map<string, string> | null> {
  try {
    const svc = supabaseService();
    const map = new Map<string, string>();
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return map.size ? map : null;
      data.users.forEach((u) => { if (u.email) map.set(u.id, u.email); });
      if (data.users.length < 1000) break;
    }
    return map;
  } catch {
    return null;
  }
}
