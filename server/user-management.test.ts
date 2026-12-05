import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { z } from 'zod';

test('store registration and administrative user management enforce document rules', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, 'Configure TEST_DATABASE_URL para um banco PostgreSQL de testes.');
  const schema = `users_test_${randomBytes(8).toString('hex')}`;
  const control = new pg.Client({ connectionString: databaseUrl });
  await control.connect();
  await control.query(`CREATE SCHEMA "${schema}"`);
  const url = new URL(databaseUrl);
  url.searchParams.set('options', `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  let server: ReturnType<typeof import('./app').app.listen> | undefined;
  let testPool: typeof import('./db').pool | undefined;
  try {
    await control.query(`SET search_path TO "${schema}"`);
    const directory = new URL('./migrations/', import.meta.url);
    const migrations = (await readdir(directory)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();
    for (const migration of migrations) await control.query(await readFile(new URL(migration, directory), 'utf8'));
    const adminId = randomUUID();
    await control.query(
      `INSERT INTO users (id, name, email, password_hash, account_type, is_admin, phone)
       VALUES ($1, 'Admin', 'admin@example.invalid', $2, 'customer', true, '11999999999')`,
      [adminId, await bcrypt.hash('senha-admin', 12)],
    );
    const { app } = await import('./app');
    testPool = (await import('./db')).pool;
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;
    const request = (path: string, method = 'GET', body?: unknown, cookie?: string) => fetch(`${base}${path}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const cookieOf = (response: Response) => {
      const cookie = response.headers.get('set-cookie')?.split(';')[0];
      assert.ok(cookie);
      return cookie;
    };
    const login = async (email: string, password: string) => {
      const response = await request('/api/auth/login', 'POST', { email, password });
      assert.equal(response.status, 200);
      return cookieOf(response);
    };
    const registration = {
      name: 'Cliente', email: 'cliente@example.invalid', password: 'senha-cliente',
      accountType: 'customer', documentNumber: '52998224725', phone: '11999999998',
    };
    assert.equal((await request('/api/auth/register', 'POST', {
      ...registration, accountType: 'merchant',
    })).status, 400);
    const first = await request('/api/auth/register', 'POST', registration);
    assert.equal(first.status, 201);
    const firstCookie = cookieOf(first);
    const firstUser = z.object({ user: z.object({ id: z.string() }) }).parse(await first.json()).user;
    const second = await request('/api/auth/register', 'POST', {
      ...registration, email: 'segundo@example.invalid', documentNumber: '11144477735',
    });
    assert.equal(second.status, 201);
    const secondCookie = cookieOf(second);
    const secondUser = z.object({ user: z.object({ id: z.string() }) }).parse(await second.json()).user;
    const third = await request('/api/auth/register', 'POST', {
      ...registration, email: 'terceiro@example.invalid', documentNumber: '12345678909',
    });
    assert.equal(third.status, 201);
    const thirdCookie = cookieOf(third);
    const thirdUser = z.object({ user: z.object({ id: z.string() }) }).parse(await third.json()).user;

    const store = { storeName: 'Minha loja', businessAddress: 'Rua de teste' };
    const authorizationPath = (id: string) => `/api/admin/users/${id}/store-authorization`;
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', store, firstCookie)).status, 403);
    assert.equal((await request(authorizationPath(firstUser.id), 'PATCH', { authorized: true })).status, 401);
    assert.equal((await request(authorizationPath(firstUser.id), 'PATCH', { authorized: true }, thirdCookie)).status, 403);
    const adminCookie = await login('admin@example.invalid', 'senha-admin');
    for (const id of [firstUser.id, secondUser.id, thirdUser.id]) {
      assert.equal((await request(authorizationPath(id), 'PATCH', { authorized: true }, adminCookie)).status, 200);
    }
    assert.equal((await request(authorizationPath(firstUser.id), 'PATCH', { authorized: false }, adminCookie)).status, 200);
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', store, firstCookie)).status, 403);
    assert.equal((await request(authorizationPath(firstUser.id), 'PATCH', { authorized: true }, adminCookie)).status, 200);
    const preserved = await request('/api/auth/convert-to-merchant', 'POST', store, firstCookie);
    assert.equal(preserved.status, 200);
    const preservedUser = z.object({ user: z.object({
      id: z.string(), accountType: z.string(), documentNumber: z.string(), documentType: z.string(),
      storeId: z.string(), storeApproved: z.boolean(), canCreateStore: z.boolean(),
    }) }).parse(await preserved.json()).user;
    assert.equal(preservedUser.id, firstUser.id);
    assert.equal(preservedUser.accountType, 'merchant');
    assert.equal(preservedUser.documentNumber, registration.documentNumber);
    assert.equal(preservedUser.documentType, 'cpf');
    assert.equal(preservedUser.storeApproved, true);
    assert.equal(preservedUser.canCreateStore, false);
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', { ...store, cnpj: '11222333000181' }, firstCookie)).status, 409);
    assert.equal((await request('/api/stores', 'POST', { name: 'Outra loja', address: 'Rua' }, firstCookie)).status, 409);
    assert.equal((await request(authorizationPath(firstUser.id), 'PATCH', { authorized: true }, adminCookie)).status, 409);
    const storePath = `/api/stores/${preservedUser.storeId}`;
    const contacts = { website: 'https://loja.example.invalid', socialLinks: ['https://social.example.invalid/loja'] };
    assert.equal((await request(storePath, 'PATCH', contacts, secondCookie)).status, 403);
    assert.equal((await request(storePath, 'PATCH', { ...contacts, website: 'javascript:alert(1)' }, firstCookie)).status, 400);
    assert.equal((await request(storePath, 'PATCH', contacts, firstCookie)).status, 200);
    const storedContacts = await control.query<{ website: string; social_links: string[] }>(
      'SELECT website, social_links FROM stores WHERE id = $1', [preservedUser.storeId],
    );
    assert.equal(storedContacts.rows[0].website, contacts.website);
    assert.deepEqual(storedContacts.rows[0].social_links, contacts.socialLinks);
    const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l/0AAAAASUVORK5CYII=';
    const withLogo = await request(storePath, 'PATCH', { ...contacts, logo }, firstCookie);
    assert.equal(withLogo.status, 200);
    assert.equal(z.object({ logo: z.string() }).parse(await withLogo.json()).logo, logo);
    const largestLogo = `data:image/png;base64,${Buffer.alloc(256 * 1024).toString('base64')}`;
    const longLink = `https://example.invalid/${'界'.repeat(2024)}`;
    const largeProfile = { logo: largestLogo, website: longLink, socialLinks: Array(10).fill(longLink) };
    assert.ok(Buffer.byteLength(JSON.stringify(largeProfile)) > 400 * 1024);
    const largeUpdate = await request(storePath, 'PATCH', largeProfile, firstCookie);
    assert.equal(largeUpdate.status, 200);
    assert.deepEqual(z.object({ logo: z.string(), website: z.string(), socialLinks: z.array(z.string()) })
      .parse(await largeUpdate.json()), largeProfile);
    const legacyUpdate = await request('/api/stores/profile', 'PATCH', {
      storeLogo: largestLogo, storeWebsite: longLink, storeSocialLinks: largeProfile.socialLinks,
    }, firstCookie);
    assert.equal(legacyUpdate.status, 200);
    const oversizedLogo = `data:image/png;base64,${Buffer.alloc(256 * 1024 + 1).toString('base64')}`;
    assert.equal((await request(storePath, 'PATCH', { logo: oversizedLogo }, firstCookie)).status, 400);
    assert.equal((await request(storePath, 'PATCH', { logo: 'x'.repeat(512 * 1024) }, firstCookie)).status, 413);
    assert.equal((await request('/api/auth/login', 'POST', { password: 'x'.repeat(33 * 1024) })).status, 413);
    const clearedLogo = await request(storePath, 'PATCH', { ...contacts, logo: null }, firstCookie);
    assert.equal(clearedLogo.status, 200);
    assert.deepEqual(z.object({ logo: z.null(), website: z.string(), socialLinks: z.array(z.string()) })
      .parse(await clearedLogo.json()), { logo: null, ...contacts });

    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', { ...store, cnpj: '123' }, secondCookie)).status, 400);
    const changed = await request('/api/auth/convert-to-merchant', 'POST', { ...store, cnpj: '11.222.333/0001-81' }, secondCookie);
    assert.equal(changed.status, 200);
    const changedUser = z.object({ user: z.object({ documentNumber: z.string(), documentType: z.string() }) })
      .parse(await changed.json()).user;
    assert.deepEqual(changedUser, { documentNumber: '11222333000181', documentType: 'cnpj' });
    assert.equal((await request(storePath, 'PATCH', contacts, secondCookie)).status, 404);
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', { ...store, cnpj: '11222333000181' }, thirdCookie)).status, 409);
    const thirdSession = z.object({ user: z.object({ accountType: z.string(), documentNumber: z.string() }) })
      .parse(await (await request('/api/auth/me', 'GET', undefined, thirdCookie)).json()).user;
    assert.equal(thirdSession.accountType, 'customer');
    assert.equal(thirdSession.documentNumber, '12345678909');
    const thirdConverted = await request('/api/auth/convert-to-merchant', 'POST', store, thirdCookie);
    assert.equal(thirdConverted.status, 200);
    assert.equal(z.object({ user: z.object({ documentNumber: z.string() }) })
      .parse(await thirdConverted.json()).user.documentNumber, '12345678909');

    assert.equal((await request('/api/admin/users')).status, 401);
    assert.equal((await request('/api/admin/users', 'GET', undefined, thirdCookie)).status, 403);
    const users = z.array(z.object({ id: z.string() }).passthrough())
      .parse(await (await request('/api/admin/users', 'GET', undefined, adminCookie)).json());
    assert.equal(users.length, 4);
    assert.ok(users.every((entry) => !('password_hash' in entry)));

    const edited = {
      name: 'Cliente atualizado', email: 'atualizado@example.invalid', phone: '11988888888',
      address: 'Endereço atualizado', documentNumber: '12345678909',
      currentPassword: 'senha-admin', newPassword: 'nova-senha',
    };
    const path = `/api/admin/users/${firstUser.id}`;
    assert.equal((await request(path, 'PATCH', edited, thirdCookie)).status, 403);
    assert.equal((await request(path, 'PATCH', { ...edited, currentPassword: 'errada' }, adminCookie)).status, 403);
    assert.equal((await request(path, 'PATCH', edited, adminCookie)).status, 409);
    assert.equal((await request(path, 'PATCH', {
      ...edited, email: 'terceiro@example.invalid', documentNumber: '52998224725',
    }, adminCookie)).status, 409);
    assert.equal((await request(path, 'PATCH', { ...edited, documentNumber: '123' }, adminCookie)).status, 400);
    const response = await request(path, 'PATCH', { ...edited, documentNumber: '11.444.777/0001-61' }, adminCookie);
    assert.equal(response.status, 200);
    const updated = z.object({ email: z.string(), documentNumber: z.string(), documentType: z.string() })
      .parse(await response.json());
    assert.deepEqual(updated, { email: edited.email, documentNumber: '11444777000161', documentType: 'cnpj' });
    assert.equal(z.object({ user: z.null() }).parse(await (await request('/api/auth/me', 'GET', undefined, firstCookie)).json()).user, null);
    assert.equal((await request('/api/auth/login', 'POST', { email: edited.email, password: registration.password })).status, 401);
    await login(edited.email, 'nova-senha');

    const concurrentOwnerId = randomUUID();
    await control.query(
      `INSERT INTO users (id, name, email, password_hash, account_type)
       VALUES ($1, 'Concorrência', 'race@example.invalid', $2, 'merchant')`,
      [concurrentOwnerId, await bcrypt.hash('senha-teste', 12)],
    );
    const clients = [new pg.Client({ connectionString: url.toString() }), new pg.Client({ connectionString: url.toString() })];
    try {
      await Promise.all(clients.map((client) => client.connect()));
      const attempts = await Promise.allSettled(clients.map((client) => client.query(
        'INSERT INTO stores (id, owner_id, name) VALUES ($1, $2, $3)', [randomUUID(), concurrentOwnerId, 'Loja'],
      )));
      assert.equal(attempts.filter((attempt) => attempt.status === 'fulfilled').length, 1);
      const rejected = attempts.find((attempt) => attempt.status === 'rejected');
      assert.ok(rejected && rejected.status === 'rejected');
      assert.equal(rejected.reason.code, '23505');
      assert.equal(rejected.reason.constraint, 'stores_one_per_owner');
      assert.equal((await control.query('SELECT id FROM stores WHERE owner_id = $1', [concurrentOwnerId])).rowCount, 1);
    } finally {
      await Promise.all(clients.map((client) => client.end()));
    }
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
    if (testPool) await testPool.end();
    await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control.end();
  }
});
