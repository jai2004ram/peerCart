import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { registerForPushNotificationsAsync } from '../lib/notifications';
import { Profile } from '../types/database';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId: string) => {
    // Profile fetch is best-effort — never blocks navigation
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*, college:colleges(*)')
        .eq('id', userId)
        .single();

      if (!error && data) {
        setProfile(data as Profile);
      }
      // If error (e.g. tables not yet migrated), we still allow home screen to load
    } catch (e) {
      console.warn('Profile fetch skipped (tables may not be migrated yet):', e);
    }
  };

  useEffect(() => {
    // Always resolve loading quickly based on session alone
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false); // Unblock navigation immediately
      if (session?.user) {
        fetchProfile(session.user.id); // Async, non-blocking
        registerForPushNotificationsAsync(session.user.id);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false); // Always unblock
      if (session?.user) {
        fetchProfile(session.user.id); // Async, non-blocking
        registerForPushNotificationsAsync(session.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  const signOut = async () => {
    if (user) {
      // Clear push token on sign out so another user on same device doesn't receive notifications
      await supabase.from('profiles').update({ push_token: null }).eq('id', user.id);
    }
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ session, user, profile, loading, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
