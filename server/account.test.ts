import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { z } from 'zod';

test('account editing and deletion are scoped to the authenticated user', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, 'Configure TEST_DATABASE_URL para um banco PostgreSQL de testes.');
  const schema = `account_test_${randomBytes(8).toString('hex')}`;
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
    const migrations = (await readdir(directory)).filter((file) =>
      /^\d+_.+\.sql$/.test(file) && !['016_store_authorization.sql', '017_store_product_limits.sql'].includes(file),
    ).sort();
    for (const migration of migrations) await control.query(await readFile(new URL(migration, directory), 'utf8'));

    const userId = randomUUID();
    const otherId = randomUUID();
    const storeIds = [randomUUID(), randomUUID()];
    const otherStoreId = randomUUID();
    const passwordHash = await bcrypt.hash('senha-atual', 12);
    await control.query(
      `INSERT INTO users (id, name, email, password_hash, account_type, phone)
       VALUES ($1, 'Usuário teste', 'conta@example.invalid', $3, 'merchant', '11999999999'),
              ($2, 'Outra pessoa', 'outra@example.invalid', $3, 'merchant', '11999999998')`,
      [userId, otherId, passwordHash],
    );
    for (const storeId of storeIds) {
      await control.query('INSERT INTO stores (id, owner_id, name, is_approved) VALUES ($1, $2, $3, true)',
        [storeId, userId, 'Loja teste']);
    }
    await control.query('INSERT INTO stores (id, owner_id, name, is_approved) VALUES ($1, $2, $3, true)',
      [otherStoreId, otherId, 'Outra loja']);
    for (const storeId of [...storeIds, otherStoreId]) {
      await control.query(
        `INSERT INTO products (store_id, name, category, price, image, description)
         VALUES ($1, 'Produto teste', 'Roupas', 10, 'https://example.invalid/item.png', 'Exemplo')`, [storeId],
      );
    }
    for (const [ownerId, document] of [[userId, '11144477735'], [otherId, '52998224725']]) {
      await control.query(
        `INSERT INTO services (id, owner_id, provider_type, provider_name, document_number, service_name,
         category, description, phone, city) VALUES ($1, $2, 'individual', 'Teste', $3, 'Serviço teste',
         'Tecnologia', 'Exemplo', '11999999999', 'Cidade')`, [randomUUID(), ownerId, document],
      );
    }
    await control.query("UPDATE users SET account_type = 'customer' WHERE id = $1", [userId]);
    await control.query(await readFile(new URL('016_store_authorization.sql', directory), 'utf8'));
    await control.query(await readFile(new URL('017_store_product_limits.sql', directory), 'utf8'));
    assert.equal((await control.query('SELECT account_type FROM users WHERE id = $1', [userId])).rows[0].account_type, 'merchant');
    assert.deepEqual(
      (await control.query('SELECT product_limit FROM stores ORDER BY id')).rows.map((row) => row.product_limit),
      [10, 10, 10],
    );
    assert.equal((await control.query('SELECT id FROM stores WHERE owner_id = $1', [userId])).rowCount, 2);
    await assert.rejects(
      control.query('INSERT INTO stores (id, owner_id, name) VALUES ($1, $2, $3)', [randomUUID(), userId, 'Terceira loja']),
      { code: '23505', constraint: 'stores_one_per_owner' },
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
    const login = async (email: string, password: string) => {
      const response = await request('/api/auth/login', 'POST', { email, password });
      assert.equal(response.status, 200);
      const cookie = response.headers.get('set-cookie')?.split(';')[0];
      assert.ok(cookie);
      return cookie;
    };

    const cookie = await login('conta@example.invalid', 'senha-atual');
    const otherSession = await login('conta@example.invalid', 'senha-atual');
    const refreshedUser = z.object({ user: z.object({
      accountType: z.string(), storeApproved: z.boolean(), storeProductLimit: z.number(),
    }) }).parse(await (await request('/api/auth/me', 'GET', undefined, cookie)).json()).user;
    assert.deepEqual(refreshedUser, { accountType: 'merchant', storeApproved: true, storeProductLimit: 10 });
    const update = {
      name: 'Novo nome', phone: '11977777777',
      address: 'Novo endereço', currentPassword: 'senha-atual', newPassword: 'nova-senha',
    };
    assert.equal((await request('/api/auth/account', 'PATCH', update)).status, 401);
    assert.equal((await request('/api/auth/account', 'PATCH', { ...update, currentPassword: 'errada' }, cookie)).status, 403);
    assert.equal((await request('/api/auth/account', 'PATCH', { ...update, email: 'outra@example.invalid' }, cookie)).status, 400);
    assert.equal((await request('/api/auth/account', 'PATCH', { ...update, documentNumber: '11144477735' }, cookie)).status, 400);
    assert.equal((await request('/api/auth/account', 'PATCH', { ...update, newPassword: 'curta' }, cookie)).status, 400);
    const updated = await request('/api/auth/account', 'PATCH', update, cookie);
    assert.equal(updated.status, 200);
    const profile = z.object({ user: z.object({ name: z.string(), email: z.string(), phone: z.string(), address: z.string() }) })
      .parse(await updated.json()).user;
    assert.deepEqual(profile, { name: update.name, email: 'conta@example.invalid', phone: update.phone, address: update.address });
    assert.equal(z.object({ user: z.null() }).parse(await (await request('/api/auth/me', 'GET', undefined, otherSession)).json()).user, null);
    assert.equal((await request('/api/auth/login', 'POST', { email: profile.email, password: 'senha-atual' })).status, 401);
    const newSession = await login(profile.email, 'nova-senha');

    assert.equal((await request('/api/auth/account', 'DELETE', { currentPassword: 'nova-senha' })).status, 401);
    assert.equal((await request('/api/auth/account', 'DELETE', { currentPassword: 'errada' }, cookie)).status, 403);
    assert.equal((await control.query('SELECT id FROM users WHERE id = $1', [userId])).rowCount, 1);
    await control.query(`
      CREATE FUNCTION fail_service_delete() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Falha de exclusão para teste'; END;
      $$;
      CREATE TRIGGER fail_service_delete BEFORE DELETE ON services
      FOR EACH ROW EXECUTE FUNCTION fail_service_delete();
    `);
    assert.equal((await request('/api/auth/account', 'DELETE', { currentPassword: 'nova-senha' }, cookie)).status, 500);
    assert.equal((await control.query('SELECT id FROM users WHERE id = $1', [userId])).rowCount, 1);
    assert.equal((await control.query('SELECT id FROM products WHERE store_id = ANY($1::text[])', [storeIds])).rowCount, 2);
    await control.query('DROP TRIGGER fail_service_delete ON services');
    const deleted = await request('/api/auth/account', 'DELETE', { currentPassword: 'nova-senha' }, cookie);
    assert.equal(deleted.status, 204);
    assert.match(deleted.headers.get('set-cookie') ?? '', /cantinhodevendas_session=;/);
    assert.equal(z.object({ user: z.null() }).parse(await (await request('/api/auth/me', 'GET', undefined, newSession)).json()).user, null);
    assert.equal((await control.query('SELECT id FROM users WHERE id = $1', [userId])).rowCount, 0);
    assert.equal((await control.query('SELECT id FROM stores WHERE id = ANY($1::text[])', [storeIds])).rowCount, 0);
    assert.equal((await control.query('SELECT id FROM products WHERE store_id = ANY($1::text[])', [storeIds])).rowCount, 0);
    assert.equal((await control.query('SELECT id FROM services WHERE owner_id = $1', [userId])).rowCount, 0);
    assert.equal((await control.query('SELECT id FROM stores WHERE owner_id = $1', [otherId])).rowCount, 1);
    assert.equal((await control.query('SELECT id FROM products WHERE store_id = $1', [otherStoreId])).rowCount, 1);
    assert.equal((await control.query('SELECT id FROM services WHERE owner_id = $1', [otherId])).rowCount, 1);
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
    if (testPool) await testPool.end();
    await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control.end();
  }
});
