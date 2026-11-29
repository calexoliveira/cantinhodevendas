import { useCallback, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { errorMessage } from '../api';

export function ConvertToMerchantForm({ onSuccess }: { onSuccess?: () => void }) {
  const auth = useAuth();
  const [storeName, setStoreName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await auth.convertToMerchant({
        storeName: storeName.trim(),
        businessAddress: businessAddress.trim(),
      });
      setStoreName('');
      setBusinessAddress('');
      onSuccess?.();
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [storeName, businessAddress, auth, onSuccess]);

  return (
    <div className="convert-merchant-form">
      <h2>Transformar em Lojista</h2>
      <p>Converta sua conta para lojista e comece a vender produtos na plataforma.</p>
      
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

        <button
          type="submit"
          disabled={loading || !storeName.trim() || !businessAddress.trim()}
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
