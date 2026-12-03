import React from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, ErrorBanner } from '../../src/components/ui/Primitives';
import { mobileApi } from '../../src/services/api';
import { Colors, Fonts, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import { formatDateFr } from '../../src/utils/format';

export default function NotificationsTab() {
  const queryClient = useQueryClient();
  const { data: notifications = [], isError, error, isRefetching, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: mobileApi.listNotifications,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => mobileApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Notifications</Text>
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          isError ? (
            <ErrorBanner
              message={getErrorMessage(error, 'Impossible de charger vos notifications.')}
              onRetry={() => void refetch()}
            />
          ) : null
        }
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={Colors.primary} />
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', marginTop: 24 }}>
            <Text style={styles.emptyText}>Aucune notification pour le moment.</Text>
          </Card>
        }
        renderItem={({ item }) => (
          <Card
            onPress={() => {
              if (!item.readAt) markReadMutation.mutate(item.id);
            }}
            style={!item.readAt ? styles.unreadCard : styles.readCard}
          >
            <View style={styles.row}>
              <Bell size={18} color={item.readAt ? Colors.textMuted : Colors.primary} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  {!item.readAt ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.itemMessage}>{item.message}</Text>
                <Text style={styles.itemDate}>{formatDateFr(item.createdAt)}</Text>
              </View>
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { fontFamily: Fonts.bold, fontSize: 20, color: Colors.text },
  list: { padding: Spacing.lg, gap: 10 },
  unreadCard: { backgroundColor: Colors.primarySoft, borderColor: 'rgba(139,30,63,0.25)' },
  readCard: { backgroundColor: Colors.white },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text, flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  itemMessage: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 19 },
  itemDate: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.textMuted },
  emptyText: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
});
