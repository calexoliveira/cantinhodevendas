import { type FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../../components/ProductCard';
import { ServiceListingCard } from '../../components/ServiceListingCard';
import { categoryImages, collectionImages, heroVisual } from '../../data/products';
import { useCatalog } from '../../context/useCatalog';
import { useServices } from '../../context/useServices';
import { apiRequest, errorMessage } from '../../api';
import {
  type Testimonial,
  type TestimonialSubjectType,
  testimonialSubjectTypes,
} from '../../../shared/testimonials';
import './services-hero.css';
import { SponsorCarousel } from './SponsorCarousel';
import { ItemCarousel } from './ItemCarousel';

const homeFeatureSlides = ['Novidades', 'Serviços', 'Ofertas'];
const MAX_SPOTLIGHT_PRODUCT_NAME_LENGTH = 37;

function truncateSpotlightProductName(name: string) {
  const characters = Array.from(name);

  if (characters.length <= MAX_SPOTLIGHT_PRODUCT_NAME_LENGTH) {
    return name;
  }

  return `${characters.slice(0, MAX_SPOTLIGHT_PRODUCT_NAME_LENGTH - 3).join('').trimEnd()}...`;
}

const testimonialSections: { subjectType: TestimonialSubjectType; title: string; subjectLabel: string }[] = [
  { subjectType: 'store', title: 'Sobre lojas', subjectLabel: 'Nome da loja' },
  { subjectType: 'product', title: 'Sobre produtos', subjectLabel: 'Nome do produto' },
  { subjectType: 'service', title: 'Sobre serviços', subjectLabel: 'Nome do serviço' },
];

const curatedCollections = [
  {
    title: 'Essentials Premium',
    description: 'Peças fundamentais com corte impecável para o dia a dia.',
    image: collectionImages[0],
  },
  {
    title: 'Street Edit',
    description: 'Visual urbano, conforto e versatilidade em um só look.',
    image: collectionImages[1],
  },
  {
    title: 'Work & Travel',
    description: 'Estilo sofisticado para reuniões, viagens e rotina intensa.',
    image: collectionImages[2],
  },
];

export function Home() {
  const { products } = useCatalog();
  const { services, error: servicesError, loading: servicesLoading, retry: retryServices } = useServices();
  const featuredProducts = products.filter((product) => product.featured && !product.isBazaar);
  const usedProducts = products.filter((product) => product.isBazaar);
  const spotlightOffer = products.find((product) => product.originalPrice && !product.featured) ?? products[0];
  const [email, setEmail] = useState('');
  const [newsletterMessage, setNewsletterMessage] = useState('');
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [testimonialsLoading, setTestimonialsLoading] = useState(true);
  const [testimonialsError, setTestimonialsError] = useState('');
  const [testimonialMessage, setTestimonialMessage] = useState('');
  const [testimonialMessageIsError, setTestimonialMessageIsError] = useState(false);
  const [testimonialSubmitting, setTestimonialSubmitting] = useState(false);
  const [testimonialName, setTestimonialName] = useState('');
  const [testimonialSubjectType, setTestimonialSubjectType] = useState<TestimonialSubjectType>('store');
  const [testimonialSubjectName, setTestimonialSubjectName] = useState('');
  const [testimonialRating, setTestimonialRating] = useState(5);
  const [testimonialQuote, setTestimonialQuote] = useState('');
  const [activeFeatureSlide, setActiveFeatureSlide] = useState(
    () => Math.floor(Math.random() * homeFeatureSlides.length),
  );

  useEffect(() => {
    let active = true;
    apiRequest<Testimonial[]>('/testimonials')
      .then((result) => {
        if (active) setTestimonials(result);
      })
      .catch((error: unknown) => {
        if (active) setTestimonialsError(errorMessage(error));
      })
      .finally(() => {
        if (active) setTestimonialsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const moveFeatureSlide = (direction: number) => {
    setActiveFeatureSlide((current) =>
      (current + direction + homeFeatureSlides.length) % homeFeatureSlides.length,
    );
  };

  const handleNewsletterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!email.trim()) {
      setNewsletterMessage('Informe um e-mail para receber as ofertas.');
      return;
    }

    setNewsletterMessage('E-mail cadastrado com sucesso! Você receberá ofertas exclusivas em breve.');
    setEmail('');
  };

  const handleTestimonialSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTestimonialMessage('');
    setTestimonialMessageIsError(false);
    setTestimonialSubmitting(true);
    try {
      const created = await apiRequest<Testimonial>('/testimonials', {
        method: 'POST',
        body: JSON.stringify({
          name: testimonialName,
          subjectType: testimonialSubjectType,
          subjectName: testimonialSubjectName,
          rating: testimonialRating,
          quote: testimonialQuote,
        }),
      });
      setTestimonials((current) => [created, ...current].slice(0, 100));
      setTestimonialName('');
      setTestimonialSubjectType('store');
      setTestimonialSubjectName('');
      setTestimonialRating(5);
      setTestimonialQuote('');
      setTestimonialMessage('Depoimento publicado com sucesso!');
    } catch (error) {
      setTestimonialMessage(errorMessage(error));
      setTestimonialMessageIsError(true);
    } finally {
      setTestimonialSubmitting(false);
    }
  };

  return (
    <main className="page-shell">
      <div className="home-feature-carousel" role="region" aria-roledescription="carrossel" aria-label="Destaques do Cantinho de Vendas">
        <div className="home-feature-slide-stage">
          <section className={`hero home-feature-slide${activeFeatureSlide === 0 ? ' is-active' : ''}`} aria-hidden={activeFeatureSlide !== 0}>
        <div className="hero-copy">
         <span className="eyebrow">Novidades da semana</span>
         <h1>Encontre peças que refletem seu estilo.</h1>
         <p>
           Moda, tecnologia e novidades para o seu dia a dia.
         </p>

         <div className="hero-actions">
           <Link to="/produtos" className="primary-btn">
             Ver catálogo
           </Link>
           <Link to="/login" className="secondary-btn">
             Entrar
           </Link>
         </div>

         <div className="metrics">
           <div>
             <strong>200+</strong>
             <span>Marcas</span>
           </div>
           <div>
             <strong>2k+</strong>
             <span>Produtos</span>
           </div>
           <div>
             <strong>30k+</strong>
             <span>Clientes</span>
           </div>
         </div>
        </div>

        <div className="hero-visual">
         <img src={heroVisual} alt="Coleção premium do Cantinho de Vendas" />
         <div className="hero-badge">
           <strong>Lojas</strong>
           <span>Afiliadas</span>
         </div>
        </div>
          </section>

          <section className={`services-hero home-feature-slide${activeFeatureSlide === 1 ? ' is-active' : ''}`} aria-hidden={activeFeatureSlide !== 1}>
            <div className="services-hero-copy">
              <span className="eyebrow">Cuidado em cada etapa</span>
              <h2>Profissionais para facilitar sua rotina.</h2>
              <p>
                Encontre serviços e orientações para suas escolhas.
              </p>
              <Link to="/servicos" className="primary-btn">
                Explorar serviços <span aria-hidden="true">→</span>
              </Link>
              <Link to="/servicos#cadastrar-servico" className="secondary-btn service-provider-cta">
                Cadastre seu serviço
              </Link>
            </div>

            <div className="services-hero-note">
              <span className="services-note-icon" aria-hidden="true">✦</span>
              <p>Seu estilo, suas escolhas e uma loja pronta para acompanhar você.</p>
              <span className="services-note-caption">CANTINHO DE VENDAS · SERVIÇOS</span>
            </div>
          </section>

          <section className={`home-offer-slide home-feature-slide${activeFeatureSlide === 2 ? ' is-active' : ''}`} aria-hidden={activeFeatureSlide !== 2}>
            {spotlightOffer ? (
            <>
            <div className="home-offer-copy">
              <span className="eyebrow">Oferta em destaque</span>
              <h2 aria-label={spotlightOffer.name} title={spotlightOffer.name}>
                {truncateSpotlightProductName(spotlightOffer.name)}
              </h2>
              <p>{spotlightOffer.description}</p>
              <div className="home-offer-prices">
                <strong>{spotlightOffer.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                {spotlightOffer.originalPrice ? (
                  <del>{spotlightOffer.originalPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</del>
                ) : null}
              </div>
              <Link to={`/produtos/${spotlightOffer.id}`} className="primary-btn">Ver oferta</Link>
            </div>
            <div className="hero-visual home-offer-visual" >
              <img src={spotlightOffer.image} alt={spotlightOffer.name} />
            </div>
            </>
            ) : <p>Ainda não há produtos disponíveis.</p>}
          </section>
        </div>

        <button
          type="button"
          className="home-feature-arrow previous"
          aria-label="Destaque anterior"
          onClick={() => moveFeatureSlide(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="home-feature-arrow next"
          aria-label="Próximo destaque"
          onClick={() => moveFeatureSlide(1)}
        >
          ›
        </button>
        <nav className="home-feature-pagination" aria-label="Selecionar destaque">
          {homeFeatureSlides.map((label, index) => (
            <button
              key={label}
              type="button"
              className={activeFeatureSlide === index ? 'active' : ''}
              aria-label={`Exibir destaque: ${label}`}
              aria-current={activeFeatureSlide === index ? 'true' : undefined}
              onClick={() => setActiveFeatureSlide(index)}
            />
          ))}
        </nav>
      </div>

      <SponsorCarousel />

      <section className="section">
        <div className="section-header">
         <h2>Produtos em destaque</h2>
         <Link to="/produtos">Ver todos</Link>
        </div>

        <ItemCarousel label="Produtos em destaque" emptyMessage="Ainda não há produtos em destaque.">
         {featuredProducts.map((product) => (
           <ProductCard key={product.id} product={product} />
         ))}
        </ItemCarousel>
      </section>

      <section className="section">
        <div className="section-header">
          <h2>Serviços</h2>
          <Link to="/servicos">Ver todos</Link>
        </div>
        {servicesLoading ? <p>Carregando serviços...</p> : servicesError ? (
          <div>
            <p className="auth-error" role="alert">{servicesError}</p>
            <button type="button" className="secondary-btn" onClick={retryServices}>Tentar novamente</button>
          </div>
        ) : (
          <ItemCarousel label="Serviços" emptyMessage="Ainda não há serviços cadastrados.">
            {services.map((service) => <ServiceListingCard key={service.id} service={service} />)}
          </ItemCarousel>
        )}
      </section>

      <section className="section bazar-section">
        <div className="section-header bazar-header">
          <div>
            <span className="eyebrow bazar-eyebrow">Bazar Colaborativo</span>
            <h2>Boas descobertas merecem uma segunda vida.</h2>
          </div>
          <Link to="/produtos?condition=used">Ver bazar</Link>
        </div>

        <ItemCarousel label="Produtos do bazar" emptyMessage="Ainda não há produtos no bazar.">
          {usedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </ItemCarousel>
        <div className="bazar-story">
          <div className="bazar-story-copy">
            <p>
              Um espaço para encontrar peças de segunda mão anunciadas pela comunidade. Cada compra
              ajuda a prolongar a vida dos produtos e incentiva escolhas mais conscientes.
            </p>
            <div className="bazar-values">
              <div>
                <span aria-hidden="true">↻</span>
                <strong>Reaproveitar</strong>
                <small>Mais tempo de uso para cada peça.</small>
              </div>
              <div>
                <span aria-hidden="true">♡</span>
                <strong>Compartilhar</strong>
                <small>Achados de pessoas da comunidade.</small>
              </div>
              <div>
                <span aria-hidden="true">◇</span>
                <strong>Escolher bem</strong>
                <small>Condição indicada em cada anúncio.</small>
              </div>
            </div>
          </div>
          <div className="bazar-story-note">
            <span className="bazar-note-mark" aria-hidden="true">♻</span>
            <strong>Seu próximo favorito já pode ter uma história.</strong>
            <Link to="/produtos?condition=used">Explorar peças selecionadas <span aria-hidden="true">→</span></Link>
          </div>
        </div>        
      </section>

      <section className="section">
        <div className="section-header">
         <h2>Explore por categoria</h2>
        </div>

        <div className="categories-grid">
         {Object.entries(categoryImages).map(([category, image]) => (
           <Link key={category} to="/produtos" className="category-card">
             <img src={image} alt={category} />
             <div>
               <strong>{category}</strong>
               <span>→</span>
             </div>
           </Link>
         ))}
        </div>
      </section>

      <section className="section">
        <div className="section-header">
         <h2>Coleções escolhidas para o seu momento</h2>
        </div>

        <div className="collection-grid">
         {curatedCollections.map((collection) => (
           <article key={collection.title} className="collection-card">
             <img src={collection.image} alt={collection.title} />
             <div className="collection-copy">
               <span>Curadoria Cantinho de Vendas</span>
               <h3>{collection.title}</h3>
               <p>{collection.description}</p>
               <Link to="/produtos">Explorar coleção</Link>
             </div>
           </article>
         ))}
        </div>
      </section>

      <section className="section">
        <div className="feature-panel">
         <div>
           <h3>Uma experiência de compra pensada para você.</h3>
           <p>
             Qualidade premium, atendimento ágil e entrega confiável em todo o país. O Cantinho de Vendas
             combina moda, tecnologia e conveniência em um só lugar.
           </p>
           <div className="feature-points">
             <div className="feature-point">
               <span className="bullet">✓</span>
               <div>
                 <strong>Entrega rápida</strong>
                 <p>Seu pedido chega em poucos dias com rastreio em tempo real.</p>
               </div>
             </div>
             <div className="feature-point">
               <span className="bullet">✓</span>
               <div>
                 <strong>Produtos verificados</strong>
                 <p>Curadoria exclusiva para itens que unem estilo, conforto e qualidade.</p>
               </div>
             </div>
           </div>
         </div>

         <div className="hero-visual" style={{ minHeight: 360 }}>
           <img src={collectionImages[1]} alt="Tênis premium" />
         </div>
        </div>
      </section>

      <section className="section testimonials-section">
        <div className="section-header">
         <div>
           <h2>Depoimentos</h2>
           <p>Conte como foi sua experiência com uma loja, produto ou serviço.</p>
         </div>
        </div>

        <form className="testimonial-form" onSubmit={handleTestimonialSubmit}>
          <div className="testimonial-form-fields">
            <label>
              Seu nome
              <input
                value={testimonialName}
                onChange={(event) => setTestimonialName(event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label>
              Tipo de depoimento
              <select
                value={testimonialSubjectType}
                onChange={(event) => {
                  const selected = testimonialSubjectTypes.find((type) => type === event.target.value);
                  if (selected) setTestimonialSubjectType(selected);
                }}
              >
                {testimonialSubjectTypes.map((subjectType) => (
                  <option key={subjectType} value={subjectType}>
                    {testimonialSections.find((section) => section.subjectType === subjectType)?.title.replace('Sobre ', '')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {testimonialSections.find((section) => section.subjectType === testimonialSubjectType)?.subjectLabel}
              <input
                value={testimonialSubjectName}
                onChange={(event) => setTestimonialSubjectName(event.target.value)}
                maxLength={160}
                required
              />
            </label>
            <label>
              Nota
              <select
                value={testimonialRating}
                onChange={(event) => setTestimonialRating(Number(event.target.value))}
              >
                {[5, 4, 3, 2, 1].map((rating) => (
                  <option key={rating} value={rating}>{rating} {rating === 1 ? 'estrela' : 'estrelas'}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Seu depoimento
            <textarea
              value={testimonialQuote}
              onChange={(event) => setTestimonialQuote(event.target.value)}
              maxLength={1000}
              rows={4}
              required
            />
          </label>
          <button type="submit" className="primary-btn" disabled={testimonialSubmitting}>
            {testimonialSubmitting ? 'Publicando...' : 'Publicar depoimento'}
          </button>
          {testimonialMessage ? (
            <p className={`testimonial-message${testimonialMessageIsError ? ' is-error' : ''}`} role="status">
              {testimonialMessage}
            </p>
          ) : null}
        </form>

        {testimonialsError ? <p className="testimonial-message is-error" role="alert">{testimonialsError}</p> : null}
        {testimonialsLoading ? <p>Carregando depoimentos...</p> : null}
        {testimonialSections.map((section) => {
          const sectionTestimonials = testimonials.filter((item) => item.subjectType === section.subjectType);
          return (
            <section key={section.subjectType} className="testimonial-category">
              <h3>{section.title}</h3>
              {sectionTestimonials.length ? (
                <div className="testimonial-grid">
                  {sectionTestimonials.map((review) => (
                    <article key={review.id} className="testimonial-card">
                      <div className="stars" aria-label={`${review.rating} de 5 estrelas`}>
                        {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                      </div>
                      <h4>{review.name}</h4>
                      <p className="testimonial-subject">{review.subjectName}</p>
                      <p>“{review.quote}”</p>
                    </article>
                  ))}
                </div>
              ) : !testimonialsLoading && !testimonialsError ? (
                <p>Ainda não há depoimentos nesta categoria.</p>
              ) : null}
            </section>
          );
        })}
      </section>

      <section id="newsletter" className="section newsletter-section">
        <div className="newsletter">
         <h3>Receba ofertas exclusivas.</h3>
         <form className="newsletter-form" onSubmit={handleNewsletterSubmit}>
           <input
             type="email"
             placeholder="Seu melhor e-mail"
             value={email}
             onChange={(event) => setEmail(event.target.value)}
             aria-label="E-mail para receber ofertas"
           />
           <button type="submit" className="primary-btn">
             Assinar
           </button>
         </form>
        </div>
        {newsletterMessage ? <p className="newsletter-feedback">{newsletterMessage}</p> : null}
      </section>
    </main>
  );
}
