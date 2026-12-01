import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { StoreLinkIcon } from './StoreLinks';
import { getSocialLink } from '../utils/socialLink';

type EngagementResponse = {
  links: string[];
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

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Carregando redes sociais...</p>;

  return (
    <div className="social-engagement">
      <h3>Acompanhe nossas redes</h3>
      <p>Ajude a fortalecer a comunidade seguindo nossas redes sociais.</p>
      <div className="social-engagement-list">
        {data.links.map((url) => {
          const social = getSocialLink(url);
          return (
            <div className="social-engagement-item" key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${social.label}`}>
                <StoreLinkIcon icon={social.icon} />
                <strong>{social.label}</strong>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
