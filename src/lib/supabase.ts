import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').toString().trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').toString().trim();

// Valores de fallback para evitar crash fatal durante a inicialização se as chaves não estiverem no Secrets
const safeUrl = supabaseUrl || 'https://placeholder-url.supabase.co';
const safeKey = supabaseAnonKey || 'placeholder-key';

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'ERRO CRÍTICO: Configuração do Supabase ausente. O app não funcionará corretamente. ' +
    'Por favor, adicione VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no painel de Secrets.'
  );
}

export const isConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce'
  }
});
