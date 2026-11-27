import { useEffect, useState } from 'react';
import { Users, TrendingUp, Gift } from 'lucide-react';

interface ReferralStats {
  totalReferrals: number;
  pendingReferrals: number;
  completedReferrals: number;
  totalRewardsEarned: number;
  pendingRewards: number;
}

interface ReferralStatsProps {
  refreshTrigger?: number;
}

export function ReferralStats({ refreshTrigger }: ReferralStatsProps) {
  const [stats, setStats] = useState<ReferralStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStats = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/referrals/stats');
        if (!response.ok) {
          throw new Error('Erro ao carregar estatísticas');
        }
        const data: ReferralStats = await response.json();
        setStats(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro desconhecido');
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [refreshTrigger]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center text-gray-500">Carregando...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center text-red-500">{error}</div>
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  const statCards = [
    {
      icon: Users,
      label: 'Total de Referências',
      value: stats.totalReferrals,
      color: 'bg-blue-50 text-blue-700',
    },
    {
      icon: TrendingUp,
      label: 'Referências Completadas',
      value: stats.completedReferrals,
      color: 'bg-green-50 text-green-700',
    },
    {
      icon: Gift,
      label: 'Recompensas Pendentes',
      value: stats.pendingRewards,
      color: 'bg-orange-50 text-orange-700',
    },
    {
      icon: TrendingUp,
      label: 'Total Recompensas Ganhas',
      value: `${stats.totalRewardsEarned} pts`,
      color: 'bg-purple-50 text-purple-700',
    },
  ];

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-xl font-semibold mb-6">Suas Estatísticas de Referência</h3>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`${card.color} rounded-lg p-4`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium opacity-75">{card.label}</p>
                  <p className="text-2xl font-bold mt-1">{card.value}</p>
                </div>
                <Icon size={32} className="opacity-25" />
              </div>
            </div>
          );
        })}
      </div>

      {stats.totalReferrals === 0 && (
        <div className="mt-6 p-4 bg-gray-50 rounded border border-gray-200">
          <p className="text-gray-600 text-center">
            Você ainda não tem referências. Crie um link de referência e comece a ganhar recompensas!
          </p>
        </div>
      )}
    </div>
  );
}
