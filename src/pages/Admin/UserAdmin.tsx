import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, errorMessage } from '../../api';
import { useAuth } from '../../context/useAuth';
import { formatBrazilianDocument, isValidBrazilianDocument } from '../../utils/brazilianDocument';

type AdminUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  documentNumber: string | null;
  documentType: 'cpf' | 'cnpj' | null;
  accountType: 'customer' | 'merchant';
  isAdmin: boolean;
  canCreateStore: boolean;
  canCreateService: boolean;
};

function UserEditor({ user, onSaved, onCancel }: {
  user: AdminUser;
  onSaved: (user: AdminUser) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [address, setAddress] = useState(user.address ?? '');
  const [documentNumber, setDocumentNumber] = useState(formatBrazilianDocument(user.documentNumber ?? ''));
  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!isValidBrazilianDocument(documentNumber)) {
      setError('Informe um CPF ou CNPJ válido.');
      return;
    }
    setBusy(true);
    try {
      const updated = await apiRequest<AdminUser>(`/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name, email, phone, address, documentNumber, currentPassword,
          ...(newPassword ? { newPassword } : {}),
        }),
      });
      await onSaved(updated);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-form-card">
      <h3>Editar usuário: {user.name}</h3>
      <form className="admin-form" onSubmit={(event) => void handleSubmit(event)}>
        <label>Nome
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
        </label>
        <label>E-mail
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
        </label>
        <label>CPF ou CNPJ
          <input value={documentNumber} onChange={(event) => setDocumentNumber(formatBrazilianDocument(event.target.value))}
            inputMode="numeric" maxLength={18} required />
        </label>
        <label>Telefone
          <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} required />
        </label>
        <label>Endereço
          <textarea value={address} onChange={(event) => setAddress(event.target.value)} maxLength={500} rows={3} />
        </label>
        <label>Nova senha do usuário (opcional)
          <input type="password" autoComplete="new-password" value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)} minLength={8} maxLength={72} />
        </label>
        <p>Alterar e-mail ou senha encerra as demais sessões do usuário.</p>
        <label>Sua senha de administrador
          <input type="password" autoComplete="current-password" value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)} maxLength={72} required />
        </label>
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <div className="account-actions">
          <button type="submit" className="primary-btn" disabled={busy}>{busy ? 'Salvando...' : 'Salvar usuário'}</button>
          <button type="button" className="secondary-btn" disabled={busy} onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </div>
  );
}

export function UserAdmin() {
  const { user, refreshUser } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [authorizationBusyId, setAuthorizationBusyId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setUsers(await apiRequest<AdminUser[]>('/admin/users'));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  const changeAuthorization = async (item: AdminUser, permission: 'store' | 'service') => {
    setError('');
    setMessage('');
    setAuthorizationBusyId(item.id);
    try {
      const authorized = permission === 'store' ? item.canCreateStore : item.canCreateService;
      const updated = await apiRequest<AdminUser>(
        `/admin/users/${encodeURIComponent(item.id)}/${permission}-authorization`, {
        method: 'PATCH',
        body: JSON.stringify({ authorized: !authorized }),
      });
      setUsers((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      const isAuthorized = permission === 'store' ? updated.canCreateStore : updated.canCreateService;
      const subject = permission === 'store' ? 'uma loja' : 'serviços';
      setMessage(isAuthorized
        ? `Usuário autorizado a cadastrar ${subject}.`
        : `Autorização para cadastrar ${subject} removida.`);
      if (updated.id === user?.id) {
        try {
          await refreshUser();
        } catch (reason) {
          setError(`Autorização atualizada, mas não foi possível atualizar a sessão: ${errorMessage(reason)}`);
        }
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setAuthorizationBusyId(null);
    }
  };

  return (
    <section className="admin-products">
      <h2>Usuários cadastrados</h2>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {editing ? (
        <UserEditor key={editing.id} user={editing} onCancel={() => setEditing(null)} onSaved={async (updated) => {
          setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
          setEditing(null);
          setMessage('Usuário atualizado.');
          if (updated.id === user?.id) {
            try {
              await refreshUser();
            } catch (reason) {
              setError(`Usuário atualizado, mas não foi possível atualizar a sessão: ${errorMessage(reason)}`);
            }
          }
        }} />
      ) : null}
      {loading ? <p>Carregando usuários...</p> : (
        <div className="admin-product-list">
          {users.map((item) => (
            <article key={item.id} className="admin-product-item">
              <div>
                <strong>{item.name}</strong>
                <span>{item.email}</span>
                <small>{item.documentNumber ? formatBrazilianDocument(item.documentNumber) : 'Documento não informado'}</small>
                {item.accountType === 'customer' ? <small>{item.canCreateStore ? 'Autorizado a cadastrar loja' : 'Sem autorização para cadastrar loja'}</small> : null}
                <small>{item.canCreateService ? 'Autorizado a cadastrar serviços' : 'Sem autorização para cadastrar serviços'}</small>
              </div>
              <button type="button" className="secondary-btn" onClick={() => { setMessage(''); setEditing(item); }}>
                Editar
              </button>
              {item.accountType === 'customer' ? (
                <button type="button" className="secondary-btn" disabled={authorizationBusyId !== null}
                  onClick={() => void changeAuthorization(item, 'store')}>
                  {authorizationBusyId === item.id ? 'Salvando...' : item.canCreateStore ? 'Revogar autorização de loja' : 'Autorizar loja'}
                </button>
              ) : null}
              <button type="button" className="secondary-btn" disabled={authorizationBusyId !== null}
                onClick={() => void changeAuthorization(item, 'service')}>
                {authorizationBusyId === item.id ? 'Salvando...' : item.canCreateService ? 'Revogar autorização de serviços' : 'Autorizar serviços'}
              </button>
            </article>
          ))}
          {!users.length && !error ? <p>Nenhum usuário cadastrado.</p> : null}
        </div>
      )}
      {!loading && error ? <button type="button" className="secondary-btn" onClick={() => void loadUsers()}>Tentar novamente</button> : null}
    </section>
  );
}
