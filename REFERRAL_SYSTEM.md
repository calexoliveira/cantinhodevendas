# Sistema de Referência - Documentação Completa

## Visão Geral

O sistema de referência permite que usuários (clientes e lojistas) convidem outras pessoas para se cadastrarem na plataforma através de links personalizados. Os referentes ganham recompensas quando seus referenciados se registram.

## Funcionalidades Implementadas

### 1. Backend - Endpoints API

#### POST `/api/referrals`
Cria ou recupera o único link permanente do usuário autenticado.

**Autenticação:** Requerida  
**Body:** Vazio  
**Response:** 
```json
{
  "id": "referral-uuid",
  "referralCode": "REF12AB34CD",
  "referralUrl": "http://localhost:5000/cadastro/usuario?ref=REF12AB34CD"
}
```

#### GET `/api/referrals`
Lista todas as referências do usuário autenticado.

**Autenticação:** Requerida  
**Response:**
```json
[
  {
    "id": "referral-uuid",
    "referralCode": "REF12AB34CD",
    "status": "pending|registered|completed|declined",
    "referredUser": {
      "id": "user-uuid",
      "name": "João Silva",
      "email": "joao@example.com"
    },
    "createdAt": "2024-01-15T10:30:00Z",
    "registeredAt": "2024-01-16T15:45:00Z"
  }
]
```

#### GET `/api/referrals/stats`
Retorna estatísticas agregadas de referências e recompensas.

**Autenticação:** Requerida  
**Response:**
```json
{
  "totalReferrals": 10,
  "pendingReferrals": 3,
  "completedReferrals": 7,
  "totalRewardsEarned": 350,
  "pendingRewards": 2
}
```

#### POST `/api/referrals/claim`
Permite reivindicar uma recompensa pendente.

**Autenticação:** Requerida  
**Body:**
```json
{
  "referralId": "reward-uuid"
}
```

**Response:**
```json
{
  "message": "Recompensa reivindicada com sucesso!",
  "rewardAmount": 50
}
```

#### GET `/api/referrals/:referralCode/status` (Público)
Verifica o status de um código de referência (sem autenticação).

**Response:**
```json
{
  "status": "active",
  "isRegistered": false
}
```

### 2. Integração com Registro

Quando um novo usuário se cadastra com um `referralCode` válido, independente do e-mail:
1. Uma nova indicação é criada para o usuário cadastrado
2. A indicação fica vinculada ao dono permanente do código
3. Automaticamente uma recompensa é criada (padrão: 50 pontos)

**Exemplo de Registro com Referência:**
```bash
POST /api/auth/register
{
  "name": "Maria Santos",
  "email": "maria@example.com",
  "password": "senha123",
  "accountType": "customer",
  "documentNumber": "12345678900",
  "phone": "11999999999",
  "referralCode": "REF12AB34CD"
}
```

### 3. Banco de Dados

#### Tabelas Criadas (Migrações 011 e 012)

**referral_links**
```sql
- id: UUID (PK)
- referrer_id: UUID (FK → users.id, UNIQUE)
- referral_code: TEXT (UNIQUE)
```

**referrals**
```sql
- id: UUID (PK)
- referrer_id: UUID (FK → users.id)
- registered_user_id: UUID (FK → users.id, nullable)
- referred_name: TEXT
- referred_email: TEXT
- referral_code: TEXT
- status: VARCHAR (pending|registered|completed|declined)
- created_at: TIMESTAMP
- registered_at: TIMESTAMP (nullable)
```

**referral_rewards**
```sql
- id: UUID (PK)
- referral_id: UUID (FK → referrals.id, CASCADE)
- reward_amount: NUMERIC(10,2)
- claimed_at: TIMESTAMP (nullable)
- created_at: TIMESTAMP
```

**user_referral_stats** (View)
```
- user_id: UUID
- total_referrals: INT
- pending_referrals: INT
- completed_referrals: INT
- total_rewards: NUMERIC
```

### 4. Componentes React

#### ReferralForm.tsx
Componente que carrega ou cria o link permanente de referência.

**Props:**
- `onReferralCreated?()` - Callback quando link é criado

**Features:**
- Exibir o único link permanente do usuário
- Copiar link para clipboard
- Compartilhar via Web Share API
- Display do URL gerado

#### ReferralStats.tsx
Dashboard com estatísticas de referências.

**Props:**
- `refreshTrigger?` - Trigger para recarregar dados

**Exibe:**
- Total de referências
- Referências completadas
- Recompensas pendentes
- Total recompensas ganhas

#### ReferralList.tsx
Tabela com histórico de todas as referências.

**Props:**
- `refreshTrigger?` - Trigger para recarregar dados

**Colunas:**
- Código da referência
- Usuário referido (nome e email)
- Status
- Data de criação
- Data de registro

## Fluxo de Uso

### Para o Referente (pessoa que convida)

1. Acessa `/perfil`
2. Na seção "Programa de Referência", o sistema exibe seu link permanente
3. O código pertence ao usuário, não a um e-mail específico (ex: `REF12AB34CD`)
4. Pode copiar o link ou compartilhar via Web Share API
5. Envia o link para conhecidos/clientes
6. Visualiza no "Histórico de Referências" quem se cadastrou
7. Recompensas aparecem em "Suas Estatísticas de Referência"
8. Pode reivindicar recompensas quando disponível

### Para o Referenciado (pessoa que é convidada)

1. Recebe um link: `http://localhost:5000/cadastro/usuario?ref=REF12AB34CD`
2. Clica no link (a referência é capturada na URL)
3. Preenche o formulário de registro normalmente
4. Submete e é registrado
5. Uma referência é criada e vinculada automaticamente ao dono do link
6. Recompensa é criada para o referente

## Fluxo de Status da Referência

```
pending → registered → completed → (claimed)
                  ↓
              declined
```

- **pending**: Link gerado, ainda sem cliques ou registros
- **registered**: Usuário clicou no link e se cadastrou
- **completed**: Referência validada completamente (futuro: após primeira compra)
- **declined**: Referência cancelada/rejeitada

## Configurações e Recompensas

**Recompensa Padrão:** 50 pontos por referência bem-sucedida

Pode ser ajustado em `server/app.ts` na função de POST `/api/auth/register`:
```typescript
await client.query(
  `INSERT INTO referral_rewards (referral_id, reward_amount, created_at)
   VALUES ($1, $2, NOW())`,
  [referral.rows[0].id, 50], // Alterar este valor
);
```

## Segurança

✅ Autenticação obrigatória para criar referências  
✅ Validação de códigos de referência no registro  
✅ Verificação de propriedade antes de reivindicar recompensas  
✅ Códigos únicos (UNIQUE constraint)  
✅ Transações de banco de dados para integridade

## Futuras Melhorias

- [ ] Recompensas escalonadas (primeira referência vale mais)
- [ ] Referência deve ter primeira compra para ser considerada "completa"
- [ ] Resgate de recompensas em cupons/desconto
- [ ] Leaderboard de top referrers
- [ ] Notificações quando alguém usa seu link
- [ ] Programa de afiliados com comissão
- [ ] Diferentes tipos de recompensas (pontos, desconto %, crédito)
- [ ] Limite de referências por usuário

## Teste da Funcionalidade

### 1. Teste de Criação de Referência
```bash
curl -X POST http://localhost:5000/api/referrals \
  -H "Cookie: cantinhodevendas_session=SEU_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### 2. Teste de Registro com Referência
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Novo Cliente",
    "email": "novo@example.com",
    "password": "senha123",
    "accountType": "customer",
    "documentNumber": "98765432100",
    "phone": "11988888888",
    "referralCode": "REF12AB34CD"
  }'
```

### 3. Teste de Listar Referências
```bash
curl http://localhost:5000/api/referrals \
  -H "Cookie: cantinhodevendas_session=SEU_TOKEN"
```

### 4. Teste de Estatísticas
```bash
curl http://localhost:5000/api/referrals/stats \
  -H "Cookie: cantinhodevendas_session=SEU_TOKEN"
```

## Arquivos Modificados/Criados

### Criados
- `server/migrations/011_referral_system.sql` - Migração do banco
- `src/components/ReferralForm.tsx` - Componente de criação de referências
- `src/components/ReferralStats.tsx` - Componente de estatísticas
- `src/components/ReferralList.tsx` - Componente de histórico
- `REFERRAL_SYSTEM.md` - Documentação (este arquivo)

### Modificados
- `server/app.ts` - Adição de 5 endpoints de referência
- `src/pages/Profile.tsx` - Integração dos componentes de referência
- `package.json` - Adição de dependência lucide-react

## Próximos Passos

1. Testar fluxo completo de referência no navegador
2. Ajustar valor das recompensas conforme necessário
3. Implementar notificações quando referência é completada
4. Adicionar resgate de recompensas
5. Integrar com sistema de pontos/cupons existente
