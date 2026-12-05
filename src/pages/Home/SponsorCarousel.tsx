import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { apiRequest, errorMessage } from '../../api';
import type { Sponsor } from '../../../shared/sponsors';

function SponsorContent({ sponsor }: { sponsor: Sponsor }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    !imageFailed
      ? <img src={sponsor.logoUrl} alt={sponsor.name} onError={() => setImageFailed(true)} />
      : <span className="brand-strip-image-error" role="img" aria-label={`${sponsor.name}: logotipo indisponível`}>Logo indisponível</span>
  );
}

export function SponsorCarousel() {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visibleCount, setVisibleCount] = useState(() => window.matchMedia('(max-width: 640px)').matches ? 3 : 4);

  const load = useCallback(async () => {
    setError('');
    try {
      setSponsors(await apiRequest<Sponsor[]>('/sponsors'));
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);

  useEffect(() => {
    void load();
    setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [load]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 640px)');
    const update = () => setVisibleCount(media.matches ? 3 : 4);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!playing || hovered || focused || sponsors.length <= visibleCount) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % sponsors.length), 5000);
    return () => window.clearInterval(timer);
  }, [playing, hovered, focused, sponsors.length, visibleCount]);

  if (error) {
    return <div className="brand-strip brand-strip-error" role="alert">
      <span>Não foi possível carregar os patrocinadores: {error}</span>
      <button type="button" onClick={() => void load()}>Tentar novamente</button>
    </div>;
  }
  if (!sponsors.length) return null;

  const canRotate = sponsors.length > visibleCount;
  const start = canRotate ? index % sponsors.length : 0;
  const visibleSponsors = Array.from({ length: Math.min(visibleCount, sponsors.length) },
    (_, offset) => sponsors[(start + offset) % sponsors.length]);
  const move = (direction: number) => setIndex((current) => (current + direction + sponsors.length) % sponsors.length);

  return (
    <section className="brand-strip" aria-label="Patrocinadores" aria-roledescription="carrossel"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}>
      {canRotate ? <button type="button" className="brand-strip-arrow previous" onClick={() => move(-1)} aria-label="Patrocinador anterior">
        <ChevronLeft size={20} aria-hidden="true" />
      </button> : null}
      <div className="brand-strip-slide" aria-live={playing && !focused && !hovered ? 'off' : 'polite'}
        aria-atomic="true" role="group" aria-label="Patrocinadores em exibição">
        {visibleSponsors.map((sponsor) => sponsor.websiteUrl ? (
          <a key={sponsor.id} href={sponsor.websiteUrl} target="_blank" rel="noopener noreferrer">
            <SponsorContent sponsor={sponsor} />
          </a>
        ) : <div key={sponsor.id}><SponsorContent sponsor={sponsor} /></div>)}
      </div>
      {canRotate ? <>
        <button type="button" className="brand-strip-arrow next" onClick={() => move(1)} aria-label="Próximo patrocinador">
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        <button type="button" className="brand-strip-pause" onClick={() => setPlaying((current) => !current)}
          aria-label={playing ? 'Pausar carrossel de patrocinadores' : 'Reproduzir carrossel de patrocinadores'}
          title={playing ? 'Pausar' : 'Reproduzir'}>
          {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
        </button>
      </> : null}
    </section>
  );
}
