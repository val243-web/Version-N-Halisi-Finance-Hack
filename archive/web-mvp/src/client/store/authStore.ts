import { create } from 'zustand';
import type { UserProfile } from '../../shared/contracts/index.ts';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  hasSeenOnboarding: boolean;
  setSession: (params: {
    accessToken: string;
    refreshToken: string;
    user: UserProfile;
  }) => void;
  setUser: (user: UserProfile) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  clearSession: () => void;
  markOnboardingSeen: () => void;
}

// Security: Access & refresh tokens remain strictly in memory (never localStorage/sessionStorage).
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  hasSeenOnboarding: false,
  setSession: ({ accessToken, refreshToken, user }) =>
    set({ accessToken, refreshToken, user, hasSeenOnboarding: true }),
  setUser: (user) => set({ user }),
  setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
  clearSession: () => set({ accessToken: null, refreshToken: null, user: null }),
  markOnboardingSeen: () => set({ hasSeenOnboarding: true }),
}));
