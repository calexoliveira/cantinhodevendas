import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, errorMessage } from '../../api';

type StoreProductLimit = {
  id: string;
  name: string;
  ownerName: string | null;
  ownerEmail: string | null;
  isApproved: boolean;
  productLimit: number;
  productCount: number;
};

function StoreLimitEditor({ store, onSaved }: {
  store: StoreProductLimit;
  onSaved: (updated: StoreProductLimit) => void;
}) {
  const [limit, setLimit] = useState(String(store.productLimit));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      const updated = await apiRequest<{ productLimit: number }>(
        `/admin/stores/${encodeURIComponent(store.id)}/product-limit`,
        { method: 'PATCH', body: JSON.stringify({ productLimit: Number(limit) }) },
      );
      onSaved({ ...store, productLimit: updated.productLimit });
      setLimit(String(updated.productLimit));
      setSaved(true);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="admin-product-item">
      <div>
        <strong>{store.name}</strong>
        <span>Responsável: {store.ownerName ?? 'Não informado'}</span>
        {store.ownerEmail ? <small>{store.ownerEmail}</small> : null}
        <small>{store.productCount} produto(s) cadastrados · {store.isApproved ? 'Aprovada' : 'Pendente'}</small>
      </div>
      <form className="store-product-limit-form" onSubmit={(event) => void handleSubmit(event)}>
        <label>
          Limite de produtos
          <input
            type="number"
            min={Math.max(10, store.productCount)}
            max={2147483647}
            step="1"
            value={limit}
            onChange={(event) => { setLimit(event.target.value); setSaved(false); }}
            required
          />
        </label>
        <button type="submit" className="primary-btn" disabled={busy}>
          {busy ? 'Salvando...' : 'Salvar limite'}
        </button>
        {error ? <small className="auth-error" role="alert">{error}</small> : null}
        {saved ? <small role="status">Limite atualizado.</small> : null}
      </form>
    </article>
  );
}

export function StoreProductLimits() {
  const [stores, setStores] = useState<StoreProductLimit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStores = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStores(await apiRequest<StoreProductLimit[]>('/admin/stores/product-limits'));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadStores(); }, [loadStores]);

  return (
    <section className="admin-products">
      <h2>Limite de produtos por loja</h2>
      <p>O limite inicial é de 10 produtos. Ajuste cada loja individualmente.</p>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {loading ? <p>Carregando lojas...</p> : stores.length ? (
        <div className="admin-product-list">
          {stores.map((store) => (
            <StoreLimitEditor
              key={store.id}
              store={store}
              onSaved={(updated) => setStores((current) => current.map(
                (item) => item.id === updated.id ? updated : item,
              ))}
            />
          ))}
        </div>
      ) : !error ? <p>Nenhuma loja cadastrada.</p> : null}
      {!loading && error ? <button type="button" className="secondary-btn" onClick={() => void loadStores()}>Tentar novamente</button> : null}
    </section>
  );
}
