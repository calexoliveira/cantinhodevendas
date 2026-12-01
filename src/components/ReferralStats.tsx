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
      <div className="referral-panel">
        <p className="referral-message" role="status">Carregando estatísticas...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="referral-panel">
        <p className="referral-error" role="alert">{error}</p>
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
    },
    {
      icon: TrendingUp,
      label: 'Referências Completadas',
      value: stats.completedReferrals,
    },
    {
      icon: Gift,
      label: 'Recompensas Pendentes',
      value: stats.pendingRewards,
    },
    {
      icon: TrendingUp,
      label: 'Total Recompensas Ganhas',
      value: `${stats.totalRewardsEarned} pts`,
    },
  ];

  return (
    <div className="referral-panel">
      <h3>Suas Estatísticas de Referência</h3>

      <div className="referral-stats">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="referral-stat"
            >
              <Icon size={19} aria-hidden="true" />
              <p className="referral-stat-value">{card.value}</p>
              <p className="referral-stat-label">{card.label}</p>
            </div>
          );
        })}
      </div>

      {stats.totalReferrals === 0 && (
        <div className="referral-empty">
          <p>
            Você ainda não tem referências. Crie um link de referência e comece a ganhar recompensas!
          </p>
        </div>
      )}
    </div>
  );
}
