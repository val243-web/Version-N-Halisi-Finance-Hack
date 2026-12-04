import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  ClipboardList,
  FolderPlus,
  MailCheck,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, ErrorBanner } from '../../src/components/ui/Primitives';
import { getHalisiRiskDisplay } from '../../src/constants/halisiQuestionnaire';
import { mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import {
  formatDateFr,
  formatMoney,
  getProjectProgressPercent,
  getProjectStatusLabel,
} from '../../src/utils/format';

export default function DashboardTab() {
  const router = useRouter();
  const cachedUser = useAuthStore((s) => s.user);
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: mobileApi.getDashboard,
  });

  const user = data?.user ?? cachedUser;
  const firstName = user?.fullName?.split(' ')[0] || 'Entrepreneur';
  const activeCredits = (data?.credits ?? []).filter((c) => c.status === 'ACTIVE');
  const activeBalance = activeCredits.reduce((sum, c) => sum + c.remainingBalance, 0);
  const walletCurrency = activeCredits[0]?.currency ?? 'USD';

  const quickActions = [
    {
      label: 'Nouveau projet',
      icon: <FolderPlus size={20} color={Colors.primary} />,
      onPress: () => router.push('/projects/create'),
    },
    {
      label: 'Demande de crédit',
      icon: <ClipboardList size={20} color={Colors.primary} />,
      onPress: () => router.push('/credit-requests/new'),
    },
    {
      label: 'Suivi',
      icon: <TrendingUp size={20} color={Colors.primary} />,
      onPress: () => router.push('/credits'),
    },
    {
      label: 'Identité',
      icon: <ShieldCheck size={20} color={Colors.primary} />,
      onPress: () => router.push('/identity/enrollment'),
    },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={Colors.primary} />
        }
      >
        {/* Bordeaux Top Header */}
        <View style={styles.headerBlock}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.greeting}>Bonjour, {firstName}</Text>
              <Text style={styles.subGreeting}>Voici un aperçu de votre activité</Text>
            </View>
            <Pressable onPress={() => router.push('/(tabs)/profile')}>
              <Image
                source={require('../../assets/images/entrepreneur_avatar_1796282047457.jpg')}
                style={styles.avatar}
              />
            </Pressable>
          </View>

          <View style={styles.walletCard}>
            <View style={styles.walletLeft}>
              <View style={styles.walletIcon}>
                <Wallet size={20} color={Colors.white} />
              </View>
              <View>
                <Text style={styles.walletLabel}>
                  {activeCredits.length > 0
                    ? 'Solde restant des crédits actifs'
                    : 'Solde disponible (aucun crédit actif)'}
                </Text>
                <Text style={styles.walletValue}>
                  {formatMoney(activeBalance, walletCurrency)}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => router.push('/credits')} style={styles.detailsBtn}>
              <Text style={styles.detailsBtnText}>Détails</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.body}>
          {isError ? (
            <ErrorBanner
              message={getErrorMessage(error, 'Impossible de charger votre tableau de bord.')}
              onRetry={() => void refetch()}
            />
          ) : null}

          {isLoading && !data ? (
            <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 24 }} />
          ) : null}

          {user && !user.phoneVerified ? (
            <Card
              onPress={() =>
                router.push({
                  pathname: '/(auth)/otp',
                  params: { phone: user.phone, email: user.email ?? '' },
                })
              }
              style={styles.identityBanner}
            >
              <MailCheck size={22} color={Colors.warning} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>Vérifiez votre e-mail (code OTP requis)</Text>
                <Text style={styles.bannerDesc}>
                  Validez votre code OTP pour débloquer les projets, la biométrie et les crédits.
                </Text>
              </View>
              <ChevronRight size={20} color={Colors.textMuted} />
            </Card>
          ) : null}

          {!data?.biometric?.enrolled ? (
            <Card
              onPress={() => router.push('/identity/enrollment')}
              style={styles.identityBanner}
            >
              <ShieldCheck size={22} color={Colors.warning} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>Inscription biométrique HALISI requise</Text>
                <Text style={styles.bannerDesc}>
                  Enregistrez votre visage une seule fois pour sécuriser vos demandes de crédit.
                </Text>
              </View>
              <ChevronRight size={20} color={Colors.textMuted} />
            </Card>
          ) : null}

          {/* Quick Actions */}
          <View style={styles.actionsGrid}>
            {quickActions.map((action) => (
              <Pressable
                key={action.label}
                onPress={action.onPress}
                style={styles.actionItem}
              >
                <View style={styles.actionIconBox}>{action.icon}</View>
                <Text style={styles.actionLabel}>{action.label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Mes Projets */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Mes projets</Text>
              <Pressable onPress={() => router.push('/(tabs)/projects')} style={styles.seeAll}>
                <Text style={styles.seeAllText}>Voir tout</Text>
                <ArrowRight size={14} color={Colors.primary} />
              </Pressable>
            </View>

            {(data?.projects ?? []).length === 0 ? (
              <Card style={{ alignItems: 'center', gap: 10 }}>
                <Text style={styles.emptyTitle}>Aucun projet créé pour le moment</Text>
                <Text style={styles.emptyDesc}>
                  Présentez votre activité existante ou votre idée pour évaluer vos besoins financiers.
                </Text>
                <Pressable
                  onPress={() => router.push('/projects/create')}
                  style={styles.inlinePrimaryBtn}
                >
                  <Text style={styles.inlinePrimaryBtnText}>Créer mon premier projet</Text>
                </Pressable>
              </Card>
            ) : (
              (data?.projects ?? []).slice(0, 3).map((project) => {
                const pct = getProjectProgressPercent(project.status);
                return (
                  <Card
                    key={project.id}
                    onPress={() => router.push(`/projects/${project.id}`)}
                    style={styles.projectCard}
                  >
                    <Image
                      source={require('../../assets/images/onboarding_shop_illustration_1796282048142.jpg')}
                      style={styles.projectThumb}
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.projectTitleRow}>
                        <Text style={styles.projectTitle} numberOfLines={1}>
                          {project.name}
                        </Text>
                        <Text style={styles.projectAmount}>
                          {formatMoney(
                            project.financials?.requestedFinancing ?? 0,
                            project.financials?.currency ?? 'USD'
                          )}
                        </Text>
                      </View>
                      <Text style={styles.projectMeta}>
                        {getProjectStatusLabel(project.status)} · {project.location}
                      </Text>
                      <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${pct}%` }]} />
                      </View>
                    </View>
                  </Card>
                );
              })
            )}
          </View>

          {/* Demandes & Évaluations HALISI */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Mes demandes récentes</Text>
            {(data?.creditRequests ?? []).length === 0 ? (
              <Card>
                <Text style={styles.emptyDesc}>
                  Aucune demande de financement soumise. Complétez d’abord votre inscription HALISI.
                </Text>
              </Card>
            ) : (
              (data?.creditRequests ?? []).slice(0, 3).map((req) => {
                const riskDisplay = getHalisiRiskDisplay(req.latestAssessment?.final_risk_level);
                return (
                  <Card
                    key={req.id}
                    onPress={() => router.push(`/evaluation/${req.id}`)}
                    style={styles.requestRow}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.requestAmount}>
                        {formatMoney(req.loanAmountUsd, 'USD')} · {req.projectName || 'Projet'}
                      </Text>
                      <Text style={styles.requestMeta}>
                        Soumise le {formatDateFr(req.submittedAt)}
                      </Text>
                    </View>
                    <View style={[styles.riskBadge, { backgroundColor: riskDisplay.bgColor }]}>
                      <Text style={[styles.riskBadgeText, { color: riskDisplay.color }]}>
                        {riskDisplay.labelFr}
                      </Text>
                    </View>
                  </Card>
                );
              })
            )}
          </View>

          {/* Notifications récentes */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Notifications récentes</Text>
              <Pressable onPress={() => router.push('/(tabs)/notifications')}>
                <Text style={styles.seeAllText}>Tout voir</Text>
              </Pressable>
            </View>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {(data?.recentNotifications ?? []).length === 0 ? (
                <Text style={[styles.emptyDesc, { padding: 16 }]}>Aucune notification récente.</Text>
              ) : (
                (data?.recentNotifications ?? []).slice(0, 3).map((n, index) => (
                  <Pressable
                    key={n.id}
                    onPress={() => router.push('/(tabs)/notifications')}
                    style={[styles.notifItem, index > 0 && styles.notifBorder]}
                  >
                    <Bell
                      size={16}
                      color={n.readAt ? Colors.textMuted : Colors.primary}
                      style={{ marginTop: 2 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.notifTitle} numberOfLines={1}>
                        {n.title}
                      </Text>
                      <Text style={styles.notifMsg} numberOfLines={2}>
                        {n.message}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </Card>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { paddingBottom: 28 },
  headerBlock: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: { fontFamily: Fonts.bold, fontSize: 22, color: Colors.white },
  subGreeting: { fontFamily: Fonts.regular, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.8)',
  },
  walletCard: {
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.lg,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  walletIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletLabel: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.textMuted },
  walletValue: { fontFamily: Fonts.bold, fontSize: 22, color: Colors.text },
  detailsBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  detailsBtnText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.primary },
  body: { padding: Spacing.lg, gap: 20 },
  identityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.warningSoft,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  bannerTitle: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  bannerDesc: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  actionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionItem: { flex: 1, alignItems: 'center', gap: 6 },
  actionIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: Colors.primarySoft,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.text,
    textAlign: 'center',
  },
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seeAllText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.primary },
  emptyTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text, textAlign: 'center' },
  emptyDesc: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center', lineHeight: 18 },
  inlinePrimaryBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radii.md,
  },
  inlinePrimaryBtnText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.white },
  projectCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  projectThumb: {
    width: 58,
    height: 58,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primarySoft,
  },
  projectTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  projectTitle: { flex: 1, fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  projectAmount: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.primary },
  projectMeta: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.border,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: { height: '100%', backgroundColor: Colors.success, borderRadius: 3 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  requestAmount: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  requestMeta: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  riskBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  riskBadgeText: { fontFamily: Fonts.semiBold, fontSize: 11 },
  notifItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14 },
  notifBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  notifTitle: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  notifMsg: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
});
