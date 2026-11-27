export const PROCA_SUPABASE_URL = "https://nqjsultnmiaphekgboeq.supabase.co";
export const PROCA_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_1I35hNa1b0up9roor4UR7A_vaW5foGs";

export const ACCESSUG_SUPABASE_URL = "https://iotmozwesvmieqvsonov.supabase.co";
export const ACCESSUG_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4dKiWSMcl6wCe5Nn6m0mcQ_Vi8HiSZZ";

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || PROCA_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || PROCA_SUPABASE_PUBLISHABLE_KEY;
  return { url, key };
}
