import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { ConvertToMerchantForm } from '../components/ConvertToMerchantForm';
import { MerchantStoresManager } from '../components/MerchantStoresManager';
import { ReferralForm } from '../components/ReferralForm';
import { ReferralStats } from '../components/ReferralStats';
import { ReferralList } from '../components/ReferralList';
import { SocialEngagement } from '../components/SocialEngagement';
import { AccountSettings } from '../components/AccountSettings';
import { formatBrazilianDocument } from '../utils/brazilianDocument';
import '../components/referrals.css';

export function ProfilePage() {
  const auth = useAuth();
  const [converted, setConverted] = useState(false);
  const [referralRefresh, setReferralRefresh] = useState(0);

  const refreshAuthorization = async () => {
    try {
      await auth.refreshUser();
    } catch (reason) {
      window.alert(reason instanceof Error ? reason.message : 'Não foi possível atualizar o perfil.');
    }
  };

  if (!auth.user) {
    return (
      <main className="page-shell">
        <p>Faça login para acessar seu perfil.</p>
      </main>
    );
  }

  return (
    <main className="page-shell profile-page">
      <div className="profile-container">
        <h1>Meu Perfil</h1>

        <section className="profile-section">
          <h2>Informações Pessoais</h2>
          <div className="info-grid">
            <div className="info-item">
              <label>Nome</label>
              <p>{auth.user.name}</p>
            </div>
            <div className="info-item">
              <label>Email</label>
              <p>{auth.user.email}</p>
            </div>
            <div className="info-item">
              <label>{auth.user.documentType?.toUpperCase() ?? 'CPF/CNPJ'}</label>
              <p>{auth.user.documentNumber ? formatBrazilianDocument(auth.user.documentNumber) : 'Não informado'}</p>
            </div>
            <div className="info-item">
              <label>Tipo de Conta</label>
              <p>{auth.user.accountType === 'customer' ? 'Cliente' : 'Lojista'}</p>
            </div>
            {auth.user.phone && (
              <div className="info-item">
                <label>Telefone</label>
                <p>{auth.user.phone}</p>
              </div>
            )}
            {auth.user.address && (
              <div className="info-item">
                <label>Endereço</label>
                <p>{auth.user.address}</p>
              </div>
            )}
          </div>
        </section>

        <AccountSettings key={auth.user.id} user={auth.user} />

        {auth.user.accountType === 'customer' && auth.user.canCreateStore && !converted && (
          <section className="profile-section">
            <ConvertToMerchantForm
              onSuccess={() => setConverted(true)}
            />
          </section>
        )}

        {auth.user.accountType === 'customer' && !auth.user.canCreateStore && (
          <section className="profile-section">
            <p>O cadastro de loja fica disponível após autorização de um administrador.</p>
            <button type="button" className="secondary-btn" onClick={() => void refreshAuthorization()}>
              Atualizar autorização
            </button>
          </section>
        )}

        <section className="profile-section">
          {auth.user.canCreateService ? (
            <>
              <h2>Cadastro de serviços</h2>
              <p>Você está autorizado a cadastrar serviços.</p>
              <Link to="/servicos#cadastrar-servico" className="primary-btn">Cadastrar serviço</Link>
            </>
          ) : (
            <>
              <p>O cadastro de serviços fica disponível após autorização de um administrador.</p>
              <button type="button" className="secondary-btn" onClick={() => void refreshAuthorization()}>
                Atualizar autorização
              </button>
            </>
          )}
        </section>

        {auth.user.accountType === 'merchant' && (
          <section className="profile-section">
            <MerchantStoresManager />
          </section>
        )}

        <section className="profile-section">
          <SocialEngagement />
        </section>

        <section className="profile-section">
          <ReferralForm
            onReferralCreated={() => setReferralRefresh(prev => prev + 1)}
          />
        </section>

        <section className="profile-section">
          <ReferralStats refreshTrigger={referralRefresh} />
        </section>

        <section className="profile-section">
          <ReferralList refreshTrigger={referralRefresh} />
        </section>

        <div className="logout-section">
          <button
            type="button"
            className="btn btn-logout"
            onClick={() => auth.logout()}
          >
            Sair
          </button>
        </div>
      </div>

      <style>{`
        .profile-page {
          min-height: calc(100vh - 200px);
          padding: 40px 20px;
          background: #f5f5f5;
        }

        .profile-container {
          max-width: 900px;
          margin: 0 auto;
        }

        .profile-page h1 {
          font-size: 32px;
          margin-bottom: 30px;
          color: #333;
        }

        .profile-section {
          background: white;
          padding: 25px;
          margin-bottom: 20px;
          border-radius: 8px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }

        .profile-section h2 {
          font-size: 20px;
          margin-bottom: 20px;
          color: #333;
          border-bottom: 2px solid #f0f0f0;
          padding-bottom: 10px;
        }

        .info-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 20px;
        }

        .info-item {
          display: flex;
          flex-direction: column;
        }

        .info-item label {
          font-weight: 600;
          color: #666;
          font-size: 12px;
          text-transform: uppercase;
          margin-bottom: 6px;
        }

        .info-item p {
          font-size: 15px;
          color: #333;
          margin: 0;
          word-break: break-word;
        }

        .account-settings-form {
          display: grid;
          gap: 16px;
          margin-top: 16px;
        }

        .account-settings-form label {
          display: grid;
          gap: 6px;
          font-weight: 600;
          color: #333;
        }

        .account-settings-form input,
        .account-settings-form textarea {
          width: 100%;
          padding: 10px 12px;
          border: 1px solid #bbb;
          border-radius: 6px;
          background: white;
          color: #222;
          font: inherit;
        }

        .account-settings-form textarea {
          resize: vertical;
        }

        .account-settings-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          align-items: center;
        }

        .account-settings-error,
        .account-settings-success {
          margin-bottom: 12px;
          color: #a51d2d;
        }

        .account-settings-success {
          color: #237a3b;
        }

        .logout-section {
          margin-top: 30px;
          text-align: center;
        }

        .social-engagement h3 {
          margin: 0 0 8px;
          color: #333;
          font-size: 20px;
        }

        .social-engagement-list {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 12px;
          margin-top: 18px;
        }

        .social-engagement-item {
          border: 1px solid #ddd;
          border-radius: 8px;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .social-engagement-item > a {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #222;
          text-decoration: none;
        }

        .social-engagement-item svg {
          width: 22px;
          height: 22px;
        }

        .btn {
          padding: 12px 24px;
          border: none;
          border-radius: 4px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }

        .btn-logout {
          background: #dc3545;
          color: white;
          padding: 12px 48px;
        }

        .btn-logout:hover {
          background: #c82333;
        }

        @media (max-width: 768px) {
          .profile-page {
            padding: 20px 10px;
          }

          .profile-page h1 {
            font-size: 24px;
            margin-bottom: 20px;
          }

          .profile-section {
            padding: 16px;
            margin-bottom: 15px;
          }

          .info-grid {
            grid-template-columns: 1fr;
            gap: 15px;
          }
        }
      `}</style>
    </main>
  );
}

