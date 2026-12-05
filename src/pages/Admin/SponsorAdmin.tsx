import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, errorMessage } from '../../api';
import { sponsorInputSchema, type Sponsor } from '../../../shared/sponsors';

export function SponsorAdmin() {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSponsors(await apiRequest<Sponsor[]>('/sponsors'));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const reset = () => {
    setEditing(null);
    setName('');
    setLogoUrl('');
    setWebsiteUrl('');
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const parsed = sponsorInputSchema.safeParse({ name, logoUrl, websiteUrl: websiteUrl.trim() || null });
    if (!parsed.success) {
      setError('Informe o nome e URLs válidas iniciadas por http:// ou https://.');
      return;
    }
    setBusy(true);
    try {
      const sponsor = await apiRequest<Sponsor>(editing ? `/admin/sponsors/${encodeURIComponent(editing)}` : '/admin/sponsors', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSponsors((current) => editing ? current.map((item) => item.id === editing ? sponsor : item) : [...current, sponsor]);
      reset();
      setMessage('Patrocinador salvo.');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (sponsor: Sponsor) => {
    if (!window.confirm(`Deseja excluir o patrocinador "${sponsor.name}"?`)) return;
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await apiRequest<void>(`/admin/sponsors/${encodeURIComponent(sponsor.id)}`, { method: 'DELETE' });
      setSponsors((current) => current.filter((item) => item.id !== sponsor.id));
      if (editing === sponsor.id) reset();
      setMessage('Patrocinador removido.');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-products">
      <h2>Patrocinadores</h2>
      <p>As marcas cadastradas aparecem no carrossel da página inicial.</p>
      <form className="admin-form" onSubmit={(event) => void save(event)}>
        <label>Nome da marca
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
        </label>
        <label>URL do logotipo
          <input type="url" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} maxLength={2048} required />
        </label>
        <label>Site do patrocinador (opcional)
          <input type="url" value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} maxLength={2048} />
        </label>
        <div className="account-actions">
          <button type="submit" className="primary-btn" disabled={busy}>{busy ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar patrocinador'}</button>
          {editing ? <button type="button" className="secondary-btn" disabled={busy} onClick={reset}>Cancelar edição</button> : null}
        </div>
      </form>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {loading ? <p>Carregando patrocinadores...</p> : (
        <div className="admin-product-list">
          {sponsors.map((sponsor) => (
            <article key={sponsor.id} className="admin-product-item">
              <img src={sponsor.logoUrl} alt="" />
              <div><strong>{sponsor.name}</strong><small>{sponsor.websiteUrl ?? 'Sem site'}</small></div>
              <button type="button" className="secondary-btn" disabled={busy} onClick={() => {
                setEditing(sponsor.id);
                setName(sponsor.name);
                setLogoUrl(sponsor.logoUrl);
                setWebsiteUrl(sponsor.websiteUrl ?? '');
                setMessage('');
              }}>Editar</button>
              <button type="button" className="remove-item" disabled={busy} onClick={() => void remove(sponsor)}>Remover</button>
            </article>
          ))}
          {!sponsors.length && !error ? <p>Nenhum patrocinador cadastrado.</p> : null}
        </div>
      )}
      {!loading && error ? <button type="button" className="secondary-btn" onClick={() => void load()}>Recarregar lista</button> : null}
    </section>
  );
}
