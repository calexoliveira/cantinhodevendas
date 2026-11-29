import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { StoreLinkIcon } from './StoreLinks';
import { getSocialLink } from '../utils/socialLink';

type EngagementResponse = {
  links: string[];
  youtube: {
    verified: boolean;
    lastCheckedAt: string | null;
    verificationAvailable: boolean;
  };
};

export function SocialEngagement() {
  const [data, setData] = useState<EngagementResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void fetch('/api/social/engagement')
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'Não foi possível carregar as redes sociais.');
        setData(body);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Erro inesperado.'));
  }, []);

  const search = new URLSearchParams(window.location.search);
  const status = search.get('social') === 'youtube' ? search.get('socialStatus') : null;
  const statusMessages = {
    verified: 'Inscrição no YouTube verificada com sucesso.',
    not_subscribed: 'Sua conta foi conectada, mas ainda não está inscrita no canal.',
    cancelled: 'Autorização do YouTube cancelada.',
    error: 'Não foi possível concluir a verificação. Tente novamente.',
  };

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Carregando redes sociais...</p>;

  return (
    <div className="social-engagement">
      <h3>Acompanhe nossas redes</h3>
      <p>Ajude a fortalecer a comunidade. A inscrição no YouTube pode ser verificada com segurança.</p>
      {status && status in statusMessages ? (
        <p className={status === 'verified' ? 'social-verified' : 'social-notice'} role="status">
          {statusMessages[status as keyof typeof statusMessages]}
        </p>
      ) : null}
      <div className="social-engagement-list">
        {data.links.map((url) => {
          const social = getSocialLink(url);
          const isYouTube = social.icon === 'youtube';
          return (
            <div className="social-engagement-item" key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${social.label}`}>
                <StoreLinkIcon icon={social.icon} />
                <strong>{social.label}</strong>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
              {isYouTube && data.youtube.verified ? (
                <span className="social-verified">
                  <CheckCircle2 size={16} aria-hidden="true" /> Inscrição verificada
                </span>
              ) : isYouTube && data.youtube.verificationAvailable ? (
                <a className="social-connect" href="/api/social/youtube/start">
                  Conectar e verificar
                </a>
              ) : isYouTube ? (
                <span className="social-notice">Integração não configurada</span>
              ) : (
                <span className="social-notice">Seguir por rede social</span>
              )}
            </div>
          );
        })}
      </div>
      <p className="social-disclaimer">
        Instagram, Facebook, TikTok e LinkedIn não disponibilizam uma verificação confiável de seguidores
        para este vínculo; seus ícones levam diretamente aos perfis oficiais.
      </p>
    </div>
  );
}
