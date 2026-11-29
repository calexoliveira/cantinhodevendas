import { useEffect, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';

interface ReferralFormProps {
  onReferralCreated?: () => void;
}

interface ReferralResponse {
  id: string;
  referralCode: string;
  referralUrl: string;
}

export function ReferralForm({ onReferralCreated }: ReferralFormProps) {
  const [loading, setLoading] = useState(false);
  const [referral, setReferral] = useState<ReferralResponse | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const createReferral = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Erro ao criar link de referência');
      }
      const data: ReferralResponse = await response.json();
      setReferral(data);
      onReferralCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void createReferral();
    // The server keeps one permanent code per authenticated user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyToClipboard = async () => {
    if (referral) {
      await navigator.clipboard.writeText(referral.referralUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const shareUrl = () => {
    if (referral && navigator.share) {
      navigator.share({
        title: 'Junte-se ao Cantinho de Vendas!',
        text: 'Cadastre-se usando meu link de referência e ganhe recompensas!',
        url: referral.referralUrl,
      });
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-xl font-semibold mb-4">Programa de Referência</h3>
      <p className="text-gray-600 mb-4">
        Convide seus clientes e ganhe recompensas quando eles se cadastrarem!
      </p>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded">
          {error}
        </div>
      )}

      {loading && !referral ? (
        <p className="text-gray-500">Carregando seu link...</p>
      ) : !referral ? (
        <button
          type="button"
          onClick={() => void createReferral()}
          className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 transition"
        >
          Gerar meu link
        </button>
      ) : (
        <div className="space-y-4">
          <div className="bg-gray-50 p-4 rounded border border-gray-200">
            <p className="text-sm text-gray-600 mb-2">Link de Referência:</p>
            <code className="text-sm break-all text-gray-800">{referral.referralUrl}</code>
          </div>

          <div className="flex gap-2">
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition"
            >
              <Copy size={16} />
              {copied ? 'Copiado!' : 'Copiar Link'}
            </button>

            {typeof navigator !== 'undefined' && typeof (navigator as unknown as { share?: unknown }).share === 'function' && (
              <button
                onClick={shareUrl}
                className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition"
              >
                <Share2 size={16} />
                Compartilhar
              </button>
            )}
          </div>

          <p className="text-xs text-gray-500">
            Este é seu link permanente. Cada cadastro feito por ele será vinculado à sua conta.
          </p>
        </div>
      )}
    </div>
  );
}
