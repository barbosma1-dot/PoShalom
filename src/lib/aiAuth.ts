import { supabase } from './supabase';

// Cabeçalhos para os endpoints /api/gemini/*: exigem a sessão Supabase do usuário (Authorization: Bearer).
export async function aiHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) headers['Authorization'] = `Bearer ${data.session.access_token}`;
  } catch {
    // sem sessão: o servidor responde 401 e o app mostra o erro normal
  }
  return headers;
}
