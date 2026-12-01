import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { errorMessage } from '../../api';
import {
  formatBrazilianDocument,
  getDocumentDigits,
  identifyBrazilianDocument,
  isValidBrazilianDocument,
} from '../../utils/brazilianDocument';

export function CadastroUsuario() {
  const navigate = useNavigate();
  const location = useLocation();
  const search = new URLSearchParams(location.search);
  const referralCode = search.get('ref')?.trim() || undefined;
  const forStore = search.get('loja') === '1';
  const { user, register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const documentType = identifyBrazilianDocument(documentNumber);
  const documentDigits = getDocumentDigits(documentNumber);
  const documentIsValid = isValidBrazilianDocument(documentNumber);

  if (user) {
    return <Navigate to={forStore ? '/perfil' : user.accountType === 'merchant' ? '/lojista/painel' : '/conta'} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!documentIsValid) {
      setError('Informe um CPF ou CNPJ válido.');
      return;
    }

    setBusy(true);
    try {
      await register({
        name,
        email,
        password,
        referralCode,
        accountType: 'customer',
        documentNumber,
        phone,
      });
      navigate(forStore ? '/perfil' : '/conta');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-shell">
      <section className="login-card registration-card">
        <h1>Cadastro de usuário</h1>
        <p>
          {forStore
            ? 'Crie sua conta de usuário primeiro. Após autorização de um administrador, cadastre sua loja no perfil.'
            : 'Crie sua conta para comprar e acompanhar seus pedidos.'}
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            Nome completo
            <input
              type="text"
              autoComplete="name"
              placeholder="Seu nome"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>

          <label>
            Telefone
            <input
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="(00) 00000-0000"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </label>

          <label>
            {documentType === 'cpf' ? 'CPF' : documentType === 'cnpj' ? 'CNPJ' : 'CPF ou CNPJ'}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Digite seu CPF ou CNPJ"
              value={documentNumber}
              onChange={(event) => {
                setDocumentNumber(formatBrazilianDocument(event.target.value));
                setError('');
              }}
              required
            />
            <small
              className={`document-feedback${documentDigits.length ? (documentIsValid ? ' valid' : ' invalid') : ''}`}
              aria-live="polite"
            >
              {!documentDigits.length
                ? 'O tipo será identificado automaticamente.'
                : !documentType
                  ? 'Informe 11 dígitos para CPF ou 14 para CNPJ.'
                  : documentIsValid
                    ? `${documentType.toUpperCase()} válido.`
                    : `${documentType.toUpperCase()} inválido.`}
            </small>
          </label>

          <label>
            E-mail
            <input
              type="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>

          <label>
            Senha
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Crie uma senha"
              minLength={8}
              maxLength={72}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>

          {error ? <p className="auth-error" role="alert">{error}</p> : null}

          <button type="submit" className="login-btn" disabled={busy}>
            Criar conta
          </button>
        </form>

        <p className="registration-login-link">
          Já tem cadastro? <Link to="/login">Entrar</Link>
          {forStore ? ' e acesse seu perfil após receber autorização para cadastrar a loja.' : null}
        </p>
      </section>
    </main>
  );
}

export function CadastroLojista() {
  const { user } = useAuth();
  const location = useLocation();
  if (user) return <Navigate to="/perfil" replace />;
  const search = new URLSearchParams(location.search);
  search.set('loja', '1');
  return <Navigate to={`/cadastro/usuario?${search.toString()}`} replace />;
}
