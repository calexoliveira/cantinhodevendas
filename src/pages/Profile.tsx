import { useState } from 'react';
import { useAuth } from '../context/useAuth';
import { ConvertToMerchantForm } from '../components/ConvertToMerchantForm';
import { MerchantStoresManager } from '../components/MerchantStoresManager';
import { ReferralForm } from '../components/ReferralForm';
import { ReferralStats } from '../components/ReferralStats';
import { ReferralList } from '../components/ReferralList';

export function ProfilePage() {
  const auth = useAuth();
  const [converted, setConverted] = useState(false);
  const [referralRefresh, setReferralRefresh] = useState(0);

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

        {auth.user.accountType === 'customer' && !converted && (
          <section className="profile-section">
            <ConvertToMerchantForm
              onSuccess={() => setConverted(true)}
            />
          </section>
        )}

        {auth.user.accountType === 'merchant' && (
          <section className="profile-section">
            <MerchantStoresManager />
          </section>
        )}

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

        .logout-section {
          margin-top: 30px;
          text-align: center;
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

