import { useCallback, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { errorMessage } from '../api';
import { StoreProfileFields } from './StoreProfileFields';
import { parseStoreProfile, type StoreProfileForm } from '../utils/storeProfile';
import { formatBrazilianDocument, isValidBrazilianDocument, identifyBrazilianDocument } from '../utils/brazilianDocument';

export function ConvertToMerchantForm({ onSuccess }: { onSuccess?: () => void }) {
  const auth = useAuth();
  const [storeName, setStoreName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [changeDocument, setChangeDocument] = useState(false);
  const [cnpj, setCnpj] = useState('');
  const [storeProfile, setStoreProfile] = useState<StoreProfileForm>({ logo: null, website: '', socialLinks: '' });
  const [logoLoading, setLogoLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (changeDocument && (identifyBrazilianDocument(cnpj) !== 'cnpj' || !isValidBrazilianDocument(cnpj))) {
        throw new Error('Informe um CNPJ válido.');
      }
      await auth.convertToMerchant({
        storeName: storeName.trim(),
        businessAddress: businessAddress.trim(),
        ...(changeDocument ? { cnpj } : {}),
        ...parseStoreProfile(storeProfile),
      });
      setStoreName('');
      setBusinessAddress('');
      onSuccess?.();
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [storeName, businessAddress, changeDocument, cnpj, storeProfile, auth, onSuccess]);

  return (
    <div className="convert-merchant-form">
      <h2>Transformar em Lojista</h2>
      <p>Cadastre sua loja nesta conta para começar a vender. Ela será publicada após o cadastro.</p>
      
      {error && <div className="error-message">{error}</div>}
      
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="storeName">Nome da Loja *</label>
          <input
            id="storeName"
            type="text"
            value={storeName}
            onChange={(e) => setStoreName(e.target.value)}
            placeholder="ex: Loja ABC"
            required
            maxLength={120}
            disabled={loading}
          />
        </div>

        <div className="form-group">
          <label htmlFor="businessAddress">Endereço do Estabelecimento *</label>
          <input
            id="businessAddress"
            type="text"
            value={businessAddress}
            onChange={(e) => setBusinessAddress(e.target.value)}
            placeholder="ex: Rua Principal, 123, São Paulo - SP"
            required
            maxLength={500}
            disabled={loading}
          />
        </div>

        {auth.user?.documentType === 'cpf' ? (
          <div className="form-group">
            <label>
              <input type="checkbox" checked={changeDocument} onChange={(event) => setChangeDocument(event.target.checked)} />
              Substituir o CPF da conta por CNPJ
            </label>
            <small>A troca é opcional e só poderá ser feita agora. Depois, apenas um administrador poderá alterar o documento.</small>
            {changeDocument ? (
              <label>
                CNPJ
                <input value={cnpj} onChange={(event) => setCnpj(formatBrazilianDocument(event.target.value))}
                  inputMode="numeric" maxLength={18} required placeholder="00.000.000/0000-00" />
              </label>
            ) : null}
          </div>
        ) : null}

        <div className="store-registration-fields">
          <StoreProfileFields value={storeProfile} onChange={setStoreProfile} onReadingChange={setLogoLoading} />
        </div>

        <button
          type="submit"
          disabled={loading || logoLoading || !storeName.trim() || !businessAddress.trim()}
          className="btn btn-primary"
        >
          {loading ? 'Processando...' : 'Converter para Lojista'}
        </button>
      </form>

      <style>{`
        .convert-merchant-form {
          max-width: 500px;
          margin: 20px auto;
          padding: 20px;
          border: 1px solid #e0e0e0;
          border-radius: 8px;
          background: #f9f9f9;
        }

        .convert-merchant-form h2 {
          font-size: 20px;
          margin-bottom: 10px;
          color: #333;
        }

        .convert-merchant-form p {
          margin-bottom: 20px;
          color: #666;
          font-size: 14px;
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

        .form-group input[type="checkbox"] {
          width: auto;
          margin-right: 8px;
        }

        .store-registration-fields {
          display: grid;
          gap: 12px;
          margin-bottom: 16px;
        }

        .store-registration-fields label {
          display: grid;
          gap: 6px;
          color: #333;
        }

        .store-registration-fields input,
        .store-registration-fields textarea {
          width: 100%;
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font: inherit;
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
          width: 100%;
        }

        .btn-primary:hover:not(:disabled) {
          background: #555;
        }

        .btn-primary:disabled {
          background: #ccc;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
