import { createClient } from "@supabase/supabase-js";

const url = "https://gnpyohyvbuegxyawimia.supabase.co";
const key =
  "sb_publishable_VRLgIqFZbb8ENjbqY4ijpw_5OrazDC6" ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export const supabase = createClient(url || "http://localhost", key || "missing");
