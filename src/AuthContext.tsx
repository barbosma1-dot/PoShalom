import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { supabase, isConfigured } from './lib/supabase';
import { UserProfile, UserRole } from './types';
import { User } from '@supabase/supabase-js';
import { getGoogleData, isPlaceholderName } from './googleProfile';
import { Loader2 } from 'lucide-react';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAuthReady: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; message: string }>;
  register: (email: string, password: string, name: string) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  joinSector: (code: string) => Promise<{ success: boolean; message: string }>;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isRegionalCoord: boolean;
  isMissionCoord: boolean;
  isSectorCoord: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Tarefa 01: o papel de administrador vem SOMENTE de profiles.role no banco (nunca de e-mail no navegador).

// Tarefa 07: SSO por código de uso único (?sso_code=). O código vale 60 s e não é token de sessão.
function takeSSOCode(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('sso_code');
  if (!code) return null;
  url.searchParams.delete('sso_code');
  window.history.replaceState({}, document.title, url.toString()); // remove da barra antes de qualquer chamada
  return code;
}

function extractSSOTokens() {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.substring(1);
  const query = window.location.search.substring(1);
  
  const parseParams = (str: string) => {
    const params = new URLSearchParams(str);
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    return { access_token, refresh_token };
  };

  const hashParams = parseParams(hash);
  if (hashParams.access_token && hashParams.refresh_token) {
    return hashParams;
  }

  const queryParams = parseParams(query);
  if (queryParams.access_token && queryParams.refresh_token) {
    return queryParams;
  }

  return null;
}

function cleanURLTokens() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  
  if (url.searchParams.has('access_token')) {
    url.searchParams.delete('access_token');
  }
  if (url.searchParams.has('refresh_token')) {
    url.searchParams.delete('refresh_token');
  }
  
  if (url.hash) {
    const hashStr = url.hash.substring(1);
    const hashParams = new URLSearchParams(hashStr);
    if (hashParams.has('access_token')) {
      hashParams.delete('access_token');
    }
    if (hashParams.has('refresh_token')) {
      hashParams.delete('refresh_token');
    }
    const newHash = hashParams.toString();
    url.hash = newHash ? `#${newHash}` : '';
  }

  window.history.replaceState({}, document.title, url.toString());
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const userRef = React.useRef<User | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      setIsAuthReady(true);
      return;
    }

    const handleSSOAndSessionCheck = async () => {
      try {
        const ssoCode = takeSSOCode();
        if (ssoCode) {
          const resp = await fetch('/api/sso/redeem', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: ssoCode }),
          });
          if (!resp.ok) throw new Error('SSO: código inválido ou expirado');
          const { token_hash } = await resp.json();
          const { data, error } = await supabase.auth.verifyOtp({ token_hash, type: 'magiclink' });
          if (error) throw error;
          if (data.session?.user) {
            userRef.current = data.session.user;
            setUser(data.session.user);
            await fetchProfile(data.session.user.id);
            return;
          }
        }
      } catch (err) {
        console.error("SSO: Falha ao autenticar via código:", err);
      }

      try {
        // Legado (tokens na URL): mantido por compatibilidade até o Portal migrar (Tarefa 08 remove).
        const tokens = extractSSOTokens();
        if (tokens?.access_token && tokens?.refresh_token) {
          console.log("SSO: Detectados tokens de SSO. Autenticando...");
          const { data, error } = await supabase.auth.setSession({
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token
          });
          
          if (error) {
            throw error;
          }
          
          cleanURLTokens();
          console.log("SSO: Autenticado com sucesso via SSO.");
          if (data.session?.user) {
            userRef.current = data.session.user;
            setUser(data.session.user);
            await fetchProfile(data.session.user.id);
            return;
          }
        }
      } catch (err) {
        console.error("SSO: Falha ao autenticar via SSO:", err);
        cleanURLTokens(); // Limpa mesmo se falhar para não expor os tokens
      }

      // Se não houver SSO ou falhar, verifica a sessão normal
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const currentUser = session?.user ?? null;
        userRef.current = currentUser;
        setUser(currentUser);
        if (currentUser) {
          await fetchProfile(currentUser.id);
        } else {
          setLoading(false);
          setIsAuthReady(true);
        }
      } catch (err) {
        console.error("Erro na sessão inicial:", err);
        setLoading(false);
        setIsAuthReady(true);
      }
    };

    handleSSOAndSessionCheck();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      const currentUser = session?.user ?? null;
      userRef.current = currentUser;
      setUser(currentUser);
      
      if (currentUser) {
        fetchProfile(currentUser.id);
      } else {
        setProfile(null);
        setLoading(false);
        setIsAuthReady(true);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && error.code === 'PGRST116') {
        // Perfil não encontrado. Vamos tentar criar um básico se tivermos os dados do usuário.
        if (userRef.current) {
          const email = userRef.current.email || '';
          const g = getGoogleData(userRef.current);
          const name = g.name || userRef.current.user_metadata?.full_name || email.split('@')[0];

          const { data: newData, error: createError } = await supabase
            .from('profiles')
            .upsert({
              id: userId,
              email,
              display_name: name,
              ...(g.photo ? { photo_url: g.photo } : {})
            })
            .select()
            .single();

          if (!createError && newData) {
            const mappedProfile: UserProfile = {
              uid: newData.id,
              email: newData.email,
              displayName: newData.display_name,
              photoURL: newData.photo_url,
              role: newData.role as UserRole,
              regionalId: newData.regional_id,
              missionId: newData.mission_id,
              allowedSectors: newData.allowed_sectors || [],
              area: newData.area ?? null
            };
            setProfile(mappedProfile);
          }
        }
        setLoading(false);
        setIsAuthReady(true);
      } else if (data) {
        // Perfil existente + login Google: preenche SOMENTE o que estiver vazio (nunca sobrescreve)
        try {
          const g = getGoogleData(userRef.current);
          if (g.hasGoogle) {
            const patch: Record<string, string> = {};
            if (g.photo && !String(data.photo_url || '').trim()) patch.photo_url = g.photo;
            if (g.name && isPlaceholderName(data.display_name, data.email)) patch.display_name = g.name;
            if (Object.keys(patch).length) {
              const { error: gErr } = await supabase.from('profiles').update(patch).eq('id', userId);
              if (!gErr) Object.assign(data, patch);
            }
          }
        } catch (e) {
          console.error('Não foi possível preencher o perfil com os dados do Google:', e);
        }
        const mappedProfile: UserProfile = {
          uid: data.id,
          email: data.email,
          displayName: data.display_name,
          photoURL: data.photo_url,
          role: data.role as UserRole,
          regionalId: data.regional_id,
          missionId: data.mission_id,
          allowedSectors: data.allowed_sectors || [],
          area: data.area ?? null
        };
        
        setProfile(mappedProfile);
        setLoading(false);
        setIsAuthReady(true);
      } else {
        setLoading(false);
        setIsAuthReady(true);
      }
    } catch (err) {
      console.error("Erro ao buscar perfil:", err);
      setLoading(false);
      setIsAuthReady(true);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes('Email not confirmed')) {
          throw new Error('E-mail não confirmado. Verifique seu e-mail ou desative a confirmação no Supabase.');
        }
        throw error;
      }
      return { success: true, message: "Login realizado!" };
    } catch (err: any) {
      console.error("Erro no login:", err);
      return { success: false, message: err.message };
    }
  };

  const register = async (email: string, password: string, name: string) => {
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name } }
      });

      if (authError) throw authError;
      if (!authData.user) throw new Error("Erro ao criar usuário");

      // Com sessão (confirmação de e-mail desligada), cria o perfil já. Sem sessão, o banco recusa
      // escritas anônimas: o perfil é criado no primeiro login (fetchProfile). O nível nasce sempre 'user'.
      if (authData.session) {
        const { error: profileError } = await supabase.from('profiles').upsert({
          id: authData.user.id,
          email: email,
          display_name: name
        });

        if (profileError) {
          console.error("Erro ao configurar perfil:", profileError);
          const isFetchError = profileError.message?.includes('fetch') || profileError.message?.includes('NetworkError');
          throw new Error(isFetchError 
            ? "Falha na conexão. Verifique se o Supabase está configurado corretamente nos Secrets." 
            : "Erro ao configurar seu perfil. Tente fazer login.");
        }
      }

      return { 
        success: true, 
        message: authData.session 
          ? "Cadastro realizado!" 
          : "Cadastro realizado! Verifique seu e-mail se necessário." 
      };
    } catch (err: any) {
      console.error("Erro no cadastro:", err);
      return { success: false, message: err.message };
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error("Erro no logout:", err);
    }
  };

  const joinSector = async (code: string): Promise<{ success: boolean; message: string }> => {
    if (!user) return { success: false, message: "Usuário não autenticado" };
    
    try {
      const { data, error } = await supabase.rpc('join_with_code', { code_val: code.toUpperCase() });
      
      if (error) throw error;
      
      // Se sucesso, recarrega o perfil para refletir a nova role no app
      await fetchProfile(user.id);
      
      return data as { success: boolean; message: string };
    } catch (err: any) {
      console.error("Error joining:", err);
      return { success: false, message: err.message || "Erro ao processar código" };
    }
  };

  const isAdmin = useMemo(() => profile?.role === 'admin', [profile]);

  // Mantido por compatibilidade com o App.tsx (que usa "isAdmin || isSuperAdmin"): agora é o mesmo papel do banco.
  const isSuperAdmin = isAdmin;

  const isRegionalCoord = profile?.role === 'regional_coordinator';
  const isMissionCoord = profile?.role === 'mission_coordinator';
  const isSectorCoord = profile?.role === 'sector_coordinator';

  return (
    <AuthContext.Provider value={{ 
      user, profile, loading, isAuthReady, login, register, logout, joinSector, 
      isAdmin, isSuperAdmin, isRegionalCoord, isMissionCoord, isSectorCoord 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
