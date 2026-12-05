import { Link } from 'react-router-dom';
import { MerchantCard } from '../../components/MerchantCard';
import { ProductCard } from '../../components/ProductCard';
import { ServiceListingCard } from '../../components/ServiceListingCard';
import { useFavorites } from '../../context/useFavorites';

export function Favoritos() {
  const { favorites, accountFavorites, accountStatus, accountError, retryAccountFavorites } = useFavorites();

  return (
    <main className="page-shell favorites-page">
      <header className="page-header">
        <h1>Meus favoritos</h1>
        <p>Encontre seus produtos, serviços e lojas favoritos em um só lugar.</p>
      </header>

      <section className="favorites-section" aria-labelledby="favorite-products-title">
        <h2 id="favorite-products-title">Produtos</h2>
        {favorites.length ? (
          <div className="favorites-grid product-grid">
            {favorites.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        ) : <p>Você ainda não salvou produtos. <Link to="/produtos">Explorar produtos</Link></p>}
      </section>

      {accountStatus === 'guest' ? (
        <p className="favorites-login">Para salvar serviços e lojas na sua conta, <Link to="/login">faça login</Link>.</p>
      ) : accountStatus === 'loading' ? <p>Carregando serviços e lojas favoritos...</p> : accountStatus === 'error' ? (
        <div role="alert">
          <p>Não foi possível carregar seus favoritos: {accountError}</p>
          <button type="button" className="secondary-btn" onClick={retryAccountFavorites}>Tentar novamente</button>
        </div>
      ) : (
        <>
          <section className="favorites-section" aria-labelledby="favorite-services-title">
            <h2 id="favorite-services-title">Serviços</h2>
            {accountFavorites.services.length ? (
              <div className="favorites-service-grid">
                {accountFavorites.services.map((service) => <ServiceListingCard key={service.id} service={service} />)}
              </div>
            ) : <p>Você ainda não salvou serviços. <Link to="/servicos">Explorar serviços</Link></p>}
          </section>
          <section className="favorites-section" aria-labelledby="favorite-stores-title">
            <h2 id="favorite-stores-title">Lojas</h2>
            {accountFavorites.stores.length ? (
              <div className="merchant-grid">
                {accountFavorites.stores.map((merchant) => <MerchantCard key={merchant.id} merchant={merchant} />)}
              </div>
            ) : <p>Você ainda não salvou lojas. <Link to="/lojistas">Explorar lojistas</Link></p>}
          </section>
        </>
      )}
    </main>
  );
}
