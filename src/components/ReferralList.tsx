import { useEffect, useState } from 'react';
import { CheckCircle, Clock, XCircle } from 'lucide-react';

interface ReferredUser {
  id: string | null;
  name: string | null;
  email: string | null;
}

interface Referral {
  id: string;
  referralCode: string;
  status: string;
  referredUser: ReferredUser | null;
  createdAt: string;
  registeredAt: string | null;
}

interface ReferralListProps {
  refreshTrigger?: number;
}

export function ReferralList({ refreshTrigger }: ReferralListProps) {
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchReferrals = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/referrals');
        if (!response.ok) {
          throw new Error('Erro ao carregar referências');
        }
        const data: Referral[] = await response.json();
        setReferrals(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro desconhecido');
      } finally {
        setLoading(false);
      }
    };

    fetchReferrals();
  }, [refreshTrigger]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="referral-status-completed" size={18} aria-hidden="true" />;
      case 'registered':
        return <Clock size={18} aria-hidden="true" />;
      case 'pending':
        return <Clock size={18} aria-hidden="true" />;
      case 'declined':
        return <XCircle className="referral-status-declined" size={18} aria-hidden="true" />;
      default:
        return <Clock size={18} aria-hidden="true" />;
    }
  };

  const getStatusLabel = (status: string): string => {
    const labels: Record<string, string> = {
      pending: 'Pendente',
      registered: 'Registrado',
      completed: 'Completo',
      declined: 'Recusado',
    };
    return labels[status] || status;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('pt-BR');
  };

  if (loading) {
    return (
      <div className="referral-panel">
        <p className="referral-message" role="status">Carregando referências...</p>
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

  return (
    <div className="referral-panel">
      <h3>Histórico de Referências</h3>

      {referrals.length === 0 ? (
        <div className="referral-empty">
          Nenhuma referência ainda. Comece a compartilhar seu link!
        </div>
      ) : (
        <div className="referral-table-scroll" tabIndex={0} role="region" aria-label="Histórico de referências">
          <table className="referral-table">
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Usuário Referido</th>
                <th scope="col">Status</th>
                <th scope="col">Data de Criação</th>
                <th scope="col">Data de Registro</th>
              </tr>
            </thead>
            <tbody>
              {referrals.map((referral) => (
                <tr key={referral.id}>
                  <td>
                    <code>{referral.referralCode}</code>
                  </td>
                  <td>
                    {referral.referredUser ? (
                      <div>
                        <p>{referral.referredUser.name}</p>
                        <p className="referral-table-secondary">{referral.referredUser.email}</p>
                      </div>
                    ) : (
                      <span>–</span>
                    )}
                  </td>
                  <td>
                    <div className="referral-status">
                      {getStatusIcon(referral.status)}
                      <span>{getStatusLabel(referral.status)}</span>
                    </div>
                  </td>
                  <td>
                    {formatDate(referral.createdAt)}
                  </td>
                  <td>
                    {referral.registeredAt ? formatDate(referral.registeredAt) : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
