import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import './item-carousel.css';

type ItemCarouselProps = {
  label: string;
  emptyMessage: string;
  children: ReactElement[];
};

export function ItemCarousel({ label, emptyMessage, children }: ItemCarouselProps) {
  const items = children;
  const trackRef = useRef<HTMLDivElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState(false);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const update = () => setCanScroll(track.scrollWidth > track.clientWidth + 1);
    const observer = new ResizeObserver(update);
    observer.observe(track);
    if (track.firstElementChild) observer.observe(track.firstElementChild);
    update();
    return () => observer.disconnect();
  }, [items.length]);

  useEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(region);
    return () => observer.disconnect();
  }, [items.length]);

  const move = (direction: number) => {
    const track = trackRef.current;
    if (!track || !track.firstElementChild) return;
    const first = track.firstElementChild.getBoundingClientRect();
    const second = track.firstElementChild.nextElementSibling?.getBoundingClientRect();
    const step = second ? second.left - first.left : first.width;
    const max = track.scrollWidth - track.clientWidth;
    const position = track.scrollLeft;
    const next = direction > 0
      ? position >= max - 1 ? 0 : Math.min(position + step, max)
      : position <= 1 ? max : Math.max(position - step, 0);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: next, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (!playing || !canScroll || hovered || focused || !visible) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) move(1);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [playing, canScroll, hovered, focused, visible]);

  if (!items.length) return <p>{emptyMessage}</p>;

  return (
    <div ref={regionRef} className="item-carousel" role="region" aria-label={label} aria-roledescription="carrossel"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}>
      {canScroll ? (
        <div className="item-carousel-controls">
          <button type="button" onClick={() => move(-1)} aria-label={`Anterior: ${label}`} title="Anterior">
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setPlaying((current) => !current)}
            aria-label={`${playing ? 'Pausar' : 'Reproduzir'}: ${label}`} title={playing ? 'Pausar' : 'Reproduzir'}>
            {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => move(1)} aria-label={`Próximo: ${label}`} title="Próximo">
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div ref={trackRef} className="item-carousel-track">
        {items.map((item) => <div className="item-carousel-item" key={item.key}>{item}</div>)}
      </div>
    </div>
  );
}
