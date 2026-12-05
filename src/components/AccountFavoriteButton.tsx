import { useState } from 'react';
import { Heart } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { errorMessage } from '../api';
import type { MerchantStore } from '../context/AuthContext';
import { useFavorites } from '../context/useFavorites';
import type { ServiceListing } from '../data/services';

type Props =
  | { type: 'services'; item: ServiceListing; name: string }
  | { type: 'stores'; item: MerchantStore; name: string };

export function AccountFavoriteButton(props: Props) {
  const { accountStatus, accountError, retryAccountFavorites, isAccountFavorite, isAccountFavoritePending, toggleAccountFavorite } = useFavorites();
  const location = useLocation();
  const [error, setError] = useState('');
  const favorite = isAccountFavorite(props.type, props.item.id);
  const pending = isAccountFavoritePending(props.type, props.item.id);
  const label = `${favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}: ${props.name}`;

  if (accountStatus === 'guest') {
    return (
      <Link to="/login" state={{ returnTo: location.pathname + location.search }} className="account-favorite-button"
        aria-label={`Entre para favoritar: ${props.name}`} title="Entre para favoritar">
        <Heart size={20} aria-hidden="true" />
      </Link>
    );
  }

  return (
    <div className="account-favorite-control">
      {accountStatus === 'error' ? (
        <div className="account-favorite-error" role="alert">
          <span>Não foi possível carregar favoritos: {accountError}</span>
          <button type="button" onClick={retryAccountFavorites}>Tentar novamente</button>
        </div>
      ) : (
        <button type="button" className={`account-favorite-button${favorite ? ' active' : ''}`}
          aria-label={label} aria-pressed={favorite} title={label} disabled={pending || accountStatus === 'loading'}
          onClick={async () => {
            setError('');
            try {
              await toggleAccountFavorite(props);
            } catch (reason) {
              setError(errorMessage(reason));
            }
          }}>
          <Heart size={20} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      )}
      {error ? <p className="account-favorite-error" role="alert">{error}</p> : null}
    </div>
  );
}
