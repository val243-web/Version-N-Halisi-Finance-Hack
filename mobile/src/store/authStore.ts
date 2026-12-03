import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import type { UserProfile } from '../types/contracts';

const REFRESH_KEY = 'foundcredit_refresh_token';
const USER_KEY = 'foundcredit_user_cache';

interface AuthState {
  hydrated: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  hydrate: () => Promise<void>;
  setSession: (payload: {
    accessToken: string;
    refreshToken: string;
    user: UserProfile;
  }) => Promise<void>;
  setUser: (user: UserProfile) => Promise<void>;
  clearSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  hydrated: false,
  accessToken: null,
  refreshToken: null,
  user: null,

  hydrate: async () => {
    try {
      const [refreshToken, userRaw] = await Promise.all([
        SecureStore.getItemAsync(REFRESH_KEY),
        SecureStore.getItemAsync(USER_KEY),
      ]);
      const user = userRaw ? (JSON.parse(userRaw) as UserProfile) : null;
      set({ refreshToken, user, hydrated: true });
    } catch {
      set({ refreshToken: null, user: null, hydrated: true });
    }
  },

  setSession: async ({ accessToken, refreshToken, user }) => {
    await Promise.all([
      SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
    ]);
    set({ accessToken, refreshToken, user, hydrated: true });
  },

  setUser: async (user) => {
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    set({ user });
  },

  clearSession: async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(REFRESH_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
    ]);
    set({ accessToken: null, refreshToken: null, user: null, hydrated: true });
  },
}));
