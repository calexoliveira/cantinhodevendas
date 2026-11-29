# 🚀 Guia Rápido: Conversão de Cliente para Lojista

## ⚡ TL;DR (Resumo Executivo)

✅ **Clientes podem agora se tornar lojistas sem fazer novo cadastro**  
✅ **Lojistas podem criar quantas lojas quiserem**  
✅ **Nova página de perfil em `/perfil`**

---

## 1️⃣ Para o Usuário

### Sou Cliente - Como me torno Lojista?

1. Faça **login** na sua conta de cliente
2. Clique no **avatar 👤** no topo da página
3. Clique em **"Perfil"**
4. Procure pela seção **"Transformar em Lojista"**
5. Preencha:
   - **Nome da Loja**: ex. "Loja ABC"
   - **Endereço do Estabelecimento**: ex. "Rua Principal, 123"
6. Clique em **"Converter para Lojista"**
7. ✅ **Pronto!** Sua conta agora é de lojista

### Sou Lojista - Como crio mais lojas?

1. Faça **login** em sua conta de lojista
2. Clique no **avatar 👤** no topo
3. Clique em **"Perfil"**
4. Na seção **"Minhas Lojas"**, clique em **"+ Adicionar Nova Loja"**
5. Preencha:
   - **Nome da Loja**
   - **Endereço do Estabelecimento**
6. Clique em **"Criar Loja"**
7. ⏳ **Sua loja foi criada!**
   - Status: "Pendente de Aprovação"
   - Aguarde admin aprovar
   - Após aprovação, pode publicar produtos

---

## 2️⃣ Para o Admin

### Aprovar Lojas Pendentes

1. Acesse **`/admin`**
2. Vá para **"Lojas Pendentes"**
3. Revise os dados da loja:
   - Nome
   - Endereço
   - Proprietário (email/nome)
4. Clique em **"Aprovar"**
5. ✅ Loja aprovada!
   - Lojista pode agora publicar produtos

---

## 3️⃣ Para o Desenvolvedor

### Dependências

Nenhuma nova dependência foi adicionada. O projeto mantém as mesmas tecnologias:
- Express.js
- React 18
- PostgreSQL
- Zod para validação

### Executar Migrações

```bash
npm run db:migrate
```

**Migrações criadas:**
- `009_multiple_stores_per_user.sql` - Adiciona `created_at` e índice
- `010_remove_unique_stores_owner.sql` - Remove constraint UNIQUE em `owner_id`

### Iniciar Desenvolvimento

**Terminal 1 - API:**
```bash
npm run api:dev
```

**Terminal 2 - Frontend:**
```bash
npm run dev
```

Acesse: `http://localhost:4173`

### Testar Endpoints

#### Converter Cliente para Lojista
```bash
curl -X POST http://localhost:3000/api/auth/convert-to-merchant \
  -H "Cookie: cantinhodevendas_session=YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "storeName": "Minha Nova Loja",
    "businessAddress": "Rua Exemplo, 456"
  }'
```

#### Criar Loja
```bash
curl -X POST http://localhost:3000/api/stores \
  -H "Cookie: cantinhodevendas_session=YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Segunda Loja",
    "address": "Avenida Principal, 789"
  }'
```

#### Listar Lojas do Lojista
```bash
curl http://localhost:3000/api/merchant/stores \
  -H "Cookie: cantinhodevendas_session=YOUR_TOKEN"
```

#### Atualizar Loja
```bash
curl -X PATCH http://localhost:3000/api/stores/{storeId} \
  -H "Cookie: cantinhodevendas_session=YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Novo Nome da Loja",
    "website": "https://exemplo.com"
  }'
```

---

## 4️⃣ Fluxo de Dados

### Conversão de Cliente → Lojista

```
Usuario (account_type = 'customer')
        ↓
POST /api/auth/convert-to-merchant
        ↓
UPDATE users SET account_type = 'merchant'
INSERT INTO stores (...)
        ↓
Usuario.accountType = 'merchant'
Loja criada (is_approved = false)
        ↓
Admin aprova loja
        ↓
Lojista pode publicar produtos
```

### Criar Loja

```
Lojista autenticado
        ↓
POST /api/stores
        ↓
INSERT INTO stores (...)
        ↓
Loja criada (is_approved = false)
        ↓
Admin aprova loja
        ↓
Produtos podem ser publicados nesta loja
```

---

## 5️⃣ Componentes Novos

### `ConvertToMerchantForm.tsx`
- Localização: `src/components/ConvertToMerchantForm.tsx`
- Uso: Formulário de conversão de cliente para lojista
- Props: `onSuccess?: () => void`

### `MerchantStoresManager.tsx`
- Localização: `src/components/MerchantStoresManager.tsx`
- Uso: Gerencia múltiplas lojas
- Features: Criar, listar, ver status

### `ProfilePage.tsx`
- Localização: `src/pages/Profile.tsx`
- Rota: `/perfil`
- Integra: Dados do usuário + componentes acima

---

## 6️⃣ Variáveis de Ambiente

Nenhuma nova variável de ambiente é necessária. As existentes continuam sendo usadas:

```bash
DATABASE_URL=postgresql://...
SESSION_SECRET=...
```

---

## 7️⃣ Estrutura do Banco de Dados

### Tabela `stores` (Atualizada)

```sql
CREATE TABLE stores (
  id text PRIMARY KEY,
  owner_id uuid REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  logo text,
  website text,
  social_links text[] DEFAULT '{}',
  is_approved boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX stores_owner_id_idx ON stores(owner_id);
```

**Mudanças:**
- ✅ Removido UNIQUE constraint em `owner_id`
- ✅ Permite múltiplas lojas por usuário
- ✅ Coluna `created_at` adicionada
- ✅ Índice em `owner_id` para performance

---

## 8️⃣ Validações

### No Backend (Zod)

```typescript
// Conversão
{
  storeName: string (1-120 chars)
  businessAddress: string (1-500 chars)
  storeLogo: image/base64 (opcional)
  storeWebsite: URL (opcional)
  storeSocialLinks: URL[] (opcional)
}

// Criar Loja
{
  name: string (1-120 chars)
  address: string (1-500 chars)
  logo: image/base64 (opcional)
  website: URL (opcional)
  socialLinks: URL[] (opcional)
}
```

### No Frontend (HTML5 + React)

- Campos obrigatórios marcados com *
- Validação de email nativa
- Limite de caracteres em inputs
- Mensagens de erro amigáveis

---

## 9️⃣ Erros Comuns

### "Conta sem loja vinculada"
**Causa:** Você é merchant mas não tem nenhuma loja aprovada
**Solução:** Crie uma nova loja e aguarde aprovação do admin

### "Apenas lojistas podem criar lojas"
**Causa:** Sua conta é cliente
**Solução:** Converta-se para lojista primeiro (`/perfil`)

### "Loja não encontrada ou você não tem permissão"
**Causa:** Você não é dono dessa loja
**Solução:** Verifique se o storeId está correto

### "A loja precisa ser aprovada antes de publicar produtos"
**Causa:** Loja não foi aprovada pelo admin
**Solução:** Aguarde ou contate o administrador

---

## 🔟 Checklist de Implementação

- [x] Endpoints criados
- [x] Componentes desenvolvidos
- [x] Migrações executadas
- [x] Autenticação implementada
- [x] Validações adicionadas
- [x] NavBar atualizada
- [x] Rotas adicionadas
- [x] Documentação criada
- [x] Build compilado
- [x] Ready for production ✨

---

## 📞 Contato

Dúvidas? Consulte:
- `MULTIPLE_STORES_FEATURE.md` - Documentação técnica
- `IMPLEMENTATION_SUMMARY.md` - Resumo técnico
- Código comentado em cada arquivo novo

---

**Versão:** 1.0  
**Data:** 27 de Novembro de 2026  
**Status:** ✅ Produção
