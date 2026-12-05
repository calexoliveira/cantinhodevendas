import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../api';
import type { AuthUser } from '../context/AuthContext';
import { useAuth } from '../context/useAuth';

export function AccountSettings({ user }: { user: AuthUser }) {
  const { updateAccount, deleteAccount } = useAuth();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [address, setAddress] = useState(user.address ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await updateAccount({ name, phone, address, currentPassword, ...(newPassword ? { newPassword } : {}) });
      setCurrentPassword('');
      setNewPassword('');
      setEditing(false);
      setMessage('Dados da conta atualizados.');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (confirmation !== 'EXCLUIR') {
      setError('Digite EXCLUIR para confirmar.');
      return;
    }
    setBusy(true);
    try {
      await deleteAccount(deletePassword);
      window.location.assign('/login');
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  };

  return (
    <section className="profile-section account-settings">
      <h2>Gerenciar conta</h2>
      {message ? <p className="account-settings-success" role="status">{message}</p> : null}
      {error ? <p className="account-settings-error" role="alert">{error}</p> : null}
      {!editing && !deleting ? (
        <div className="account-settings-actions">
          <button type="button" className="secondary-btn" onClick={() => { setError(''); setMessage(''); setEditing(true); }}>
            Editar conta
          </button>
          <button type="button" className="btn btn-logout" onClick={() => { setError(''); setMessage(''); setDeleting(true); }}>
            Excluir conta
          </button>
          {user.accountType === 'merchant' || user.canCreateStore ? (
            <Link to={user.accountType === 'merchant' ? '/lojista/painel' : '/lojista/cadastro'} className="primary-btn">
              Acessar painel do lojista
            </Link>
          ) : null}
          {user.canCreateService ? (
            <Link to="/servicos#cadastrar-servico" className="primary-btn">Acessar painel de serviços</Link>
          ) : null}
        </div>
      ) : null}
      {editing ? (
        <form className="account-settings-form" onSubmit={handleUpdate}>
          <label>Nome
            <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
          </label>
          <p>Para alterar o e-mail ou CPF/CNPJ, procure um administrador.</p>
          <label>Telefone
            <input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} required />
          </label>
          <label>Endereço
            <textarea autoComplete="street-address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={500} rows={3} />
          </label>
          <label>Nova senha (opcional)
            <input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} maxLength={72} />
          </label>
          <label>Senha atual para confirmar
            <input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} maxLength={72} required />
          </label>
          <p>Ao alterar a senha, suas outras sessões serão encerradas.</p>
          <div className="account-settings-actions">
            <button type="submit" className="primary-btn" disabled={busy}>{busy ? 'Salvando...' : 'Salvar alterações'}</button>
            <button type="button" className="secondary-btn" disabled={busy} onClick={() => {
              setName(user.name); setPhone(user.phone ?? ''); setAddress(user.address ?? '');
              setCurrentPassword(''); setNewPassword(''); setError(''); setEditing(false);
            }}>Cancelar</button>
          </div>
        </form>
      ) : null}
      {deleting ? (
        <form className="account-settings-form" onSubmit={handleDelete}>
          <p>
            Esta ação é permanente. Suas lojas, produtos, serviços, indicações e recompensas
            serão removidos, e todas as suas sessões serão encerradas.
          </p>
          <p>Indicações feitas por outras pessoas podem manter o nome e o e-mail informados por elas.</p>
          <p>Dados armazenados neste navegador, como carrinho e favoritos, não serão apagados.</p>
          <label>Senha atual
            <input type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} maxLength={72} required />
          </label>
          <label>Digite EXCLUIR para confirmar
            <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" required />
          </label>
          <div className="account-settings-actions">
            <button type="submit" className="btn btn-logout" disabled={busy}>{busy ? 'Excluindo...' : 'Confirmar exclusão'}</button>
            <button type="button" className="secondary-btn" disabled={busy} onClick={() => {
              setDeletePassword(''); setConfirmation(''); setError(''); setDeleting(false);
            }}>Cancelar</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
