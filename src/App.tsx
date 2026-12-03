/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { useAuthStore } from './client/store/authStore.ts';
import { apiRequest } from './client/services/api.ts';
import { AppShell, type AppRoute } from './client/layouts/AppShell.tsx';
import { OnboardingFlow } from './client/features/onboarding/OnboardingFlow.tsx';
import { AuthFlow } from './client/features/auth/AuthFlow.tsx';
import {
  DashboardScreen,
  type DashboardData,
} from './client/features/dashboard/DashboardScreen.tsx';
import { IdentityScreen } from './client/features/identity/IdentityScreen.tsx';
import {
  ProjectDetailScreen,
  ProjectsListScreen,
  ProjectWizardScreen,
} from './client/features/projects/ProjectsScreen.tsx';
import { CreditRequestScreen } from './client/features/credit-requests/CreditRequestScreen.tsx';
import { EvaluationScreen } from './client/features/evaluation/EvaluationScreen.tsx';
import { CreditsScreen } from './client/features/credits/CreditsScreen.tsx';
import { NotificationsScreen } from './client/features/notifications/NotificationsScreen.tsx';
import { ProfileScreen } from './client/features/profile/ProfileScreen.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15000,
    },
  },
});

const AuthenticatedApp: React.FC = () => {
  const { user, refreshToken, clearSession } = useAuthStore();
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedCreditRequestId, setSelectedCreditRequestId] = useState<string>('');

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiRequest<DashboardData>('/dashboard'),
  });

  const handleNavigate = (
    nextRoute: AppRoute,
    payload?: { projectId?: string; creditRequestId?: string }
  ) => {
    if (payload?.projectId) setSelectedProjectId(payload.projectId);
    if (payload?.creditRequestId) setSelectedCreditRequestId(payload.creditRequestId);
    setRoute(nextRoute);
  };

  const handleLogout = async () => {
    try {
      if (refreshToken) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          auth: false,
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // Clear local session regardless of network outcome
    } finally {
      queryClient.clear();
      clearSession();
    }
  };

  const activeTab: 'dashboard' | 'projects' | 'notifications' | 'profile' =
    route === 'projects' || route === 'project-new' || route === 'project-detail'
      ? 'projects'
      : route === 'notifications'
      ? 'notifications'
      : route === 'profile'
      ? 'profile'
      : 'dashboard';

  const currentUser = dashboardQuery.data?.user ?? user!;

  return (
    <AppShell
      activeTab={activeTab}
      unreadCount={dashboardQuery.data?.unreadNotificationsCount ?? 0}
      userName={currentUser.fullName}
      onNavigate={(r) => handleNavigate(r)}
      onLogout={handleLogout}
    >
      {route === 'dashboard' && (
        dashboardQuery.isLoading || !dashboardQuery.data ? (
          <div className="px-6 py-16 text-center text-sm text-[#777777]">
            Chargement de votre tableau de bord...
          </div>
        ) : (
          <DashboardScreen data={dashboardQuery.data} onNavigate={handleNavigate} />
        )
      )}

      {route === 'identity' && (
        <IdentityScreen onBack={() => handleNavigate('dashboard')} />
      )}

      {route === 'projects' && (
        <ProjectsListScreen
          onBack={() => handleNavigate('dashboard')}
          onNewProject={() => handleNavigate('project-new')}
          onSelectProject={(projectId) =>
            handleNavigate('project-detail', { projectId })
          }
        />
      )}

      {route === 'project-new' && (
        <ProjectWizardScreen
          defaultCurrency={currentUser.preferredCurrency}
          onCancel={() => handleNavigate('projects')}
          onCreated={(projectId) =>
            handleNavigate('project-detail', { projectId })
          }
        />
      )}

      {route === 'project-detail' && selectedProjectId && (
        <ProjectDetailScreen
          projectId={selectedProjectId}
          onBack={() => handleNavigate('projects')}
          onStartCreditRequest={(projectId) =>
            handleNavigate('credit-request', { projectId })
          }
        />
      )}

      {route === 'credit-request' && (
        <CreditRequestScreen
          initialProjectId={selectedProjectId || undefined}
          onBack={() => handleNavigate('dashboard')}
          onSubmitted={(creditRequestId) =>
            handleNavigate('evaluation', { creditRequestId })
          }
        />
      )}

      {route === 'evaluation' && selectedCreditRequestId && (
        <EvaluationScreen
          creditRequestId={selectedCreditRequestId}
          onBack={() => handleNavigate('dashboard')}
          onViewCredits={() => handleNavigate('credits')}
        />
      )}

      {route === 'credits' && (
        <CreditsScreen onBack={() => handleNavigate('dashboard')} />
      )}

      {route === 'notifications' && (
        <NotificationsScreen onBack={() => handleNavigate('dashboard')} />
      )}

      {route === 'profile' && (
        <ProfileScreen
          user={currentUser}
          onBack={() => handleNavigate('dashboard')}
          onNavigate={(r) => handleNavigate(r)}
          onLogout={handleLogout}
        />
      )}
    </AppShell>
  );
};

const RootRouter: React.FC = () => {
  const { accessToken, user, hasSeenOnboarding, markOnboardingSeen } =
    useAuthStore();
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>(
    'register'
  );
  const [showAuth, setShowAuth] = useState(false);

  if (accessToken && user) {
    return <AuthenticatedApp />;
  }

  if (showAuth || hasSeenOnboarding) {
    return (
      <AuthFlow
        initialMode={authInitialMode}
        onBackToOnboarding={() => setShowAuth(false)}
      />
    );
  }

  return (
    <OnboardingFlow
      onStartRegister={() => {
        markOnboardingSeen();
        setAuthInitialMode('register');
        setShowAuth(true);
      }}
      onGoToLogin={() => {
        markOnboardingSeen();
        setAuthInitialMode('login');
        setShowAuth(true);
      }}
    />
  );
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RootRouter />
    </QueryClientProvider>
  );
}
