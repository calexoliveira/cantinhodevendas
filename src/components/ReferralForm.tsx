import { useEffect, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';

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
  const [shareOptionsOpen, setShareOptionsOpen] = useState(false);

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

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyToClipboard = async () => {
    if (!referral) return;
    setError('');
    try {
      await navigator.clipboard.writeText(referral.referralUrl);
      setCopied(true);
    } catch {
      setError('Não foi possível copiar o link. Selecione e copie o endereço manualmente.');
    }
  };

  const shareUrl = async () => {
    if (!referral) return;
    setError('');
    if (!navigator.share) {
      setShareOptionsOpen((open) => !open);
      return;
    }
    try {
      await navigator.share({ url: referral.referralUrl });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Não foi possível compartilhar o link. Tente novamente ou copie o endereço.');
    }
  };

  return (
    <div className="referral-panel">
      <h3>Programa de Referência</h3>
      <p className="referral-description">
        Convide seus clientes e ganhe recompensas quando eles se cadastrarem!
      </p>

      {error && (
        <div className="referral-error" role="alert">
          {error}
        </div>
      )}

      {loading && !referral ? (
        <p className="referral-message" role="status">Carregando seu link...</p>
      ) : !referral ? (
        <button
          type="button"
          onClick={() => void createReferral()}
          className="referral-button referral-button-primary"
        >
          Gerar meu link
        </button>
      ) : (
        <div className="referral-link-area">
          <div className="referral-link-box">
            <div className="referral-link-content">
              <span className="referral-link-label">Seu link de referência</span>
              <code>{referral.referralUrl}</code>
            </div>
            <div className="referral-actions">
              <button
                type="button"
                onClick={() => void copyToClipboard()}
                className="referral-button referral-button-primary"
              >
                {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
                <span>{copied ? 'Copiado!' : 'Copiar link'}</span>
              </button>
              <button
                type="button"
                onClick={() => void shareUrl()}
                className="referral-button referral-button-secondary"
                aria-expanded={!navigator.share ? shareOptionsOpen : undefined}
                aria-controls={!navigator.share ? 'referral-share-options' : undefined}
              >
                <Share2 size={17} aria-hidden="true" />
                <span>Compartilhar</span>
              </button>
            </div>
          </div>
          {shareOptionsOpen && (
            <div className="referral-share-options" id="referral-share-options">
              <span>Compartilhar link por:</span>
              <a href={`https://wa.me/?text=${encodeURIComponent(referral.referralUrl)}`} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
              <a href={`mailto:?body=${encodeURIComponent(referral.referralUrl)}`}>E-mail</a>
            </div>
          )}
          <p className="referral-hint">
            Este é seu link permanente. Cada cadastro feito por ele será vinculado à sua conta.
          </p>
          <span className="referral-sr-only" role="status">{copied ? 'Link copiado.' : ''}</span>
        </div>
      )}
    </div>
  );
}
