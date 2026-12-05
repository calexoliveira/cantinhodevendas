import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest, errorMessage } from '../api';
import type { Product } from '../data/products';
import type { ServiceListing } from '../data/services';
import type { MerchantStore } from './AuthContext';
import { useAuth } from './useAuth';
import { FavoritesContext } from './useFavorites';

type AccountFavorites = { services: ServiceListing[]; stores: MerchantStore[] };
type AccountFavorite =
  | { type: 'services'; item: ServiceListing }
  | { type: 'stores'; item: MerchantStore };
type AccountFavoritesState = {
  userId: string;
  status: 'loading' | 'ready' | 'error';
  data: AccountFavorites;
  error: string;
};

export type FavoritesContextValue = {
  favorites: Product[];
  toggleFavorite: (product: Product) => void;
  isFavorite: (productId: number) => boolean;
  accountFavorites: AccountFavorites;
  accountStatus: 'guest' | 'loading' | 'ready' | 'error';
  accountError: string;
  retryAccountFavorites: () => void;
  toggleAccountFavorite: (favorite: AccountFavorite) => Promise<void>;
  isAccountFavorite: (type: AccountFavorite['type'], id: string) => boolean;
  isAccountFavoritePending: (type: AccountFavorite['type'], id: string) => boolean;
};

const STORAGE_KEY = 'minhaloja.favorites';
const EMPTY_ACCOUNT_FAVORITES: AccountFavorites = { services: [], stores: [] };

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [accountState, setAccountState] = useState<AccountFavoritesState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pendingRef = useRef(new Set<string>());
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<Product[]>(() => {
    if (typeof window === 'undefined') {
      return [];
    }

    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (!stored) {
      return [];
    }

    try {
      return JSON.parse(stored) as Product[];
    } catch {
      return [];
    }
  });

  const toggleFavorite = useCallback((product: Product) => {
    setFavorites((current) => {
      const exists = current.some((item) => item.id === product.id);
      const nextFavorites = exists ? current.filter((item) => item.id !== product.id) : [...current, product];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFavorites));
      return nextFavorites;
    });
  }, []);

  const isFavorite = useCallback(
    (productId: number) => favorites.some((item) => item.id === productId),
    [favorites],
  );

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setAccountState({ userId, status: 'loading', data: EMPTY_ACCOUNT_FAVORITES, error: '' });
    apiRequest<AccountFavorites>('/favorites')
      .then((data) => {
        if (active) setAccountState({ userId, status: 'ready', data, error: '' });
      })
      .catch((reason: unknown) => {
        if (active) setAccountState({ userId, status: 'error', data: EMPTY_ACCOUNT_FAVORITES, error: errorMessage(reason) });
      });
    return () => { active = false; };
  }, [userId, attempt]);

  const currentState = accountState?.userId === userId ? accountState : null;
  const accountStatus = !userId ? 'guest' : currentState?.status ?? 'loading';
  const accountFavorites = currentState?.status === 'ready' ? currentState.data : EMPTY_ACCOUNT_FAVORITES;
  const accountError = currentState?.error ?? '';
  const retryAccountFavorites = useCallback(() => setAttempt((value) => value + 1), []);
  const isAccountFavorite = useCallback(
    (type: AccountFavorite['type'], id: string) => accountFavorites[type].some((item) => item.id === id),
    [accountFavorites],
  );
  const isAccountFavoritePending = useCallback(
    (type: AccountFavorite['type'], id: string) => pending.has(`${userId}:${type}:${id}`),
    [pending, userId],
  );
  const toggleAccountFavorite = useCallback(async (favorite: AccountFavorite) => {
    if (!userId || accountStatus !== 'ready') throw new Error('Entre na sua conta e carregue seus favoritos.');
    const key = `${userId}:${favorite.type}:${favorite.item.id}`;
    if (pendingRef.current.has(key)) return;
    const exists = isAccountFavorite(favorite.type, favorite.item.id);
    pendingRef.current.add(key);
    setPending(new Set(pendingRef.current));
    try {
      await apiRequest<void>(`/favorites/${favorite.type}/${encodeURIComponent(favorite.item.id)}`, {
        method: exists ? 'DELETE' : 'PUT',
      });
      setAccountState((current) => {
        if (!current || current.userId !== userId || current.status !== 'ready') return current;
        if (favorite.type === 'services') {
          const services = current.data.services.filter((item) => item.id !== favorite.item.id);
          return { ...current, data: { ...current.data, services: exists ? services : [...services, favorite.item] } };
        }
        const stores = current.data.stores.filter((item) => item.id !== favorite.item.id);
        return { ...current, data: { ...current.data, stores: exists ? stores : [...stores, favorite.item] } };
      });
    } finally {
      pendingRef.current.delete(key);
      setPending(new Set(pendingRef.current));
    }
  }, [userId, accountStatus, isAccountFavorite]);

  const value = useMemo<FavoritesContextValue>(
    () => ({
      favorites, toggleFavorite, isFavorite, accountFavorites, accountStatus, accountError, retryAccountFavorites,
      toggleAccountFavorite, isAccountFavorite, isAccountFavoritePending,
    }),
    [favorites, toggleFavorite, isFavorite, accountFavorites, accountStatus, accountError, retryAccountFavorites,
      toggleAccountFavorite, isAccountFavorite, isAccountFavoritePending],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}
