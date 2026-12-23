import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export const configured = Boolean(url && key && !url.includes('TVOJ-PROJEKAT'));

export const supabase = createClient(
  configured ? url! : 'http://localhost',
  configured ? key! : 'missing',
);
