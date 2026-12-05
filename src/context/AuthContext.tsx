import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiRequest, errorMessage } from '../api';
import type { BrazilianDocumentType } from '../utils/brazilianDocument';
import { AuthContext } from './useAuth';

export type AccountType = 'customer' | 'merchant';

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  canCreateStore: boolean;
  canCreateService: boolean;
  accountType: AccountType;
  documentNumber?: string | null;
  documentType?: BrazilianDocumentType | null;
  phone?: string | null;
  storeId?: string | null;
  storeApproved?: boolean | null;
  storeProductLimit?: number | null;
  storeName?: string | null;
  businessAddress?: string | null;
  storeLogo?: string | null;
  storeWebsite?: string | null;
  storeSocialLinks?: string[] | null;
  address?: string | null;
};

export type MerchantStore = {
  id: string;
  name: string;
  address: string;
  logo: string | null;
  website: string | null;
  socialLinks: string[];
  isApproved?: boolean;
  createdAt?: string;
};

export type StoreProfile = {
  storeLogo: string | null;
  storeWebsite: string | null;
  storeSocialLinks: string[];
};

export type RegistrationData = {
  name: string;
  email: string;
  password: string;
  referralCode?: string;
  accountType: 'customer';
  documentNumber: string;
  phone: string;
};

export type ConvertToMerchantData = {
  storeName: string;
  businessAddress: string;
  storeLogo?: string | null;
  storeWebsite?: string | null;
  storeSocialLinks?: string[];
  cnpj?: string;
};

export type AccountUpdate = {
  name: string;
  phone: string;
  address: string;
  currentPassword: string;
  newPassword?: string;
};

export type AuthContextValue = {
  user: AuthUser | null;
  merchants: MerchantStore[];
  login: (email: string, password: string) => Promise<AccountType>;
  register: (registration: RegistrationData) => Promise<void>;
  updateAddress: (address: string) => Promise<void>;
  updateAccount: (data: AccountUpdate) => Promise<void>;
  refreshUser: () => Promise<void>;
  deleteAccount: (currentPassword: string) => Promise<void>;
  updateStoreProfile: (profile: StoreProfile) => Promise<void>;
  convertToMerchant: (data: ConvertToMerchantData) => Promise<void>;
  updateStore: (storeId: string, store: { name?: string; address?: string; logo?: string | null; website?: string | null; socialLinks?: string[] }) => Promise<MerchantStore>;
  logout: () => Promise<void>;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [merchants, setMerchants] = useState<MerchantStore[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([
      apiRequest<{ user: AuthUser | null }>('/auth/me'),
      apiRequest<MerchantStore[]>('/stores'),
    ]).then(([session, stores]) => {
      if (active) {
        setUser(session.user);
        setMerchants(stores);
        setReady(true);
      }
    }).catch((reason: unknown) => {
      if (active) setError(errorMessage(reason));
    });
    return () => { active = false; };
  }, [attempt]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await apiRequest<{ user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(result.user);
    return result.user.accountType;
  }, []);

  const register = useCallback(async (registration: RegistrationData) => {
    const result = await apiRequest<{ user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(registration),
    });
    setUser(result.user);
  }, []);

  const convertToMerchant = useCallback(async (data: ConvertToMerchantData) => {
    const result = await apiRequest<{ user: AuthUser }>('/auth/convert-to-merchant', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setUser(result.user);
    setAttempt((prev) => prev + 1);
  }, []);

  const updateStore = useCallback(async (storeId: string, store: { name?: string; address?: string; logo?: string | null; website?: string | null; socialLinks?: string[] }) => {
    const result = await apiRequest<MerchantStore>(`/stores/${storeId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: store.name,
        address: store.address,
        logo: store.logo,
        website: store.website,
        socialLinks: store.socialLinks,
      }),
    });
    setMerchants((current) => current.map((s) => s.id === storeId ? result : s));
    setUser((current) => current?.storeId === storeId ? {
      ...current, storeName: result.name, businessAddress: result.address, storeLogo: result.logo,
      storeWebsite: result.website, storeSocialLinks: result.socialLinks,
    } : current);
    return result;
  }, []);

  const updateStoreProfile = useCallback(async (profile: StoreProfile) => {
    const result = await apiRequest<{ user: AuthUser }>('/stores/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
    setUser(result.user);
    setMerchants((current) => current.map((store) => store.id === result.user.storeId
      ? {
        ...store, logo: result.user.storeLogo ?? null, website: result.user.storeWebsite ?? null,
        socialLinks: result.user.storeSocialLinks ?? [],
      }
      : store));
  }, []);

  const updateAddress = useCallback(async (address: string) => {
    const result = await apiRequest<{ user: AuthUser }>('/auth/address', {
      method: 'PATCH',
      body: JSON.stringify({ address }),
    });
    setUser(result.user);
  }, []);

  const updateAccount = useCallback(async (data: AccountUpdate) => {
    const result = await apiRequest<{ user: AuthUser }>('/auth/account', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    setUser(result.user);
  }, []);

  const refreshUser = useCallback(async () => {
    const result = await apiRequest<{ user: AuthUser | null }>('/auth/me');
    setUser(result.user);
  }, []);

  const deleteAccount = useCallback(async (currentPassword: string) => {
    await apiRequest<void>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ currentPassword }),
    });
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest<void>('/auth/logout', { method: 'POST' });
      setUser(null);
    } catch (reason) {
      window.alert(errorMessage(reason));
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user, merchants, login, register, updateAddress, updateAccount, refreshUser, deleteAccount, updateStoreProfile, logout,
      convertToMerchant, updateStore,
    }),
    [user, merchants, login, register, updateAddress, updateAccount, refreshUser, deleteAccount, updateStoreProfile, logout,
      convertToMerchant, updateStore],
  );

  if (error) {
    return <main className="page-shell"><p role="alert">{error}</p><button type="button" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</button></main>;
  }
  if (!ready) return <main className="page-shell"><p>Conectando ao servidor...</p></main>;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
