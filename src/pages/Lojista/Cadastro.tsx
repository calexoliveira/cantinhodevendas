import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ConvertToMerchantForm } from '../../components/ConvertToMerchantForm';
import { useAuth } from '../../context/useAuth';

export function CadastroLoja() {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (!user) return <Navigate to="/login" state={{ returnTo: '/lojista/cadastro' }} replace />;
  if (user.accountType === 'merchant') return <Navigate to="/lojista/painel" replace />;
  if (!user.canCreateStore) {
    return (
      <main className="page-shell">
        <header className="page-header">
          <h1>Cadastro de loja</h1>
          <p>O cadastro de loja fica disponível após autorização de um administrador.</p>
          <Link to="/perfil" className="secondary-btn">Voltar ao perfil</Link>
        </header>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <header className="page-header">
        <h1>Cadastro de loja</h1>
        <p>Informe os dados da sua loja para acessar o painel do lojista.</p>
      </header>
      <ConvertToMerchantForm onSuccess={() => navigate('/lojista/painel', { replace: true })} />
    </main>
  );
}
