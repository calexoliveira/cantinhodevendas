import 'dotenv/config';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import { z } from 'zod';

test('accounts and products enforce store ownership', async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, 'Configure TEST_DATABASE_URL para um banco PostgreSQL de testes.');
  const schema = `api_test_${randomBytes(8).toString('hex')}`;
  const control = new pg.Client({ connectionString: databaseUrl });
  await control.connect();
  await control.query(`CREATE SCHEMA "${schema}"`);
  const url = new URL(databaseUrl);
  url.searchParams.set('options', `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  let server: ReturnType<typeof import('./app').app.listen> | undefined;
  let testPool: typeof import('./db').pool | undefined;
  try {
    const migration = await readFile(new URL('./migrations/001_initial.sql', import.meta.url), 'utf8');
    await control.query(`SET search_path TO "${schema}"`);
    await control.query(migration);
    await control.query(await readFile(new URL('./migrations/002_product_order.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/003_store_profile.sql', import.meta.url), 'utf8'));
    await control.query("INSERT INTO stores (id, name) VALUES ('demo-store', 'Loja demonstrativa')");
    await control.query(
      `INSERT INTO products (id, store_id, name, category, price, image, description, created_at, condition)
       VALUES (1, 'demo-store', 'Produto demonstrativo', 'Roupas', 10, 'demo:1', 'Exemplo', TIMESTAMPTZ 'epoch', 'usado')`,
    );
    await control.query("SELECT setval(pg_get_serial_sequence('products', 'id'), 1)");
    await control.query(await readFile(new URL('./migrations/004_product_details.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/005_services.sql', import.meta.url), 'utf8'));
    const oldService = {
      providerType: 'individual', providerName: 'Prestador Teste', documentNumber: '52998224725',
      serviceName: 'Serviço antigo', category: 'Casa e manutenção', description: 'Serviço de teste',
      phone: '11999999999', city: 'Cidade teste', startingPrice: 12.5,
    };
    const oldServiceId = randomUUID();
    const oldKey = createHash('sha256').update(JSON.stringify(['legacy-test-1', oldService])).digest('hex');
    await control.query(
      `INSERT INTO services (id, provider_type, provider_name, document_number, service_name, category, description, phone, city, starting_price, legacy_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [oldServiceId, oldService.providerType, oldService.providerName, oldService.documentNumber, oldService.serviceName,
        oldService.category, oldService.description, oldService.phone, oldService.city, oldService.startingPrice, oldKey],
    );
    await control.query(await readFile(new URL('./migrations/006_service_social_links.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/007_authorization_and_documents.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/008_service_approval.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/015_testimonials.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/016_store_authorization.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/017_store_product_limits.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/018_service_authorization.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/019_sponsors.sql', import.meta.url), 'utf8'));
    await control.query(await readFile(new URL('./migrations/020_account_favorites.sql', import.meta.url), 'utf8'));
    const { app } = await import('./app');
    testPool = (await import('./db')).pool;
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;

    const request = async (path: string, method = 'GET', body?: unknown, cookie?: string) => {
      return fetch(`${base}${path}`, {
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    };

    const testimonialInput = {
      name: 'Cliente de teste',
      subjectName: 'Item de teste',
      rating: 5,
      quote: 'Ótima experiência de compra.',
    };
    assert.equal((await request('/api/testimonials', 'POST', { ...testimonialInput, subjectType: 'invalid' })).status, 400);
    assert.equal((await request('/api/testimonials', 'POST', { ...testimonialInput, rating: 0, subjectType: 'store' })).status, 400);
    const createdTestimonials = [];
    for (const subjectType of ['store', 'product', 'service']) {
      const response = await request('/api/testimonials', 'POST', { ...testimonialInput, subjectType });
      assert.equal(response.status, 201);
      createdTestimonials.push(z.object({
        id: z.string(), name: z.string(), subjectType: z.enum(['store', 'product', 'service']),
        subjectName: z.string(), rating: z.number(), quote: z.string(), createdAt: z.string(),
      }).parse(await response.json()));
    }
    assert.deepEqual(createdTestimonials.map((item) => item.subjectType), ['store', 'product', 'service']);
    const listedTestimonials = z.array(z.object({
      id: z.string(), subjectType: z.enum(['store', 'product', 'service']),
    })).parse(await (await request('/api/testimonials')).json());
    assert.equal(listedTestimonials.length, 3);
    const persistedTestimonials = await control.query('SELECT COUNT(*)::int AS count FROM testimonials');
    assert.equal(persistedTestimonials.rows[0].count, 3);

    const serviceUser = {
      name: 'Cliente de serviços', email: 'service-owner@example.invalid', password: 'test-password',
      accountType: 'customer', documentNumber: '11144477735', phone: '11999999998',
    };
    const serviceUserResponse = await request('/api/auth/register', 'POST', serviceUser);
    assert.equal(serviceUserResponse.status, 201);
    const serviceCookie = serviceUserResponse.headers.get('set-cookie')?.split(';')[0];
    assert.ok(serviceCookie);
    const serviceUserId = z.object({ user: z.object({ id: z.string() }) })
      .parse(await serviceUserResponse.json()).user.id;
    const socialLinks = ['https://www.youtube.com/@example', 'https://www.instagram.com/example'];
    await control.query('UPDATE stores SET social_links = $1 WHERE id = $2', [socialLinks, 'demo-store']);
    process.env.SOCIAL_STORE_ID = 'demo-store';
    for (const socialCookie of [undefined, serviceCookie]) {
      const socialResponse = await request('/api/social/engagement', 'GET', undefined, socialCookie);
      assert.equal(socialResponse.status, 200);
      assert.deepEqual(await socialResponse.json(), { links: socialLinks });
    }
    assert.equal((await request('/api/social/youtube/start', 'GET', undefined, serviceCookie)).status, 404);
    assert.equal((await request('/api/social/youtube/callback')).status, 404);
    await assert.rejects(
      control.query('INSERT INTO stores (id, owner_id, name) VALUES ($1, $2, $3)', [randomUUID(), serviceUserId, 'Loja inválida']),
      { code: '23514' },
    );

    const service = {
      providerType: 'individual', providerName: 'Prestador Teste', documentNumber: '111.444.777-35',
      serviceName: 'Reparo teste', category: 'Casa e manutenção', description: 'Serviço de teste',
      phone: '11999999999', city: 'Cidade teste', startingPrice: 12.5,
      socialLinks: [' https://social.example.invalid/um ', 'https://social.example.invalid/dois'],
    };
    assert.equal((await request('/api/services', 'POST', service)).status, 401);
    assert.equal((await request('/api/services', 'POST', service, serviceCookie)).status, 403);
    assert.equal((await request('/api/services/import', 'POST', {
      services: [{ legacyId: 'legacy-test-1', service }],
    }, serviceCookie)).status, 403);
    assert.equal((await request('/api/admin/services/pending')).status, 401);
    assert.equal((await request('/api/admin/services/pending', 'GET', undefined, serviceCookie)).status, 403);
    await control.query('UPDATE users SET can_create_service = true WHERE id = $1', [serviceUserId]);
    assert.equal((await request('/api/services', 'POST', { ...service, documentNumber: '123' }, serviceCookie)).status, 400);
    assert.equal((await request('/api/services', 'POST', { ...service, providerType: 'company' }, serviceCookie)).status, 400);
    assert.equal((await request('/api/services', 'POST', { ...service, startingPrice: -1 }, serviceCookie)).status, 400);
    assert.equal((await request('/api/services', 'POST', { ...service, socialLinks: ['javascript:alert(1)'] }, serviceCookie)).status, 400);
    assert.equal((await request('/api/services', 'POST', { ...service, socialLinks: Array(11).fill('https://social.example.invalid') }, serviceCookie)).status, 400);
    const publicServiceSchema = z.object({
      id: z.string(), serviceName: z.string(), startingPrice: z.number().optional(), socialLinks: z.array(z.string()),
    }).passthrough();
    const createdService = await request('/api/services', 'POST', service, serviceCookie);
    assert.equal(createdService.status, 202);
    const publicService = publicServiceSchema.parse(await createdService.json());
    assert.equal(publicService.serviceName, service.serviceName);
    assert.equal(publicService.startingPrice, 12.5);
    assert.deepEqual(publicService.socialLinks, ['https://social.example.invalid/um', 'https://social.example.invalid/dois']);
    assert.equal('documentNumber' in publicService, false);
    assert.equal('legacyKey' in publicService, false);
    assert.equal((await request(
      `/api/admin/services/${publicService.id}/approval`, 'PATCH', undefined, serviceCookie,
    )).status, 403);
    assert.equal((await request('/api/services', 'POST', {
      ...service, serviceName: 'Outro serviço com o mesmo documento',
    }, serviceCookie)).status, 409);
    const persistedService = await control.query('SELECT document_number, owner_id FROM services WHERE id = $1', [publicService.id]);
    assert.equal(persistedService.rows[0].document_number, '11144477735');
    assert.equal(persistedService.rows[0].owner_id, serviceUserId);
    const company = await request('/api/services', 'POST', {
      ...service, providerType: 'company', documentNumber: '11222333000181',
      businessName: 'Empresa teste', startingPrice: undefined, socialLinks: undefined,
    }, serviceCookie);
    assert.equal(company.status, 202);
    const companyService = publicServiceSchema.parse(await company.json());
    assert.equal(companyService.startingPrice, undefined);
    assert.equal(companyService.businessName, 'Empresa teste');
    assert.deepEqual(companyService.socialLinks, []);
    assert.equal('documentNumber' in companyService, false);
    const localService = { legacyId: 'legacy-test-1', service: { ...oldService, socialLinks: undefined } };
    assert.equal((await request('/api/services/import', 'POST', { services: [localService] })).status, 401);
    const imported = await request('/api/services/import', 'POST', { services: [localService] }, serviceCookie);
    assert.equal(imported.status, 202);
    const importedServices = z.array(publicServiceSchema).parse(await imported.json());
    assert.equal(importedServices.length, 1);
    assert.equal(importedServices[0].id, oldServiceId);
    assert.deepEqual(importedServices[0].socialLinks, []);
    assert.equal('documentNumber' in importedServices[0], false);
    const repeated = await request('/api/services/import', 'POST', { services: [localService] }, serviceCookie);
    assert.equal(repeated.status, 202);
    const repeatedServices = z.array(publicServiceSchema).parse(await repeated.json());
    assert.equal(repeatedServices[0].id, importedServices[0].id);
    const invalidBatch = await request('/api/services/import', 'POST', {
      services: [{ ...localService, legacyId: 'uncommitted' }, { ...localService, service: { ...service, phone: '' } }],
    }, serviceCookie);
    assert.equal(invalidBatch.status, 400);
    const allServices = z.array(publicServiceSchema).parse(await (await request('/api/services')).json());
    assert.equal(allServices.length, 1);
    assert.ok(allServices.every((entry: object) => !('documentNumber' in entry) && !('legacyKey' in entry)));
    assert.equal((await request(`/api/services/${publicService.id}/social-links`, 'PATCH', { socialLinks: [] })).status, 401);
    assert.equal((await request('/api/favorites')).status, 401);
    assert.equal((await request(`/api/favorites/services/${publicService.id}`, 'PUT')).status, 401);
    assert.equal((await request(`/api/favorites/services/${publicService.id}`, 'DELETE')).status, 401);
    assert.equal((await request(`/api/favorites/services/${publicService.id}`, 'PUT', undefined, serviceCookie)).status, 404);
    assert.equal((await request('/api/favorites/services/invalid', 'PUT', undefined, serviceCookie)).status, 400);
    assert.equal((await request('/api/favorites/products/1', 'PUT', undefined, serviceCookie)).status, 400);

    const registration = {
      name: 'Lojista Teste', email: 'lojista@example.invalid', password: 'test-password',
      accountType: 'customer', documentNumber: '52998224725', phone: '11999999999',
    };
    const storeRegistration = {
      storeName: 'Loja Teste', businessAddress: 'Rua de teste',
      storeLogo: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=',
      storeWebsite: 'https://loja.example.invalid',
      storeSocialLinks: ['https://social.example.invalid/loja'],
    };
    const invalid = await request('/api/auth/register', 'POST', { ...registration, documentNumber: '123' });
    assert.equal(invalid.status, 400);
    const created = await request('/api/auth/register', 'POST', registration);
    assert.equal(created.status, 201);
    const cookie = created.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie);
    assert.match(created.headers.get('set-cookie') ?? '', /HttpOnly/i);
    await control.query('UPDATE users SET can_create_store = true WHERE email = $1', [registration.email]);
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', { ...storeRegistration, storeWebsite: 'javascript:alert(1)' }, cookie)).status, 400);
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', { ...storeRegistration, storeLogo: 'data:image/svg+xml;base64,aGVsbG8=' }, cookie)).status, 400);
    assert.equal((await request('/api/auth/convert-to-merchant', 'POST', {
      ...storeRegistration, storeLogo: `data:image/png;base64,${Buffer.alloc(256 * 1024 + 1).toString('base64')}`,
    }, cookie)).status, 400);
    const converted = await request('/api/auth/convert-to-merchant', 'POST', storeRegistration, cookie);
    assert.equal(converted.status, 200);
    const { user } = z.object({
      user: z.object({
        id: z.string(), storeId: z.string(), storeApproved: z.boolean(), storeProductLimit: z.number(),
        isAdmin: z.boolean(), storeLogo: z.string(),
        storeWebsite: z.string(), storeSocialLinks: z.array(z.string()),
      }),
    }).parse(await converted.json());
    assert.ok(user.storeId);
    assert.equal(user.storeApproved, true);
    assert.equal(user.storeProductLimit, 10);
    assert.equal(user.isAdmin, false);
    await control.query('UPDATE stores SET is_approved = false WHERE id = $1', [user.storeId]);
    assert.equal((await request('/api/admin/stores/pending')).status, 401);
    assert.equal((await request(`/api/admin/stores/${user.storeId}/approval`, 'PATCH', undefined, cookie)).status, 403);
    assert.equal((await request('/api/products', 'POST', {}, cookie)).status, 403);
    await assert.rejects(
      control.query(
        `INSERT INTO products (store_id, name, category, price, image, description)
         VALUES ($1, 'Bloqueado', 'Roupas', 10, 'https://example.invalid/item.png', 'Pendente')`,
        [user.storeId],
      ),
      { code: '23514' },
    );
    const hiddenPendingStore = z.array(z.object({ id: z.string() }))
      .parse(await (await request('/api/stores')).json());
    assert.equal(hiddenPendingStore.some((store) => store.id === user.storeId), false);
    assert.equal((await request(`/api/favorites/stores/${user.storeId}`, 'PUT', undefined, serviceCookie)).status, 404);
    await control.query('UPDATE users SET is_admin = true WHERE id = $1', [user.id]);
    const sponsorInput = { name: 'Marca teste', logoUrl: 'https://example.invalid/logo.png', websiteUrl: null };
    assert.deepEqual(await (await request('/api/sponsors')).json(), []);
    assert.equal((await request('/api/admin/sponsors', 'POST', sponsorInput)).status, 401);
    assert.equal((await request('/api/admin/sponsors', 'POST', sponsorInput, serviceCookie)).status, 403);
    assert.equal((await request('/api/admin/sponsors', 'POST', { ...sponsorInput, logoUrl: 'javascript:alert(1)' }, cookie)).status, 400);
    assert.equal((await request('/api/admin/sponsors', 'POST', { ...sponsorInput, websiteUrl: 'javascript:alert(1)' }, cookie)).status, 400);
    const createdSponsorResponse = await request('/api/admin/sponsors', 'POST', sponsorInput, cookie);
    assert.equal(createdSponsorResponse.status, 201);
    const sponsor = z.object({ id: z.string().uuid(), name: z.string(), logoUrl: z.string(), websiteUrl: z.string().nullable() })
      .parse(await createdSponsorResponse.json());
    assert.deepEqual(await (await request('/api/sponsors')).json(), [sponsor]);
    const sponsorPath = `/api/admin/sponsors/${sponsor.id}`;
    assert.equal((await request(sponsorPath, 'PUT', sponsorInput, serviceCookie)).status, 403);
    const changedSponsor = { ...sponsorInput, name: 'Marca atualizada', websiteUrl: 'https://example.invalid' };
    assert.equal((await request(sponsorPath, 'PUT', changedSponsor, cookie)).status, 200);
    assert.deepEqual(await (await request('/api/sponsors')).json(), [{ id: sponsor.id, ...changedSponsor }]);
    assert.equal((await request(sponsorPath, 'DELETE', undefined, serviceCookie)).status, 403);
    assert.equal((await request(sponsorPath, 'DELETE', undefined, cookie)).status, 204);
    assert.equal((await request(sponsorPath, 'DELETE', undefined, cookie)).status, 404);
    assert.deepEqual(await (await request('/api/sponsors')).json(), []);
    const pendingServices = z.array(z.object({ id: z.string(), ownerEmail: z.string() }))
      .parse(await (await request('/api/admin/services/pending', 'GET', undefined, cookie)).json());
    assert.equal(pendingServices.length, 2);
    assert.ok(pendingServices.every((entry) => entry.ownerEmail === serviceUser.email));
    const serviceAuthorizationPath = `/api/admin/users/${serviceUserId}/service-authorization`;
    assert.equal((await request(serviceAuthorizationPath, 'PATCH', { authorized: true })).status, 401);
    assert.equal((await request(serviceAuthorizationPath, 'PATCH', { authorized: true }, serviceCookie)).status, 403);
    const revokedServiceAuthorization = await request(serviceAuthorizationPath, 'PATCH', { authorized: false }, cookie);
    assert.equal(revokedServiceAuthorization.status, 200);
    assert.equal(z.object({ canCreateService: z.boolean() }).parse(await revokedServiceAuthorization.json()).canCreateService, false);
    assert.equal((await request('/api/services', 'POST', service, serviceCookie)).status, 403);
    const grantedServiceAuthorization = await request(serviceAuthorizationPath, 'PATCH', { authorized: true }, cookie);
    assert.equal(grantedServiceAuthorization.status, 200);
    assert.equal(z.object({ canCreateService: z.boolean() }).parse(await grantedServiceAuthorization.json()).canCreateService, true);
    const serviceAuthorizationSession = z.object({ user: z.object({ canCreateService: z.boolean() }) })
      .parse(await (await request('/api/auth/me', 'GET', undefined, serviceCookie)).json());
    assert.equal(serviceAuthorizationSession.user.canCreateService, true);
    assert.equal((await request(`/api/admin/services/${publicService.id}/approval`, 'PATCH', undefined, cookie)).status, 200);
    assert.equal((await request(`/api/admin/services/${companyService.id}/approval`, 'PATCH', undefined, cookie)).status, 200);
    assert.equal((await request(`/api/admin/services/${publicService.id}/approval`, 'PATCH', undefined, cookie)).status, 409);
    assert.equal((await request('/api/admin/services/invalid/approval', 'PATCH', undefined, cookie)).status, 400);
    const approvedServices = z.array(publicServiceSchema).parse(await (await request('/api/services')).json());
    assert.equal(approvedServices.length, 3);
    const pendingStores = z.array(z.object({ id: z.string(), ownerEmail: z.string() }))
      .parse(await (await request('/api/admin/stores/pending', 'GET', undefined, cookie)).json());
    assert.ok(pendingStores.some((store) => store.id === user.storeId));
    assert.equal((await request(`/api/admin/stores/${user.storeId}/approval`, 'PATCH', undefined, cookie)).status, 200);
    const serviceFavoritePath = `/api/favorites/services/${publicService.id}`;
    const storeFavoritePath = `/api/favorites/stores/${user.storeId}`;
    assert.equal((await request(serviceFavoritePath, 'PUT', undefined, serviceCookie)).status, 204);
    assert.equal((await request(serviceFavoritePath, 'PUT', undefined, serviceCookie)).status, 204);
    assert.equal((await request(storeFavoritePath, 'PUT', undefined, serviceCookie)).status, 204);
    const favoriteSchema = z.object({
      services: z.array(publicServiceSchema),
      stores: z.array(z.object({ id: z.string(), name: z.string() })),
    });
    const favorites = favoriteSchema.parse(await (await request('/api/favorites', 'GET', undefined, serviceCookie)).json());
    assert.deepEqual(favorites.services.map((entry) => entry.id), [publicService.id]);
    assert.deepEqual(favorites.stores.map((entry) => entry.id), [user.storeId]);
    assert.equal('documentNumber' in favorites.services[0], false);
    const secondSession = await request('/api/auth/login', 'POST', {
      email: serviceUser.email, password: serviceUser.password,
    });
    assert.equal(secondSession.status, 200);
    const secondSessionCookie = secondSession.headers.get('set-cookie')?.split(';')[0];
    assert.ok(secondSessionCookie);
    assert.deepEqual(favoriteSchema.parse(await (await request('/api/favorites', 'GET', undefined, secondSessionCookie)).json()), favorites);
    await control.query('UPDATE stores SET is_approved = false WHERE id = $1', [user.storeId]);
    assert.equal(favoriteSchema.parse(await (await request('/api/favorites', 'GET', undefined, serviceCookie)).json()).stores.length, 0);
    await control.query('UPDATE stores SET is_approved = true WHERE id = $1', [user.storeId]);
    assert.deepEqual(favoriteSchema.parse(await (await request('/api/favorites', 'GET', undefined, cookie)).json()), {
      services: [], stores: [],
    });
    assert.equal((await request(serviceFavoritePath, 'DELETE', undefined, cookie)).status, 204);
    assert.equal(favoriteSchema.parse(await (await request('/api/favorites', 'GET', undefined, serviceCookie)).json()).services.length, 1);
    assert.equal((await request(serviceFavoritePath, 'DELETE', undefined, serviceCookie)).status, 204);
    assert.equal((await request(storeFavoritePath, 'DELETE', undefined, serviceCookie)).status, 204);
    assert.deepEqual(favoriteSchema.parse(await (await request('/api/favorites', 'GET', undefined, serviceCookie)).json()), {
      services: [], stores: [],
    });
    assert.equal((await request('/api/favorites/stores/nonexistent', 'PUT', undefined, serviceCookie)).status, 404);
    await control.query("INSERT INTO stores (id, name, is_approved) VALUES ('temporary-favorite-store', 'Loja temporária', true)");
    assert.equal((await request('/api/favorites/stores/temporary-favorite-store', 'PUT', undefined, serviceCookie)).status, 204);
    await control.query("DELETE FROM stores WHERE id = 'temporary-favorite-store'");
    const removedFavorite = await control.query("SELECT 1 FROM favorite_stores WHERE store_id = 'temporary-favorite-store'");
    assert.equal(removedFavorite.rowCount, 0);
    const approvedSession = z.object({ user: z.object({ storeApproved: z.boolean() }) })
      .parse(await (await request('/api/auth/me', 'GET', undefined, cookie)).json());
    assert.equal(approvedSession.user.storeApproved, true);
    const serviceLinksPath = `/api/services/${importedServices[0].id}/social-links`;
    assert.equal((await request(`/api/services/${publicService.id}`, 'PUT')).status, 401);
    assert.equal((await request(`/api/services/${publicService.id}`, 'DELETE')).status, 401);
    assert.equal((await request(serviceLinksPath, 'PATCH', { socialLinks: [] }, serviceCookie)).status, 403);
    assert.equal((await request(serviceLinksPath, 'PATCH', { socialLinks: ['javascript:alert(1)'] }, cookie)).status, 400);
    assert.equal((await request(serviceLinksPath, 'PATCH', { socialLinks: Array(11).fill('https://social.example.invalid') }, cookie)).status, 400);
    assert.equal((await request('/api/services/invalid/social-links', 'PATCH', { socialLinks: [] }, cookie)).status, 400);
    assert.equal((await request('/api/services/00000000-0000-4000-8000-000000000000/social-links', 'PATCH', { socialLinks: [] }, cookie)).status, 404);
    const updatedSocialLinks = await request(serviceLinksPath, 'PATCH', { socialLinks: [' https://social.example.invalid/novo '] }, cookie);
    assert.equal(updatedSocialLinks.status, 200);
    const updatedService = publicServiceSchema.parse(await updatedSocialLinks.json());
    assert.deepEqual(updatedService.socialLinks, ['https://social.example.invalid/novo']);
    assert.equal('documentNumber' in updatedService, false);
    const reimported = z.array(publicServiceSchema).parse(await (await request(
      '/api/services/import', 'POST', { services: [localService] }, serviceCookie,
    )).json());
    assert.equal(reimported[0].id, oldServiceId);
    assert.deepEqual(reimported[0].socialLinks, updatedService.socialLinks);
    assert.equal((await request(serviceLinksPath, 'PATCH', { socialLinks: [] }, cookie)).status, 200);
    const cleared = z.array(publicServiceSchema).parse(await (await request('/api/services')).json()).find((entry) => entry.id === oldServiceId);
    assert.deepEqual(cleared?.socialLinks, []);
    const serviceEdit = {
      providerType: 'individual', providerName: 'Prestador editado', serviceName: 'Reparo editado',
      category: 'Tecnologia', description: 'Descrição atualizada', phone: '11988887777',
      city: 'Outra cidade', startingPrice: 30, socialLinks: ['https://social.example.invalid/atualizado'],
    };
    const editedServiceResponse = await request(`/api/services/${publicService.id}`, 'PUT', serviceEdit, cookie);
    assert.equal(editedServiceResponse.status, 200);
    const editedService = publicServiceSchema.parse(await editedServiceResponse.json());
    assert.equal(editedService.serviceName, serviceEdit.serviceName);
    assert.equal(editedService.city, serviceEdit.city);
    assert.deepEqual(editedService.socialLinks, serviceEdit.socialLinks);
    assert.equal('documentNumber' in editedService, false);
    assert.equal((await request(`/api/services/${publicService.id}`, 'PUT', {
      ...serviceEdit, providerType: 'company',
    }, cookie)).status, 400);
    assert.equal((await request(`/api/services/${publicService.id}`, 'DELETE', undefined, cookie)).status, 204);
    assert.equal((await request(`/api/services/${publicService.id}`, 'DELETE', undefined, cookie)).status, 404);
    await control.query('UPDATE users SET is_admin = false WHERE id = $1', [user.id]);
    assert.equal((await request(`/api/services/${oldServiceId}`, 'PUT', serviceEdit, cookie)).status, 403);
    assert.equal((await request(`/api/services/${oldServiceId}`, 'DELETE', undefined, cookie)).status, 403);
    assert.equal(user.storeLogo, storeRegistration.storeLogo);
    assert.equal(user.storeWebsite, storeRegistration.storeWebsite);
    assert.deepEqual(user.storeSocialLinks, storeRegistration.storeSocialLinks);
    const stores = z.array(z.object({
      id: z.string(), logo: z.string().nullable(), website: z.string().nullable(), socialLinks: z.array(z.string()),
    })).parse(await (await request('/api/stores')).json());
    const createdStore = stores.find((store) => store.id === user.storeId);
    assert.equal(createdStore?.logo, storeRegistration.storeLogo);
    assert.equal(createdStore?.website, storeRegistration.storeWebsite);
    assert.deepEqual(createdStore?.socialLinks, storeRegistration.storeSocialLinks);
    const profile = { storeLogo: null, storeWebsite: null, storeSocialLinks: ['https://social.example.invalid/novo'] };
    assert.equal((await request('/api/stores/profile', 'PATCH', profile)).status, 401);
    assert.equal((await request('/api/stores/profile', 'PATCH', { ...profile, storeSocialLinks: ['javascript:alert(1)'] }, cookie)).status, 400);
    assert.equal((await request('/api/stores/profile', 'PATCH', profile, cookie)).status, 200);
    const updatedSession = z.object({
      user: z.object({ storeLogo: z.null(), storeWebsite: z.null(), storeSocialLinks: z.array(z.string()) }),
    }).parse(await (await request('/api/auth/me', 'GET', undefined, cookie)).json());
    assert.deepEqual(updatedSession.user.storeSocialLinks, profile.storeSocialLinks);
    const updatedStores = z.array(z.object({
      id: z.string(), logo: z.string().nullable(), website: z.string().nullable(), socialLinks: z.array(z.string()),
    })).parse(await (await request('/api/stores')).json());
    const updatedStore = updatedStores.find((store) => store.id === user.storeId);
    assert.equal(updatedStore?.logo, null);
    assert.equal(updatedStore?.website, null);
    assert.deepEqual(updatedStore?.socialLinks, profile.storeSocialLinks);
    assert.equal((await request('/api/auth/register', 'POST', registration)).status, 409);
    assert.equal((await request('/api/auth/register', 'POST', {
      ...registration, email: 'duplicate-document@example.invalid',
    })).status, 409);

    const product = {
      name: 'Produto teste', category: 'Pet Shop', price: 25, rating: 5, reviews: 999,
      image: storeRegistration.storeLogo, description: 'Descrição teste', stock: 3,
      warrantyMonths: 12, deliveryDays: 3, storeId: 'outra-loja',
      condition: 'novo', gtin: '7894900011517', discountPercent: 12.5,
      brand: 'Marca', model: 'Modelo', color: 'Azul', size: 'M', weightKg: 0.125,
      packageLengthCm: 12.5, packageWidthCm: 8, packageHeightCm: 3,
    };
    assert.equal((await request('/api/products', 'POST', product)).status, 401);
    assert.equal((await request('/api/products/1', 'PUT', product)).status, 401);
    assert.equal((await request('/api/products', 'POST', { ...product, gtin: undefined }, cookie)).status, 400);
    assert.equal((await request('/api/products', 'POST', { ...product, condition: undefined, gtin: undefined }, cookie)).status, 400);
    assert.equal((await request('/api/products', 'POST', { ...product, gtin: '7894900011518' }, cookie)).status, 400);
    assert.equal((await request('/api/products', 'POST', { ...product, discountPercent: 101 }, cookie)).status, 400);
    assert.equal((await request('/api/products', 'POST', { ...product, weightKg: -1 }, cookie)).status, 400);
    assert.equal((await request('/api/products', 'POST', { ...product, image: 'data:image/png;base64,aGVsbG8=' }, cookie)).status, 400);
    const largeImage = Buffer.alloc(2 * 1024 * 1024);
    Buffer.from('89504e470d0a1a0a', 'hex').copy(largeImage);
    const tooLargeImage = Buffer.concat([largeImage, Buffer.from([0])]);
    assert.equal((await request('/api/products', 'POST', {
      ...product, image: `data:image/png;base64,${tooLargeImage.toString('base64')}`,
    }, cookie)).status, 400);
    const inserted = await request('/api/products', 'POST', product, cookie);
    assert.equal(inserted.status, 201);
    const saved = z.object({
      id: z.number(), storeId: z.string(), category: z.string(), rating: z.number(), reviews: z.number(),
      price: z.number(), originalPrice: z.number(), discountPercent: z.number(), image: z.string(),
      isBazaar: z.boolean(), condition: z.string(), brand: z.string(), model: z.string(),
      color: z.string(), size: z.string(), gtin: z.string(), weightKg: z.number(),
      packageLengthCm: z.number(), packageWidthCm: z.number(), packageHeightCm: z.number(),
    }).parse(await inserted.json());
    assert.equal(saved.storeId, user.storeId);
    assert.equal(saved.category, 'Pet Shop');
    assert.equal(saved.rating, 0);
    assert.equal(saved.reviews, 0);
    assert.equal(saved.price, 21.88);
    assert.equal(saved.originalPrice, 25);
    assert.equal(saved.discountPercent, 12.5);
    assert.equal(saved.isBazaar, false);
    assert.equal(saved.condition, 'novo');
    assert.equal(saved.brand, product.brand);
    assert.equal(saved.model, product.model);
    assert.equal(saved.color, product.color);
    assert.equal(saved.size, product.size);
    assert.equal(saved.gtin, product.gtin);
    assert.equal(saved.weightKg, product.weightKg);
    assert.equal(saved.packageLengthCm, product.packageLengthCm);
    assert.equal(saved.packageWidthCm, product.packageWidthCm);
    assert.equal(saved.packageHeightCm, product.packageHeightCm);
    await control.query(
      `INSERT INTO products (store_id, name, category, price, image, description, created_at)
       SELECT $1, 'Produto de teste ' || i, 'Roupas', 10, 'https://example.invalid/item.png', 'Exemplo', TIMESTAMPTZ 'epoch'
       FROM generate_series(1, 8) AS i`,
      [user.storeId],
    );
    const simultaneousProducts = await Promise.all([
      request('/api/products', 'POST', { ...product, name: 'Produto concorrente A' }, cookie),
      request('/api/products', 'POST', { ...product, name: 'Produto concorrente B' }, cookie),
    ]);
    assert.deepEqual(simultaneousProducts.map((response) => response.status).sort(), [201, 409]);
    const fullStore = await request('/api/products', 'POST', { ...product, name: 'Produto acima do limite' }, cookie);
    assert.equal(fullStore.status, 409);
    assert.deepEqual(await fullStore.json(), { error: 'Limite de 10 produtos atingido para esta loja.' });
    await assert.rejects(
      control.query(
        `INSERT INTO products (store_id, name, category, price, image, description)
         VALUES ($1, 'Produto direto acima do limite', 'Roupas', 10, 'https://example.invalid/item.png', 'Exemplo')`,
        [user.storeId],
      ),
      { code: '23514', constraint: 'products_store_product_limit_check' },
    );
    assert.equal((await request('/api/admin/stores/product-limits', 'GET', undefined, cookie)).status, 403);
    assert.equal((await request(`/api/products/${saved.id}`, 'PUT', { ...product, name: 'Alteração por lojista' }, cookie)).status, 403);
    await control.query('UPDATE users SET is_admin = true WHERE id = $1', [user.id]);
    const limits = z.array(z.object({
      id: z.string(), productLimit: z.number(), productCount: z.number(),
    }).passthrough()).parse(await (await request('/api/admin/stores/product-limits', 'GET', undefined, cookie)).json());
    const storeLimit = limits.find((item) => item.id === user.storeId);
    assert.equal(storeLimit?.productLimit, 10);
    assert.equal(storeLimit?.productCount, 10);
    const raisedLimit = await request(`/api/admin/stores/${user.storeId}/product-limit`, 'PATCH', { productLimit: 11 }, cookie);
    assert.equal(raisedLimit.status, 200);
    assert.deepEqual(await raisedLimit.json(), { id: user.storeId, productLimit: 11 });
    const anotherProductAtRaisedLimit = await request('/api/products', 'POST', {
      ...product, name: 'Produto no limite ampliado', storeId: user.storeId,
    }, cookie);
    assert.equal(anotherProductAtRaisedLimit.status, 201);
    assert.equal((await request(`/api/admin/stores/${user.storeId}/product-limit`, 'PATCH', { productLimit: 10 }, cookie)).status, 409);
    const raisedProductId = z.object({ id: z.number() }).parse(await anotherProductAtRaisedLimit.json()).id;
    assert.equal((await request(`/api/products/${raisedProductId}`, 'DELETE', undefined, cookie)).status, 204);
    const productEdit = {
      ...product, image: undefined, name: 'Produto editado', price: 30, discountPercent: 10,
      storeId: user.storeId, rating: 4.7, reviews: 7,
    };
    const editedProductResponse = await request(`/api/products/${saved.id}`, 'PUT', productEdit, cookie);
    assert.equal(editedProductResponse.status, 200);
    const editedProduct = z.object({
      id: z.number(), name: z.string(), storeId: z.string(), price: z.number(),
      originalPrice: z.number(), discountPercent: z.number(), rating: z.number(),
      reviews: z.number(), image: z.string(),
    }).parse(await editedProductResponse.json());
    assert.equal(editedProduct.name, productEdit.name);
    assert.equal(editedProduct.storeId, user.storeId);
    assert.equal(editedProduct.price, 27);
    assert.equal(editedProduct.originalPrice, 30);
    assert.equal(editedProduct.discountPercent, 10);
    assert.equal(editedProduct.rating, productEdit.rating);
    assert.equal(editedProduct.reviews, productEdit.reviews);
    assert.equal(editedProduct.image, saved.image);
    const changedCondition = await request(`/api/products/${saved.id}`, 'PUT', {
      ...productEdit, condition: 'usado', gtin: undefined,
    }, cookie);
    assert.equal(changedCondition.status, 200);
    assert.equal(z.object({ isBazaar: z.boolean() }).parse(await changedCondition.json()).isBazaar, false);
    await control.query('UPDATE users SET is_admin = false WHERE id = $1', [user.id]);
    const uploadedImage = await request(saved.image);
    assert.equal(uploadedImage.status, 200);
    assert.equal(uploadedImage.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await uploadedImage.arrayBuffer()), Buffer.from(product.image.split(',')[1], 'base64'));
    const listing = z.array(z.object({ id: z.number(), isBazaar: z.boolean() })).parse(await (await request('/api/products')).json());
    assert.ok(listing.some((item) => item.id === saved.id));
    assert.equal(listing.find((item) => item.id === 1)?.isBazaar, true);
    const refurbished = await request('/api/products', 'POST', {
      ...product, condition: 'recondicionado', gtin: undefined, discountPercent: undefined,
      image: 'https://example.invalid/product.png',
    }, cookie);
    assert.equal(refurbished.status, 201);
    const refurbishedProduct = z.object({
      id: z.number(), condition: z.string(), gtin: z.null(), isBazaar: z.boolean(),
      price: z.number(), originalPrice: z.null(), image: z.string(),
    }).parse(await refurbished.json());
    assert.equal(refurbishedProduct.condition, 'recondicionado');
    assert.equal(refurbishedProduct.isBazaar, false);
    assert.equal(refurbishedProduct.price, 25);
    assert.equal(refurbishedProduct.image, 'https://example.invalid/product.png');
    assert.equal((await request(`/api/products/${refurbishedProduct.id}`, 'DELETE', undefined, cookie)).status, 204);
    const semiNew = await request('/api/products', 'POST', {
      ...product, condition: 'seminovo', gtin: undefined, image: 'https://example.invalid/product.png',
    }, cookie);
    assert.equal(semiNew.status, 201);
    const semiNewProduct = z.object({ id: z.number(), isBazaar: z.boolean() }).parse(await semiNew.json());
    assert.equal(semiNewProduct.isBazaar, false);
    assert.equal((await request(`/api/products/${semiNewProduct.id}`, 'DELETE', undefined, cookie)).status, 204);
    const maximumImage = await request('/api/products', 'POST', {
      ...product, condition: 'usado', gtin: undefined, image: `data:image/png;base64,${largeImage.toString('base64')}`,
    }, cookie);
    assert.equal(maximumImage.status, 201);
    const maximumImageProduct = z.object({ id: z.number(), image: z.string(), isBazaar: z.boolean() }).parse(await maximumImage.json());
    assert.equal(maximumImageProduct.isBazaar, true);
    const maximumImageResponse = await request(maximumImageProduct.image);
    assert.deepEqual(Buffer.from(await maximumImageResponse.arrayBuffer()), largeImage);
    assert.equal((await request(`/api/products/${maximumImageProduct.id}`, 'DELETE', undefined, cookie)).status, 204);
    const second = await request('/api/auth/register', 'POST', {
      ...registration, email: 'outro@example.invalid',
      documentNumber: '12345678909',
    });
    assert.equal(second.status, 201);
    const secondCookie = second.headers.get('set-cookie')?.split(';')[0];
    assert.ok(secondCookie);
    await control.query('UPDATE users SET can_create_store = true WHERE email = $1', ['outro@example.invalid']);
    const secondConverted = await request('/api/auth/convert-to-merchant', 'POST', {
      storeName: storeRegistration.storeName, businessAddress: storeRegistration.businessAddress,
    }, secondCookie);
    assert.equal(secondConverted.status, 200);
    const secondUser = z.object({ user: z.object({
      storeId: z.string(), storeApproved: z.boolean(), storeLogo: z.null(),
      storeWebsite: z.null(), storeSocialLinks: z.array(z.string()),
    }) }).parse(await secondConverted.json()).user;
    assert.equal(secondUser.storeApproved, true);
    await control.query('UPDATE stores SET is_approved = false WHERE id = $1', [secondUser.storeId]);
    assert.deepEqual(secondUser.storeSocialLinks, []);
    assert.equal((await request('/api/products', 'POST', {}, secondCookie)).status, 403);
    assert.equal((await request('/api/stores/profile', 'PATCH', {
      storeLogo: null, storeWebsite: 'https://other.example.invalid', storeSocialLinks: [],
    }, secondCookie)).status, 200);
    const largestLogo = `data:image/png;base64,${Buffer.alloc(256 * 1024).toString('base64')}`;
    assert.equal((await request('/api/stores/profile', 'PATCH', {
      storeLogo: largestLogo, storeWebsite: null, storeSocialLinks: [],
    }, secondCookie)).status, 200);
    const unchanged = z.object({
      user: z.object({ storeWebsite: z.null(), storeSocialLinks: z.array(z.string()) }),
    }).parse(await (await request('/api/auth/me', 'GET', undefined, cookie)).json());
    assert.deepEqual(unchanged.user.storeSocialLinks, profile.storeSocialLinks);
    await control.query('UPDATE users SET is_admin = true WHERE id = $1', [user.id]);
    assert.equal((await request(`/api/admin/stores/${secondUser.storeId}/approval`, 'PATCH', undefined, cookie)).status, 200);
    const anotherMerchantProduct = await request('/api/products', 'POST', {
      ...product, name: 'Produto de outra loja',
    }, secondCookie);
    assert.equal(anotherMerchantProduct.status, 201);
    const anotherProductId = z.object({ id: z.number() }).parse(await anotherMerchantProduct.json()).id;
    assert.equal((await request(`/api/products/${anotherProductId}`, 'DELETE', undefined, cookie)).status, 204);
    await control.query('UPDATE users SET is_admin = false WHERE id = $1', [user.id]);
    assert.equal((await request(`/api/products/${saved.id}`, 'DELETE', undefined, secondCookie)).status, 404);
    assert.equal((await request(`/api/products/${saved.id}`, 'DELETE', undefined, cookie)).status, 204);
    assert.equal((await request('/api/auth/logout', 'POST', undefined, cookie)).status, 204);
    const session = await request('/api/auth/me', 'GET', undefined, cookie);
    assert.equal(z.object({ user: z.null() }).parse(await session.json()).user, null);
    assert.equal((await request('/api/auth/login', 'POST', { email: registration.email, password: registration.password })).status, 200);
    const crossOrigin = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Origin: 'https://example.invalid' } });
    assert.equal(crossOrigin.status, 403);
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
    if (testPool) await testPool.end();
    await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control.end();
  }
});
