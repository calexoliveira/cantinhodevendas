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
        return <CheckCircle className="text-green-500" size={20} />;
      case 'registered':
        return <Clock className="text-orange-500" size={20} />;
      case 'pending':
        return <Clock className="text-gray-500" size={20} />;
      case 'declined':
        return <XCircle className="text-red-500" size={20} />;
      default:
        return <Clock className="text-gray-400" size={20} />;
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

  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <div className="p-6 border-b">
        <h3 className="text-xl font-semibold">Histórico de Referências</h3>
      </div>

      {referrals.length === 0 ? (
        <div className="p-6 text-center text-gray-500">
          Nenhuma referência ainda. Comece a compartilhar seu link!
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">Código</th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">Usuário Referido</th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">Status</th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">Data de Criação</th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">Data de Registro</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {referrals.map((referral) => (
                <tr key={referral.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm">
                    <code className="bg-gray-100 px-2 py-1 rounded text-xs font-mono">
                      {referral.referralCode}
                    </code>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {referral.referredUser ? (
                      <div>
                        <p className="font-medium text-gray-900">{referral.referredUser.name}</p>
                        <p className="text-gray-500 text-xs">{referral.referredUser.email}</p>
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(referral.status)}
                      <span className="text-gray-700">{getStatusLabel(referral.status)}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {formatDate(referral.createdAt)}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {referral.registeredAt ? formatDate(referral.registeredAt) : '-'}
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
