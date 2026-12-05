import { Link } from 'react-router-dom';
import type { MerchantStore } from '../context/AuthContext';
import { AccountFavoriteButton } from './AccountFavoriteButton';
import { StoreLinks } from './StoreLinks';
import { StoreLogo } from './StoreLogo';

export function MerchantCard({ merchant }: { merchant: MerchantStore }) {
  return (
    <article className="merchant-card">
      <div className="merchant-card-heading">
        <span className="account-label">Loja cadastrada</span>
        <AccountFavoriteButton type="stores" item={merchant} name={merchant.name} />
      </div>
      <StoreLogo name={merchant.name} logo={merchant.logo} />
      <h2>{merchant.name}</h2>
      <p>{merchant.address || 'Endereço comercial não informado.'}</p>
      <StoreLinks website={merchant.website} socialLinks={merchant.socialLinks} />
      <Link
        to={`/produtos?storeId=${encodeURIComponent(merchant.id)}&storeName=${encodeURIComponent(merchant.name)}`}
        className="secondary-btn"
      >
        Explorar produtos
      </Link>
    </article>
  );
}
