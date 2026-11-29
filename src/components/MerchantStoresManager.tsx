import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { errorMessage } from '../api';

export function MerchantStoresManager() {
  const { user, merchants, fetchMerchantStores, createStore } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreAddress, setNewStoreAddress] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const fetchStores = async () => {
      try {
        setLoading(true);
        await fetchMerchantStores();
      } catch (reason: unknown) {
        setError(errorMessage(reason));
      } finally {
        setLoading(false);
      }
    };

    if (user?.accountType === 'merchant') {
      void fetchStores();
    }
  }, [user?.accountType, user?.id, fetchMerchantStores]);

  const handleCreateStore = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      await createStore({
        name: newStoreName.trim(),
        address: newStoreAddress.trim(),
        logo: null,
        website: null,
        socialLinks: [],
      });
      setNewStoreName('');
      setNewStoreAddress('');
      setShowForm(false);
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    } finally {
      setCreating(false);
    }
  }, [newStoreName, newStoreAddress, createStore]);

  if (user?.accountType !== 'merchant') {
    return null;
  }

  return (
    <div className="merchant-stores-manager">
      <h2>Minhas Lojas</h2>
      
      {error && <div className="error-message">{error}</div>}
      
      {loading ? (
        <p>Carregando lojas...</p>
      ) : (
        <>
          <div className="stores-list">
            {merchants.length === 0 ? (
              <p className="no-stores">Você ainda não tem nenhuma loja.</p>
            ) : (
              merchants.map((store) => (
                <div key={store.id} className="store-card">
                  <h3>{store.name}</h3>
                  <p><strong>Endereço:</strong> {store.address}</p>
                  <p>
                    <strong>Status:</strong>{' '}
                    <span className={store.isApproved ? 'status-approved' : 'status-pending'}>
                      {store.isApproved ? 'Aprovada' : 'Pendente de Aprovação'}
                    </span>
                  </p>
                  {store.createdAt && (
                    <p><strong>Criada em:</strong> {new Date(store.createdAt).toLocaleDateString('pt-BR')}</p>
                  )}
                </div>
              ))
            )}
          </div>

          {!showForm && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowForm(true)}
            >
              + Adicionar Nova Loja
            </button>
          )}

          {showForm && (
            <form onSubmit={handleCreateStore} className="new-store-form">
              <div className="form-group">
                <label htmlFor="newStoreName">Nome da Loja *</label>
                <input
                  id="newStoreName"
                  type="text"
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  placeholder="ex: Loja ABC"
                  required
                  maxLength={120}
                  disabled={creating}
                />
              </div>

              <div className="form-group">
                <label htmlFor="newStoreAddress">Endereço do Estabelecimento *</label>
                <input
                  id="newStoreAddress"
                  type="text"
                  value={newStoreAddress}
                  onChange={(e) => setNewStoreAddress(e.target.value)}
                  placeholder="ex: Rua Principal, 123, São Paulo - SP"
                  required
                  maxLength={500}
                  disabled={creating}
                />
              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  disabled={creating || !newStoreName.trim() || !newStoreAddress.trim()}
                  className="btn btn-primary"
                >
                  {creating ? 'Criando...' : 'Criar Loja'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowForm(false);
                    setError('');
                  }}
                  disabled={creating}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </>
      )}

      <style>{`
        .merchant-stores-manager {
          max-width: 800px;
          margin: 20px auto;
          padding: 20px;
        }

        .merchant-stores-manager h2 {
          font-size: 24px;
          margin-bottom: 20px;
          color: #333;
        }

        .error-message {
          padding: 12px;
          margin-bottom: 20px;
          background: #fee;
          color: #c33;
          border: 1px solid #fcc;
          border-radius: 4px;
          font-size: 14px;
        }

        .stores-list {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 16px;
          margin-bottom: 20px;
        }

        .store-card {
          padding: 16px;
          border: 1px solid #ddd;
          border-radius: 8px;
          background: #f9f9f9;
          transition: all 0.2s;
        }

        .store-card:hover {
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        }

        .store-card h3 {
          font-size: 16px;
          margin: 0 0 12px 0;
          color: #333;
        }

        .store-card p {
          margin: 8px 0;
          font-size: 13px;
          color: #666;
        }

        .status-approved {
          display: inline-block;
          padding: 4px 12px;
          background: #d4f1d4;
          color: #2d7a2d;
          border-radius: 12px;
          font-weight: 500;
          font-size: 12px;
        }

        .status-pending {
          display: inline-block;
          padding: 4px 12px;
          background: #fff3cd;
          color: #856404;
          border-radius: 12px;
          font-weight: 500;
          font-size: 12px;
        }

        .no-stores {
          padding: 20px;
          text-align: center;
          color: #999;
          font-size: 14px;
        }

        .new-store-form {
          padding: 20px;
          border: 1px solid #ddd;
          border-radius: 8px;
          background: #f9f9f9;
          margin-top: 20px;
        }

        .form-group {
          margin-bottom: 16px;
        }

        .form-group label {
          display: block;
          margin-bottom: 6px;
          font-weight: 500;
          color: #333;
          font-size: 14px;
        }

        .form-group input {
          width: 100%;
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 14px;
          font-family: inherit;
        }

        .form-group input:focus {
          outline: none;
          border-color: #666;
          box-shadow: 0 0 0 2px rgba(102, 102, 102, 0.1);
        }

        .form-group input:disabled {
          background: #f5f5f5;
          color: #999;
          cursor: not-allowed;
        }

        .form-actions {
          display: flex;
          gap: 12px;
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

        .btn-primary {
          background: #333;
          color: white;
          flex: 1;
        }

        .btn-primary:hover:not(:disabled) {
          background: #555;
        }

        .btn-primary:disabled {
          background: #ccc;
          cursor: not-allowed;
        }

        .btn-secondary {
          background: #e0e0e0;
          color: #333;
          flex: 1;
        }

        .btn-secondary:hover:not(:disabled) {
          background: #d0d0d0;
        }

        .btn-secondary:disabled {
          color: #999;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
