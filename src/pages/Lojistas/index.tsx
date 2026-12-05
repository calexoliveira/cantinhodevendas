import { Link } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { MerchantCard } from '../../components/MerchantCard';

export function Lojistas() {
  const { merchants } = useAuth();

  return (
    <main className="page-shell merchants-page">
      <header className="page-header">
        <h1>Lojistas</h1>
        <p>Conheça as lojas cadastradas no Cantinho de Vendas.</p>
      </header>

      {merchants.length ? (
        <section className="merchant-grid" aria-label="Catálogo de lojistas">
          {merchants.map((merchant) => (
            <MerchantCard key={merchant.id} merchant={merchant} />
          ))}
        </section>
      ) : (
        <section className="empty-cart merchant-empty-state">
          <h2>Ainda não há lojas cadastradas</h2>
          <p>Se você tem uma loja, faça seu cadastro para aparecer neste catálogo.</p>
          <Link to="/cadastro/lojista" className="primary-btn">
            Cadastrar minha loja
          </Link>
        </section>
      )}
    </main>
  );
}
