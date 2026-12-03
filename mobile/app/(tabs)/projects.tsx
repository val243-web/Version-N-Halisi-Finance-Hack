import React from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner } from '../../src/components/ui/Primitives';
import { mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import {
  formatMoney,
  getProjectProgressPercent,
  getProjectStatusLabel,
  getSectorLabel,
} from '../../src/utils/format';

export default function ProjectsTab() {
  const router = useRouter();
  const { data: projects = [], isError, error, isRefetching, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: mobileApi.listProjects,
  });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Mes projets</Text>
        <Pressable onPress={() => router.push('/projects/create')} style={styles.addBtn}>
          <Plus size={18} color={Colors.white} />
          <Text style={styles.addBtnText}>Nouveau</Text>
        </Pressable>
      </View>

      <FlatList
        data={projects}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          isError ? (
            <ErrorBanner
              message={getErrorMessage(error, 'Impossible de charger vos projets.')}
              onRetry={() => void refetch()}
            />
          ) : null
        }
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={Colors.primary} />
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', gap: 12, marginTop: 24 }}>
            <Text style={styles.emptyTitle}>Aucun projet entrepreneurial</Text>
            <Text style={styles.emptyDesc}>
              Créez un projet avec capital existant ou à partir d’une idée pour préparer votre
              demande de financement.
            </Text>
            <Button
              title="Créer un projet"
              onPress={() => router.push('/projects/create')}
              style={{ width: '100%' }}
            />
          </Card>
        }
        renderItem={({ item }) => {
          const pct = getProjectProgressPercent(item.status);
          return (
            <Card onPress={() => router.push(`/projects/${item.id}`)} style={styles.card}>
              <Image
                source={require('../../assets/images/onboarding_shop_illustration_1796282048142.jpg')}
                style={styles.thumb}
              />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.amount}>
                    {formatMoney(
                      item.financials?.requestedFinancing ?? 0,
                      item.financials?.currency ?? 'USD'
                    )}
                  </Text>
                </View>
                <Text style={styles.meta}>
                  {getSectorLabel(item.sector)} ·{' '}
                  {item.pathway === 'WITH_EXISTING_CAPITAL'
                    ? 'Capital existant'
                    : 'Sans capital initial'}
                </Text>
                <Text style={styles.status}>
                  {getProjectStatusLabel(item.status)} · {item.location}
                </Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%` }]} />
                </View>
              </View>
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { fontFamily: Fonts.bold, fontSize: 20, color: Colors.text },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
  addBtnText: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.white },
  list: { padding: Spacing.lg, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: Radii.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  amount: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.primary },
  meta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textMuted },
  status: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  track: { height: 6, borderRadius: 3, backgroundColor: Colors.border, overflow: 'hidden', marginTop: 2 },
  fill: { height: '100%', backgroundColor: Colors.success, borderRadius: 3 },
  emptyTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  emptyDesc: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 19 },
});
