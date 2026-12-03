import React from 'react';
import { ArrowLeft, Bell, Check } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationItem } from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import { formatDateFr } from '../../utils/format.ts';
import { Card } from '../../components/ui/Primitives.tsx';

export const NotificationsScreen: React.FC<{ onBack: () => void }> = ({
  onBack,
}) => {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiRequest<{ notifications: NotificationItem[] }>('/notifications'),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const notifications = query.data?.notifications ?? [];

  return (
    <div className="px-4 py-6 sm:px-8 max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#171717]" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#171717]">Notifications</h1>
          <p className="text-xs text-[#777777]">
            Rappels d’échéances et suivi de vos dossiers
          </p>
        </div>
      </div>

      {query.isLoading ? (
        <Card className="py-10 text-center text-sm text-[#777777]">
          Chargement des notifications...
        </Card>
      ) : notifications.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <Bell className="w-8 h-8 text-[#777777] mx-auto" />
          <p className="text-sm font-medium text-[#171717]">
            Aucune notification pour le moment.
          </p>
        </Card>
      ) : (
        <Card className="divide-y divide-[#E8E8E8] p-0 overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-3 ${
                n.readAt ? 'bg-white' : 'bg-[#FAF4F5]/60'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold text-[#171717]">{n.title}</p>
                <p className="text-xs text-[#777777] leading-relaxed">
                  {n.message}
                </p>
                <p className="text-[11px] text-[#777777]">
                  {formatDateFr(n.createdAt)}
                </p>
              </div>

              {!n.readAt && (
                <button
                  type="button"
                  onClick={() => markReadMutation.mutate(n.id)}
                  title="Marquer comme lu"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-[#E8E8E8] flex items-center justify-center text-[#8B1E3F] hover:bg-[#FAF4F5] shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};
