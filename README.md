# Cantinho de Vendas

Cantinho de Vendas é uma vitrine de e-commerce fictícia desenvolvida com React + TypeScript e uma API Node.js com PostgreSQL. O projeto simula um marketplace com catálogo, autenticação, carrinho, checkout, favoritos e painel administrativo.

## Visão geral

A proposta do projeto é demonstrar uma experiência de compra realista para um marketplace de moda e lifestyle, com foco em:

- apresentação premium para conversão
- navegação simples e eficiente
- experiência de compra guiada
- contas de cliente, lojista e administrador
- fluxo completo de catálogo até checkout

## Funcionalidades principais

- Landing page premium com hero, destaques, seções de categoria e depoimentos publicados e salvos no PostgreSQL, separados por loja, produto e serviço
- Carrosséis na página inicial para produtos em destaque, produtos do bazar e serviços cadastrados, com navegação e controle de reprodução
- Catálogo completo com seletor de categorias e ordenação por relevância/preço
- Busca funcional por produtos
- Página de detalhes do produto
- Favoritos de produtos no navegador e de serviços e lojas na conta
- Carrinho com atualização de quantidade e valor total
- Fluxo de checkout com resumo do pedido
- Autenticação por sessão para clientes, lojistas e administradores
- Página de conta do cliente
- Edição de nome, telefone, endereço e senha no perfil; alterações de e-mail e CPF/CNPJ são feitas por administradores
- Cadastro de uma loja por conta, após autorização de um administrador; ao cadastrar, é possível substituir o CPF da conta por CNPJ
- Lojas criadas por usuários autorizados são publicadas imediatamente; lojas anteriores e seu estado de aprovação são preservados
- Cada loja pode cadastrar até 10 produtos; administradores podem aumentar o limite individualmente
- Administração de dados dos usuários e redefinição de senha; exclusão da própria conta com senha, incluindo lojas, produtos e serviços vinculados
- Área administrativa para cadastrar, editar e excluir produtos e serviços
- Tema claro e escuro com refinamento visual final

## Stack

- React
- TypeScript
- Vite
- React Router
- CSS moderno com design system próprio
- Node.js, Express e PostgreSQL

## Como executar localmente

É necessário ter Node.js 20 (a partir da versão 20.19), 22 (a partir da 22.13) ou 24 e posteriores, além de um banco PostgreSQL dedicado ao projeto. Crie o banco e um usuário com permissão para criar tabelas. Copie `.env.example` para `.env`, ajuste `DATABASE_URL` com os dados de conexão locais e configure `TEST_DATABASE_URL` para um banco separado, usado exclusivamente pelos testes. Nunca compartilhe ou versione esse arquivo.

```bash
npm install
npm run db:migrate
npm run db:seed
```

Em dois terminais separados, execute:

```bash
npm run api:dev
```

```bash
npm run dev
```

O frontend usa a porta 4173 e encaminha `/api` para a API na porta 3001. Se mudar `PORT` no `.env`, ajuste também `API_PROXY_TARGET` para a URL local correspondente. A API precisa estar disponível para carregar contas, lojas e catálogo.

### Redes sociais

O perfil exibe links diretos para as redes sociais da loja indicada por `SOCIAL_STORE_ID` no `.env`, sem verificar inscrições ou seguidores.

As migrações em `server/migrations` são aplicadas uma vez, em ordem de nome. Para mudanças futuras no banco, adicione uma nova migração numerada; não altere as já aplicadas. A migração 007 exige CPF/CNPJ únicos dentro de cada tabela; se já houver duplicidades em contas ou serviços, resolva-as antes de migrar. O seed insere a loja e os produtos de demonstração; execute-o com a API parada.

No cadastro e no painel do lojista, é possível informar um logo (PNG, JPEG, WebP ou GIF de até 256 KB), site e até 10 links de redes sociais. O site e as redes também podem ser editados no perfil da conta. Essas informações são opcionais e aparecem no catálogo de lojistas.

Em **Gerenciar conta**, usuários autorizados encontram os acessos ao cadastro de loja e ao formulário de serviços; lojistas já cadastrados acessam diretamente seu painel.

No cadastro de produtos, envie uma imagem (PNG, JPEG, WebP ou GIF de até 2 MB), informe o preço antes do desconto percentual e selecione a condição. Para produtos novos é obrigatório um código universal válido (GTIN-8, GTIN-12, GTIN-13 ou GTIN-14). Marca, modelo, cor, tamanho, peso e dimensões da embalagem são opcionais. Cada loja pode cadastrar até 10 produtos; administradores podem aumentar esse limite na área administrativa. Lojas anteriormente pendentes ainda precisam de aprovação administrativa para publicar produtos.

Novos produtos cadastrados como usados são marcados para o bazar; seminovos e recondicionados não são marcados automaticamente. A regra não altera produtos já cadastrados nem sua marcação ao editar. Produtos do bazar não aparecem na seção de produtos em destaque da página inicial.

O cadastro e a importação de serviços exigem login e autorização de um administrador. CPF/CNPJ são únicos separadamente entre contas e entre serviços; a mesma identificação pode aparecer uma vez em cada tipo. Serviços publicados são armazenados no PostgreSQL e exibidos no catálogo público com nome, cidade, telefone e até 10 links opcionais de redes sociais; CPF e CNPJ não são exibidos. Administradores podem editar ou excluir serviços no painel administrativo; os dados de CPF/CNPJ são preservados e não aparecem no painel. Serviços antigos salvos apenas no navegador podem ser importados manualmente na página de serviços, após confirmação; os dados locais não são apagados.

Administradores podem cadastrar, editar e remover patrocinadores no painel administrativo, informando o nome, a URL pública do logotipo e um site opcional. As marcas cadastradas aparecem no carrossel da página inicial; sem patrocinadores, o carrossel não é exibido. Execute `npm run db:migrate` para criar a tabela antes de usar o recurso.

Para salvar serviços e lojas favoritos na conta, execute `npm run db:migrate` antes de usar o recurso.

### Criar um administrador local

Não há credenciais de administrador predefinidas no banco. No PowerShell, defina o nome e o e-mail desejados e informe a senha sem exibi-la:

```powershell
$env:ADMIN_NAME = 'Nome do administrador'
$env:ADMIN_EMAIL = 'admin@exemplo.com'
$senha = Read-Host 'Senha do administrador' -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $senha).Password
npm run db:create-admin
Remove-Item Env:\ADMIN_PASSWORD, Env:\ADMIN_NAME, Env:\ADMIN_EMAIL
Remove-Variable senha
```

A senha deve ter pelo menos oito caracteres e não ultrapassar 72 bytes. Clientes e lojistas podem criar suas contas pelas telas de cadastro.

## Scripts

- `npm run dev` — inicia o ambiente em desenvolvimento
- `npm run api:dev` — inicia a API local
- `npm run db:migrate` — aplica migrações pendentes
- `npm run db:seed` — insere dados de demonstração
- `npm run db:create-admin` — cria um administrador com variáveis de ambiente
- `npm run build` — verifica os tipos e gera a versão de produção do frontend
- `npm run lint` — verifica o código
- `npm run api:test` — executa testes de integração usando `TEST_DATABASE_URL` do `.env` ou do ambiente
- `npm run preview` — visualiza a build localmente

Os testes da API carregam o `.env`, criam e removem esquemas temporários no banco indicado por `TEST_DATABASE_URL`; mantenha essa URL separada do banco da aplicação.

O catálogo de lojistas inclui uma loja de demonstração, vinculada aos produtos iniciais.
Ela é apenas uma vitrine e não possui conta de acesso. Produtos cadastrados por lojistas
continuam vinculados às respectivas lojas.

## Estrutura do projeto

- `src/pages/Home` — landing page com hero, coleções e destaques
- `src/pages/Produtos` — catálogo com filtros e busca
- `src/pages/Detalhes` — página de detalhes do produto
- `src/pages/Carrinho` — visão do carrinho
- `src/pages/Checkout` — fluxo de finalização da compra
- `src/pages/Login` — autenticação e cadastro
- `src/pages/Conta` — área da conta do cliente
- `src/pages/Favoritos` — lista de produtos salvos
- `src/pages/Admin` — painel administrativo
- `src/context` — autenticação, carrinho e favoritos
- `src/data/products.ts` — tipos e imagens do catálogo
- `server` — API, migrações e dados iniciais
- `shared` — definições compartilhadas entre frontend e API
- `src/styles.css` — sistema visual completo da aplicação

## Pitch profissional

O Cantinho de Vendas é uma experiência de marketplace premium desenvolvida para demonstrar como uma loja digital moderna pode unir estética, conversão e funcionalidade. O projeto combina uma identidade visual refinada com uma jornada de compra clara e eficiente, abordando os principais elementos de um storefront de alto nível: catálogo, autenticação, carrinho, checkout, gestão de produtos e personalização de experiência.

Esse projeto funciona como uma base sólida para apresentação de portfólio, demonstração de UI/UX e prova de domínio em React, arquitetura de componentes e fluxo de e-commerce front-end.

## Observação

Contas, lojas, produtos, serviços e favoritos de serviços e lojas são persistidos no PostgreSQL. Para favoritar serviços ou lojas, é necessário entrar na conta; esses favoritos ficam disponíveis em outros dispositivos. Favoritos de produtos e carrinho permanecem no navegador. Os dados antigos de contas, lojas e produtos no navegador não são migrados automaticamente. O checkout e os pagamentos continuam simulados.

A configuração fornecida é para desenvolvimento local. Antes de publicar o sistema, é necessário preparar a implantação com HTTPS e revisar segurança, privacidade, backups e os demais fluxos ainda simulados.
