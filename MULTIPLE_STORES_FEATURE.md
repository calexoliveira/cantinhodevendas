# Recurso: Múltiplas Lojas e Conversão de Cliente para Lojista

## Resumo das Mudanças

Este documento descreve as novas funcionalidades implementadas para permitir que clientes se tornem lojistas e gerenciem múltiplas lojas na plataforma.

## 🆕 Nuevas Funcionalidades

### 1. **Conversão de Cliente para Lojista**
- Clientes (customers) podem agora se converter em lojistas (merchants) sem precisar fazer um novo cadastro
- Localização: `/perfil` → Seção "Transformar em Lojista"
- Requer: Nome da loja e endereço do estabelecimento

### 2. **Gerenciamento de Múltiplas Lojas**
- Lojistas podem criar quantas lojas quiserem
- Cada loja é gerenciada independentemente
- Localização: `/perfil` → Seção "Minhas Lojas"
- Funcionalidades:
  - Criar nova loja
  - Visualizar status de aprovação (pendente/aprovada)
  - Atualizar dados da loja

### 3. **Nova Página de Perfil do Usuário**
- Rota: `/perfil`
- Displays:
  - Informações pessoais do usuário
  - Opção de conversão para lojista (apenas clientes)
  - Gerenciador de lojas (apenas lojistas)
  - Botão de logout

---

## 📊 Mudanças no Banco de Dados

### Nova Migração: `009_multiple_stores_per_user.sql`

**Alterações:**
1. Remove constraint `UNIQUE` em `stores.owner_id` para permitir múltiplas lojas por usuário
2. Adiciona coluna `created_at` em `stores` para rastrear criação
3. Cria índice em `stores.owner_id` para melhorar performance

**SQL:**
```sql
ALTER TABLE stores DROP CONSTRAINT stores_owner_id_fkey;
ALTER TABLE stores ADD CONSTRAINT stores_owner_id_fkey REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE stores ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX stores_owner_id_idx ON stores(owner_id);
```

---

## 🔧 Novos Endpoints da API

### 1. POST `/api/auth/convert-to-merchant`
Converte uma conta de cliente para lojista.

**Request:**
```json
{
  "storeName": "Minha Loja",
  "businessAddress": "Rua Principal, 123",
  "storeLogo": null,
  "storeWebsite": null,
  "storeSocialLinks": []
}
```

**Response:** `200 OK`
```json
{
  "user": { /* AuthUser com accountType = 'merchant' */ }
}
```

### 2. POST `/api/stores`
Cria uma nova loja para o lojista autenticado.

**Request:**
```json
{
  "name": "Loja ABC",
  "address": "Rua Principal, 123",
  "logo": null,
  "website": null,
  "socialLinks": []
}
```

**Response:** `201 Created`
```json
{
  "id": "uuid-string",
  "name": "Loja ABC",
  "address": "Rua Principal, 123",
  "logo": null,
  "website": null,
  "socialLinks": [],
  "isApproved": false
}
```

### 3. GET `/api/merchant/stores`
Retorna todas as lojas do lojista autenticado.

**Response:** `200 OK`
```json
[
  {
    "id": "uuid-string",
    "name": "Loja ABC",
    "address": "Rua Principal, 123",
    "logo": null,
    "website": null,
    "socialLinks": [],
    "isApproved": false,
    "createdAt": "2024-01-15T10:30:00Z"
  }
]
```

### 4. PATCH `/api/stores/:storeId`
Atualiza informações de uma loja específica.

**Request:**
```json
{
  "name": "Novo Nome",
  "address": "Novo Endereço",
  "logo": "data:image/png;base64,...",
  "website": "https://exemplo.com",
  "socialLinks": ["https://instagram.com/..."]
}
```

**Response:** `200 OK`
```json
{
  "id": "uuid-string",
  "name": "Novo Nome",
  "address": "Novo Endereço",
  "logo": "data:image/png;base64,...",
  "website": "https://exemplo.com",
  "socialLinks": ["https://instagram.com/..."],
  "isApproved": false
}
```

---

## 📁 Novos Componentes Frontend

### 1. `ConvertToMerchantForm.tsx`
Formulário para converter cliente em lojista.

**Props:**
- `onSuccess?: () => void` - Callback ao sucesso

**Features:**
- Validação de formulário
- Mensagens de erro
- Estados de carregamento

### 2. `MerchantStoresManager.tsx`
Gerenciador de lojas para lojistas.

**Features:**
- Listar todas as lojas
- Criar nova loja
- Visualizar status de aprovação
- Mostrar data de criação
- Tratamento de erros

---

## 📱 Atualizações de Componentes Existentes

### NavBar.tsx
- Adicionado link "/perfil" com ícone 👤
- Novo link no menu mobile para acessar perfil

### routes/index.tsx
- Adicionada rota: `GET /perfil` → `ProfilePage`

### context/AuthContext.tsx
**Novos tipos:**
- `ConvertToMerchantData` - Dados para conversão
- Atualizado `MerchantStore` com `isApproved` e `createdAt`

**Novos métodos:**
- `convertToMerchant(data)` - Converte cliente para lojista
- `createStore(store)` - Cria nova loja
- `updateStore(storeId, store)` - Atualiza loja
- `fetchMerchantStores()` - Carrega todas as lojas

---

## 🔐 Segurança e Validações

### Backend (Express)
- ✅ Autenticação obrigatória em todos os endpoints
- ✅ Validação com Zod em todos os inputs
- ✅ Rate limiting para criação de contas
- ✅ Verificação de propriedade (owner_id)
- ✅ Apenas merchant pode criar/atualizar lojas

### Frontend (React)
- ✅ Validação de formulários
- ✅ Mensagens de erro amigáveis
- ✅ Estados de carregamento
- ✅ Tratamento de erros de API

---

## 🚀 Como Usar

### Para Cliente Converter em Lojista:
1. Cliente faz login
2. Clica no avatar 👤 → "Perfil"
3. Preenche formulário "Transformar em Lojista"
4. Clica em "Converter para Lojista"
5. Sua conta agora é de merchant

### Para Lojista Criar Mais Lojas:
1. Lojista faz login
2. Clica no avatar 👤 → "Perfil"
3. Seção "Minhas Lojas" aparece
4. Clica em "+ Adicionar Nova Loja"
5. Preenche dados da nova loja
6. Clica em "Criar Loja"
7. Aguarda aprovação de admin

---

## 📋 Fluxo de Aprovação

```
Nova Loja (criada por merchant)
    ↓
is_approved = false (padrão)
    ↓
Admin verifica em /admin/stores/pending
    ↓
Admin aprova → is_approved = true
    ↓
Lojista pode publicar produtos
```

---

## 🔄 Próximas Melhorias (Sugestões)

- [ ] Permitir atualizar tipo de documento/CPF/CNPJ por lojista
- [ ] Dashboard com estatísticas por loja
- [ ] Transferir propriedade de loja para outro usuário
- [ ] Integração com múltiplas formas de pagamento por loja
- [ ] Relatórios de vendas por loja
- [ ] Webhooks para eventos de loja

---

## 🧪 Testes (Para Implementar)

```bash
# Executar migrações
npm run db:migrate

# Seed de dados (opcional)
npm run db:seed

# Iniciar desenvolvimento
npm run api:dev
npm run dev
```

---

## ⚠️ Notas Importantes

1. **Migração necessária**: Execute `npm run db:migrate` antes de usar
2. **Aprovação de admin**: Novas lojas requerem aprovação antes de publicar produtos
3. **1:1 user-store para clientes**: Clientes com loja têm apenas 1 loja (compatibilidade com código existente)
4. **Múltiplas lojas**: Apenas merchants podem ter múltiplas lojas

---

## 📞 Contato/Suporte

Para dúvidas ou problemas com estas funcionalidades, consulte a documentação da API ou abra uma issue no repositório.
