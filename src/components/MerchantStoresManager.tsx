import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, errorMessage } from '../api';
import { useAuth } from '../context/useAuth';
import type { MerchantStore } from '../context/AuthContext';
import { parseStoreProfile, type StoreProfileForm } from '../utils/storeProfile';
import { StoreProfileFields } from './StoreProfileFields';
import { StoreLogo } from './StoreLogo';

function StoreContacts({ store, onSaved }: { store: MerchantStore; onSaved: (updated: MerchantStore) => void }) {
  const { updateStore } = useAuth();
  const [form, setForm] = useState<StoreProfileForm>({
    logo: store.logo,
    website: store.website ?? '',
    socialLinks: store.socialLinks.join('\n'),
  });
  const [busy, setBusy] = useState(false);
  const [logoLoading, setLogoLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      const profile = parseStoreProfile(form);
      const updated = await updateStore(store.id, {
        logo: profile.storeLogo,
        website: profile.storeWebsite,
        socialLinks: profile.storeSocialLinks,
      });
      onSaved(updated);
      setSaved(true);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="store-contacts-form" onSubmit={(event) => void handleSubmit(event)}>
      <fieldset disabled={busy}>
        <StoreProfileFields
          value={form}
          onChange={(next) => { setSaved(false); setForm(next); }}
          onReadingChange={setLogoLoading}
        />
      </fieldset>
      {error ? <p role="alert">{error}</p> : null}
      {saved ? <p role="status">Informações da loja salvas.</p> : null}
      <button type="submit" className="primary-btn" disabled={busy || logoLoading}>
        {busy ? 'Salvando...' : 'Salvar informações'}
      </button>
    </form>
  );
}

export function MerchantStoresManager() {
  const [stores, setStores] = useState<MerchantStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<MerchantStore[]>('/merchant/stores')
      .then((result) => { if (active) setStores(result); })
      .catch((reason: unknown) => { if (active) setError(errorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="merchant-stores-manager">
      <h2>Minha loja</h2>
      {error ? <p role="alert">{error}</p> : null}
      {loading ? <p>Carregando lojas...</p> : stores.length ? stores.map((store) => (
        <article className="store-card" key={store.id}>
          <StoreLogo name={store.name} logo={store.logo} />
          <h3>{store.name}</h3>
          <p><strong>Endereço:</strong> {store.address}</p>
          <p><strong>Status:</strong> {store.isApproved ? 'Aprovada' : 'Pendente de aprovação'}</p>
          <StoreContacts store={store} onSaved={(updated) => setStores((current) => current.map(
            (item) => item.id === updated.id ? updated : item,
          ))} />
        </article>
      )) : !error ? <p>Nenhuma loja vinculada a esta conta.</p> : null}
      <style>{`
        .merchant-stores-manager .store-card {
          padding: 16px;
          margin-bottom: 16px;
          border: 1px solid #ddd;
          border-radius: 8px;
          background: #f9f9f9;
          color: #333;
        }
        .merchant-stores-manager .store-card p { margin: 8px 0; }
        .store-contacts-form { display: grid; gap: 12px; margin-top: 16px; }
        .store-contacts-form fieldset { display: grid; gap: 12px; padding: 0; margin: 0; border: 0; min-width: 0; }
        .store-contacts-form label { display: grid; gap: 6px; font-weight: 600; }
        .store-contacts-form input, .store-contacts-form textarea {
          width: 100%; padding: 10px; border: 1px solid #bbb;
          border-radius: 6px; background: white; color: #222; font: inherit;
        }
        .store-contacts-form textarea { resize: vertical; }
        .store-contacts-form button { justify-self: start; }
      `}</style>
    </div>
  );
}
