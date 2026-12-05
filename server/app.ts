import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express, { type Request, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { productCategories } from '../shared/categories';
import { isValidGtin } from '../shared/gtin';
import { discountedPrice } from '../shared/productPrice';
import {
  serviceAdminUpdateSchema,
  serviceRegistrationSchema,
  type ServiceListing,
  type ServiceRegistration,
} from '../shared/services';
import {
  testimonialSubmissionSchema,
  type Testimonial,
} from '../shared/testimonials';
import { socialLinksSchema, webLink } from '../shared/socialLinks';
import { sponsorInputSchema, type Sponsor } from '../shared/sponsors';
import { getDocumentDigits, identifyBrazilianDocument, isValidBrazilianDocument } from '../src/utils/brazilianDocument';
import { pool } from './db';

type UserRow = {
  id: string;
  name: string;
  email: string;
  accountType: 'customer' | 'merchant';
  isAdmin: boolean;
  canCreateStore: boolean;
  canCreateService: boolean;
  storeApproved: boolean | null;
  documentNumber: string | null;
  documentType: 'cpf' | 'cnpj' | null;
  phone: string | null;
  address: string | null;
  storeId: string | null;
  storeName: string | null;
  storeProductLimit: number | null;
  businessAddress: string | null;
  storeLogo: string | null;
  storeWebsite: string | null;
  storeSocialLinks: string[] | null;
};

const userQuery = `SELECT u.id, u.name, u.email, u.account_type AS "accountType",
  u.is_admin AS "isAdmin", u.can_create_store AS "canCreateStore",
  u.can_create_service AS "canCreateService", u.document_number AS "documentNumber",
  u.document_type AS "documentType", u.phone, u.address, s.id AS "storeId",
  s.is_approved AS "storeApproved",
  s.product_limit AS "storeProductLimit",
  s.name AS "storeName", s.address AS "businessAddress", s.logo AS "storeLogo",
  s.website AS "storeWebsite", s.social_links AS "storeSocialLinks"
  FROM users u LEFT JOIN stores s ON s.owner_id = u.id`;

const productQuery = `SELECT p.id, p.name, p.category, p.price::float8 AS price,
  p.original_price::float8 AS "originalPrice", p.rating::float8 AS rating, p.reviews,
  CASE WHEN p.image_data IS NOT NULL THEN '/api/products/' || p.id || '/image' ELSE p.image END AS image,
  p.badge, p.featured, p.condition, p.is_bazaar AS "isBazaar", p.description, p.store_id AS "storeId",
  s.name AS "storeName", p.stock, p.sku, p.brand, p.warranty_months AS "warrantyMonths",
  p.delivery_days AS "deliveryDays", p.free_shipping AS "freeShipping", p.sold_count AS "soldCount",
  p.model, p.color, p.size, p.gtin, p.weight_kg::float8 AS "weightKg",
  p.package_length_cm::float8 AS "packageLengthCm", p.package_width_cm::float8 AS "packageWidthCm",
  p.package_height_cm::float8 AS "packageHeightCm", p.discount_percent::float8 AS "discountPercent"
  FROM products p LEFT JOIN stores s ON s.id = p.store_id`;

const storeProfileSchema = z.object({
  storeLogo: z.string().max(349551).regex(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/)
    .refine((value) => {
      const encoded = value.slice(value.indexOf(',') + 1);
      const bytes = Buffer.from(encoded, 'base64');
      return bytes.length > 0 && bytes.length <= 256 * 1024 && bytes.toString('base64') === encoded;
    }).nullable(),
  storeWebsite: webLink.nullable(),
  storeSocialLinks: z.array(webLink).max(10),
});

const registrationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(72).refine((value) => !bcrypt.truncates(value), 'Senha longa demais.'),
  referralCode: z.string().trim().max(20).transform((value) => value.toUpperCase()).optional(),
  accountType: z.enum(['customer', 'merchant']),
  documentNumber: z.string().max(32).refine(isValidBrazilianDocument, 'CPF ou CNPJ inválido.'),
  phone: z.string().trim().min(1).max(30),
}).strict();

const productImage = z.string().max(2796230).regex(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/)
  .refine((value) => {
    const separator = value.indexOf(',');
    if (separator < 0) return false;
    const header = value.slice(0, separator);
    const encoded = value.slice(separator + 1);
    const bytes = Buffer.from(encoded, 'base64');
    if (!bytes.length || bytes.length > 2 * 1024 * 1024 || bytes.toString('base64') !== encoded) return false;
    if (header === 'data:image/png;base64') return bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
    if (header === 'data:image/jpeg;base64') return bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
    if (header === 'data:image/gif;base64') return ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'));
    return bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  });
const productFieldsSchema = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.enum(productCategories),
  price: z.number().finite().min(0).max(9999999999).multipleOf(0.01),
  originalPrice: z.number().finite().min(0).max(9999999999).optional(),
  discountPercent: z.number().finite().min(0).max(100).multipleOf(0.01).optional(),
  rating: z.number().min(0).max(5),
  reviews: z.number().int().min(0).max(100000000),
  image: z.union([productImage, webLink]).optional(),
  badge: z.string().max(100).optional(),
  featured: z.boolean().optional(),
  condition: z.enum(['novo', 'seminovo', 'usado', 'recondicionado']).default('novo'),
  description: z.string().trim().min(1).max(5000),
  storeId: z.string().max(254).optional(),
  stock: z.number().int().min(0).max(100000000),
  sku: z.string().max(100).optional(),
  brand: z.string().max(100).optional(),
  model: z.string().trim().min(1).max(100).optional(),
  color: z.string().trim().min(1).max(100).optional(),
  size: z.string().trim().min(1).max(100).optional(),
  gtin: z.string().refine(isValidGtin, 'Informe um código universal (GTIN) válido.').optional(),
  weightKg: z.number().finite().positive().max(9999999.999).multipleOf(0.001).optional(),
  packageLengthCm: z.number().finite().positive().max(99999999.99).multipleOf(0.01).optional(),
  packageWidthCm: z.number().finite().positive().max(99999999.99).multipleOf(0.01).optional(),
  packageHeightCm: z.number().finite().positive().max(99999999.99).multipleOf(0.01).optional(),
  warrantyMonths: z.number().int().min(0).max(1200),
  deliveryDays: z.number().int().min(1).max(3650),
  freeShipping: z.boolean().optional(),
}).strict();
const productSchema = productFieldsSchema.extend({
  image: z.union([productImage, webLink]),
}).refine((data) => data.condition !== 'novo' || Boolean(data.gtin), {
  message: 'Informe o código universal (GTIN) para produtos novos.',
  path: ['gtin'],
}).refine((data) => data.discountPercent === undefined || data.originalPrice === undefined, {
  message: 'Informe desconto ou preço original, não ambos.',
});
const productUpdateSchema = productFieldsSchema.refine((data) => data.condition !== 'novo' || Boolean(data.gtin), {
  message: 'Informe o código universal (GTIN) para produtos novos.',
  path: ['gtin'],
}).refine((data) => data.discountPercent === undefined || data.originalPrice === undefined, {
  message: 'Informe desconto ou preço original, não ambos.',
});

const asyncRoute = (handler: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const insertSessionSql = "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')";
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api',
};
async function authenticatedUser(req: Request): Promise<UserRow | null> {
  const token: unknown = req.cookies?.cantinhodevendas_session;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const result = await pool.query<UserRow>(
    `${userQuery} JOIN sessions sess ON sess.user_id = u.id WHERE sess.token_hash = $1 AND sess.expires_at > NOW()`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

async function createSession(userId: string, passwordHash: string, res: express.Response): Promise<boolean> {
  const token = randomBytes(32).toString('hex');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await client.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1 FOR UPDATE', [userId],
    );
    if (!account.rowCount || account.rows[0].password_hash !== passwordHash) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(insertSessionSql, [hashToken(token), userId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.cookie('cantinhodevendas_session', token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
  return true;
}

export const app = express();
app.disable('x-powered-by');
app.use('/api/auth/register', express.json({ limit: '400kb' }));
app.use(['/api/auth/convert-to-merchant', '/api/stores/profile'], express.json({ limit: '512kb' }));
app.patch('/api/stores/:storeId', express.json({ limit: '512kb' }));
app.use('/api/products', express.json({ limit: '3mb' }));
app.use('/api/services/import', express.json({ limit: '4mb' }));
app.use('/api/services', express.json({ limit: '256kb' }));
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const origin = req.get('origin');
  if (origin && origin !== `${req.protocol}://${req.get('host')}`) {
    res.status(403).json({ error: 'Origem não autorizada.' });
    return;
  }
  next();
});

const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Tente novamente mais tarde.' },
});

const accountChangeLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Tente novamente mais tarde.' },
});

const serviceLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Tente novamente mais tarde.' },
});

const testimonialLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitos depoimentos enviados. Tente novamente mais tarde.' },
});

type TestimonialRow = Omit<Testimonial, 'createdAt'> & { createdAt: Date };
const testimonialQuery = `SELECT id, name, subject_type AS "subjectType", subject_name AS "subjectName",
  rating, quote, created_at AS "createdAt" FROM testimonials`;

function publicTestimonial(row: TestimonialRow): Testimonial {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

app.get('/api/testimonials', asyncRoute(async (_req, res) => {
  const result = await pool.query<TestimonialRow>(
    `${testimonialQuery} ORDER BY created_at DESC, id DESC LIMIT 100`,
  );
  res.json(result.rows.map(publicTestimonial));
}));

app.post('/api/testimonials', testimonialLimit, asyncRoute(async (req, res) => {
  const parsed = testimonialSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do depoimento inválidos. Confira os campos e a nota.' });
    return;
  }
  const { name, subjectType, subjectName, rating, quote } = parsed.data;
  const result = await pool.query<TestimonialRow>(
    `INSERT INTO testimonials (id, name, subject_type, subject_name, rating, quote)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, subject_type AS "subjectType", subject_name AS "subjectName",
       rating, quote, created_at AS "createdAt"`,
    [randomUUID(), name, subjectType, subjectName, rating, quote],
  );
  res.status(201).json(publicTestimonial(result.rows[0]));
}));

const sponsorColumns = `id, name, logo_url AS "logoUrl", website_url AS "websiteUrl"`;

app.get('/api/sponsors', asyncRoute(async (_req, res) => {
  const result = await pool.query<Sponsor>(`SELECT ${sponsorColumns} FROM sponsors ORDER BY created_at, id`);
  res.json(result.rows);
}));

const requireSponsorAdmin: RequestHandler = asyncRoute(async (req, res, next) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem gerenciar patrocinadores.' });
    return;
  }
  next();
});

app.post('/api/admin/sponsors', requireSponsorAdmin, asyncRoute(async (req, res) => {
  const parsed = sponsorInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Informe o nome e URLs válidas para o patrocinador.' });
    return;
  }
  const { name, logoUrl, websiteUrl } = parsed.data;
  const result = await pool.query<Sponsor>(
    `INSERT INTO sponsors (id, name, logo_url, website_url) VALUES ($1, $2, $3, $4) RETURNING ${sponsorColumns}`,
    [randomUUID(), name, logoUrl, websiteUrl],
  );
  res.status(201).json(result.rows[0]);
}));

app.put('/api/admin/sponsors/:id', requireSponsorAdmin, asyncRoute(async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const parsed = sponsorInputSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: 'Informe o nome e URLs válidas para o patrocinador.' });
    return;
  }
  const { name, logoUrl, websiteUrl } = parsed.data;
  const result = await pool.query<Sponsor>(
    `UPDATE sponsors SET name = $1, logo_url = $2, website_url = $3 WHERE id = $4 RETURNING ${sponsorColumns}`,
    [name, logoUrl, websiteUrl, id.data],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Patrocinador não encontrado.' });
    return;
  }
  res.json(result.rows[0]);
}));

app.delete('/api/admin/sponsors/:id', requireSponsorAdmin, asyncRoute(async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Patrocinador inválido.' });
    return;
  }
  const result = await pool.query('DELETE FROM sponsors WHERE id = $1', [id.data]);
  if (!result.rowCount) {
    res.status(404).json({ error: 'Patrocinador não encontrado.' });
    return;
  }
  res.status(204).end();
}));

type ServiceRow = Omit<ServiceListing, 'businessName' | 'startingPrice'> & {
  businessName: string | null;
  startingPrice: number | null;
};

const serviceQuery = `SELECT id, provider_type AS "providerType", provider_name AS "providerName",
  business_name AS "businessName", service_name AS "serviceName", category, description, phone, city,
  starting_price::float8 AS "startingPrice", social_links AS "socialLinks" FROM services`;

function publicService(row: ServiceRow): ServiceListing {
  return { ...row, businessName: row.businessName ?? undefined, startingPrice: row.startingPrice ?? undefined };
}

const insertServiceSql = `INSERT INTO services
  (id, provider_type, provider_name, business_name, document_number, service_name, category, description,
   phone, city, starting_price, legacy_key, social_links, owner_id)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
  ON CONFLICT (legacy_key) DO UPDATE SET owner_id = COALESCE(services.owner_id, EXCLUDED.owner_id)
  RETURNING id`;

function serviceValues(service: ServiceRegistration, legacyKey: string | null, ownerId: string) {
  return [randomUUID(), service.providerType, service.providerName, service.businessName || null,
    service.documentNumber, service.serviceName, service.category, service.description,
    service.phone, service.city, service.startingPrice ?? null, legacyKey, service.socialLinks ?? [], ownerId];
}

app.get('/api/services', asyncRoute(async (_req, res) => {
  const result = await pool.query<ServiceRow>(`${serviceQuery} WHERE is_approved ORDER BY created_at DESC, id DESC`);
  res.json(result.rows.map(publicService));
}));

app.post('/api/services', serviceLimit, asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para cadastrar um serviço.' });
    return;
  }
  if (!user.canCreateService) {
    res.status(403).json({ error: 'O cadastro de serviços depende de autorização de um administrador.' });
    return;
  }
  const parsed = serviceRegistrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do serviço inválidos. Confira os campos e o CPF ou CNPJ.' });
    return;
  }
  const inserted = await pool.query<{ id: string }>(insertServiceSql, serviceValues(parsed.data, null, user.id));
  const result = await pool.query<ServiceRow>(`${serviceQuery} WHERE id = $1`, [inserted.rows[0].id]);
  res.status(202).json(publicService(result.rows[0]));
}));

const importServicesSchema = z.object({
  services: z.array(z.object({
    legacyId: z.string().min(1).max(200),
    service: serviceRegistrationSchema,
  }).strict()).min(1).max(100),
}).strict();

app.post('/api/services/import', serviceLimit, asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para importar serviços.' });
    return;
  }
  if (!user.canCreateService) {
    res.status(403).json({ error: 'A importação de serviços depende de autorização de um administrador.' });
    return;
  }
  const parsed = importServicesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados locais inválidos. Nenhum serviço deste lote foi importado.' });
    return;
  }
  const client = await pool.connect();
  const services: ServiceListing[] = [];
  try {
    await client.query('BEGIN');
    for (const entry of parsed.data.services) {
      const key = createHash('sha256').update(JSON.stringify([entry.legacyId, entry.service])).digest('hex');
      await client.query(insertServiceSql, serviceValues(entry.service, key, user.id));
      const result = await client.query<ServiceRow>(`${serviceQuery} WHERE legacy_key = $1`, [key]);
      services.push(publicService(result.rows[0]));
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.status(202).json(services);
}));

app.get('/api/admin/services/pending', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem revisar serviços.' });
    return;
  }
  const result = await pool.query<ServiceRow & { ownerName: string; ownerEmail: string }>(
    `SELECT s.id, s.provider_type AS "providerType", s.provider_name AS "providerName",
       s.business_name AS "businessName", s.service_name AS "serviceName", s.category, s.description,
       s.phone, s.city, s.starting_price::float8 AS "startingPrice", s.social_links AS "socialLinks",
       u.name AS "ownerName", u.email AS "ownerEmail"
     FROM services s JOIN users u ON u.id = s.owner_id
     WHERE NOT s.is_approved ORDER BY s.created_at, s.id`,
  );
  res.json(result.rows.map((row) => ({ ...publicService(row), ownerName: row.ownerName, ownerEmail: row.ownerEmail })));
}));

app.patch('/api/admin/services/:id/approval', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem aprovar serviços.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Serviço inválido.' });
    return;
  }
  const approved = await pool.query(
    'UPDATE services SET is_approved = true WHERE id = $1 AND NOT is_approved RETURNING id',
    [id.data],
  );
  if (!approved.rowCount) {
    const existing = await pool.query<{ is_approved: boolean }>(
      'SELECT is_approved FROM services WHERE id = $1',
      [id.data],
    );
    if (!existing.rowCount) {
      res.status(404).json({ error: 'Serviço não encontrado.' });
      return;
    }
    res.status(409).json({ error: 'O serviço já foi aprovado.' });
    return;
  }
  res.json({ id: approved.rows[0].id, isApproved: true });
}));

app.patch('/api/services/:id/social-links', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem editar serviços.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  const parsed = z.object({ socialLinks: socialLinksSchema }).strict().safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: 'Serviço ou links de redes sociais inválidos.' });
    return;
  }
  const updated = await pool.query<{ id: string }>(
    'UPDATE services SET social_links = $1 WHERE id = $2 RETURNING id', [parsed.data.socialLinks, id.data],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Serviço não encontrado.' });
    return;
  }
  const result = await pool.query<ServiceRow>(`${serviceQuery} WHERE id = $1`, [id.data]);
  res.json(publicService(result.rows[0]));
}));

app.put('/api/services/:id', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem editar serviços.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  const parsed = serviceAdminUpdateSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: parsed.success ? 'Serviço inválido.' : parsed.error.issues[0]?.message ?? 'Dados do serviço inválidos.' });
    return;
  }
  const data = parsed.data;
  const existingService = await pool.query<{ document_number: string }>(
    'SELECT document_number FROM services WHERE id = $1', [id.data],
  );
  if (!existingService.rowCount) {
    res.status(404).json({ error: 'Serviço não encontrado.' });
    return;
  }
  const documentType = identifyBrazilianDocument(existingService.rows[0].document_number);
  if (documentType !== (data.providerType === 'individual' ? 'cpf' : 'cnpj')) {
    res.status(400).json({ error: 'O tipo de prestador deve corresponder ao documento cadastrado.' });
    return;
  }
  const updated = await pool.query<{ id: string }>(
    `UPDATE services SET provider_type = $1, provider_name = $2, business_name = $3,
      service_name = $4, category = $5, description = $6, phone = $7, city = $8,
      starting_price = $9, social_links = $10 WHERE id = $11 RETURNING id`,
    [data.providerType, data.providerName, data.businessName ?? null, data.serviceName,
      data.category, data.description, data.phone, data.city, data.startingPrice ?? null,
      data.socialLinks ?? [], id.data],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Serviço não encontrado.' });
    return;
  }
  const result = await pool.query<ServiceRow>(`${serviceQuery} WHERE id = $1`, [id.data]);
  res.json(publicService(result.rows[0]));
}));

app.delete('/api/services/:id', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem excluir serviços.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Serviço inválido.' });
    return;
  }
  const result = await pool.query('DELETE FROM services WHERE id = $1 RETURNING id', [id.data]);
  if (!result.rowCount) {
    res.status(404).json({ error: 'Serviço não encontrado.' });
    return;
  }
  res.status(204).end();
}));

app.get('/api/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
}));

app.get('/api/auth/me', asyncRoute(async (req, res) => {
  res.json({ user: await authenticatedUser(req) });
}));

app.get('/api/social/engagement', asyncRoute(async (_req, res) => {
  const storeId = process.env.SOCIAL_STORE_ID ?? '3c4ed741-3b7b-45f9-9846-016d8f3df654';
  const store = await pool.query<{ social_links: string[] }>(
    'SELECT social_links FROM stores WHERE id = $1', [storeId],
  );
  if (!store.rowCount) {
    res.status(503).json({ error: 'Loja das redes sociais não encontrada.' });
    return;
  }
  res.json({ links: store.rows[0].social_links });
}));

app.post('/api/auth/register', authLimit, asyncRoute(async (req, res) => {
  const parsed = registrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    return;
  }
  const data = parsed.data;
  if (data.accountType !== 'customer') {
    res.status(400).json({ error: 'Crie uma conta de usuário antes de cadastrar sua loja.' });
    return;
  }
  const passwordHash = await bcrypt.hash(data.password, 12);
  const client = await pool.connect();
  const token = randomBytes(32).toString('hex');
  let userId: string;
  const referralCode = data.referralCode;
  
  try {
    await client.query('BEGIN');
    userId = randomUUID();
    const digits = getDocumentDigits(data.documentNumber);
    await client.query(
      `INSERT INTO users (id, name, email, password_hash, account_type, document_number, document_type, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [userId, data.name, data.email, passwordHash, data.accountType, digits, identifyBrazilianDocument(digits), data.phone],
    );
    if (referralCode) {
      const link = await client.query<{ referrer_id: string }>(
        'SELECT referrer_id FROM referral_links WHERE referral_code = $1',
        [referralCode],
      );

      if (link.rowCount) {
        const existingReferral = await client.query<{ id: string }>(
          `UPDATE referrals
           SET registered_user_id = $1, referred_name = $2, status = 'registered',
               registered_at = NOW(), updated_at = NOW()
           WHERE referrer_id = $3
             AND referral_code = $4
             AND lower(referred_email) = lower($5)
             AND status = 'pending'
           RETURNING id`,
          [userId, data.name, link.rows[0].referrer_id, referralCode, data.email],
        );
        const referral = existingReferral.rowCount
          ? existingReferral
          : await client.query<{ id: string }>(
              `INSERT INTO referrals
                 (referrer_id, referred_name, referred_email, status, referral_code,
                  registered_user_id, registered_at)
               VALUES ($1, $2, $3, 'registered', $4, $5, NOW())
               RETURNING id`,
              [link.rows[0].referrer_id, data.name, data.email, referralCode, userId],
            );

        await client.query(
          `INSERT INTO referral_rewards
             (referrer_id, referral_id, reward_type, reward_value, reward_description)
           VALUES ($1, $2, 'bonus_points', 50, 'Cadastro concluído por indicação')`,
          [link.rows[0].referrer_id, referral.rows[0].id],
        );
      }
    }
    
    await client.query(insertSessionSql, [hashToken(token), userId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      const constraint = 'constraint' in error ? error.constraint : undefined;
      res.status(409).json({
        error: constraint === 'users_document_number_uidx'
          ? 'Este CPF/CNPJ já está cadastrado em uma conta.'
          : 'Este e-mail já está cadastrado.',
      });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
  res.cookie('cantinhodevendas_session', token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
  const result = await pool.query<UserRow>(`${userQuery} WHERE u.id = $1`, [userId]);
  res.status(201).json({ user: result.rows[0] });
}));

app.post('/api/auth/login', authLimit, asyncRoute(async (req, res) => {
  const parsed = z.object({
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    password: z.string().min(1).max(72).refine((value) => !bcrypt.truncates(value)),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'E-mail ou senha inválidos.' });
    return;
  }
  const result = await pool.query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE email = $1', [parsed.data.email],
  );
  const account = result.rows[0];
  if (!account || !(await bcrypt.compare(parsed.data.password, account.password_hash))) {
    res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    return;
  }
  if (!(await createSession(account.id, account.password_hash, res))) {
    res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    return;
  }
  const user = await pool.query<UserRow>(`${userQuery} WHERE u.id = $1`, [account.id]);
  res.json({ user: user.rows[0] });
}));

app.post('/api/auth/logout', asyncRoute(async (req, res) => {
  const token: unknown = req.cookies?.cantinhodevendas_session;
  if (typeof token === 'string') {
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  }
  res.clearCookie('cantinhodevendas_session', cookieOptions);
  res.status(204).end();
}));

const currentPasswordSchema = z.string().min(1).max(72).refine((value) => !bcrypt.truncates(value));
const accountUpdateSchema = z.object({
  name: registrationSchema.shape.name,
  phone: registrationSchema.shape.phone,
  address: z.string().trim().max(500),
  currentPassword: currentPasswordSchema,
  newPassword: registrationSchema.shape.password.optional(),
}).strict();

app.patch('/api/auth/account', accountChangeLimit, asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  const parsed = accountUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos. Confira os campos e a nova senha.' });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await client.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1 FOR UPDATE', [user.id],
    );
    if (!account.rowCount || !(await bcrypt.compare(data.currentPassword, account.rows[0].password_hash))) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'Senha atual incorreta.' });
      return;
    }
    const passwordHash = data.newPassword ? await bcrypt.hash(data.newPassword, 12) : account.rows[0].password_hash;
    await client.query(
      'UPDATE users SET name = $1, phone = $2, address = $3, password_hash = $4 WHERE id = $5',
      [data.name, data.phone, data.address, passwordHash, user.id],
    );
    if (data.newPassword) {
      const token: unknown = req.cookies?.cantinhodevendas_session;
      if (typeof token !== 'string') throw new Error('Sessão autenticada sem token.');
      await client.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [user.id, hashToken(token)]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.json({ user: { ...user, name: data.name, phone: data.phone, address: data.address } });
}));

app.delete('/api/auth/account', accountChangeLimit, asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  const parsed = z.object({ currentPassword: currentPasswordSchema }).strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Informe sua senha atual.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await client.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1 FOR UPDATE', [user.id],
    );
    if (!account.rowCount || !(await bcrypt.compare(parsed.data.currentPassword, account.rows[0].password_hash))) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'Senha atual incorreta.' });
      return;
    }
    await client.query('DELETE FROM products WHERE store_id IN (SELECT id FROM stores WHERE owner_id = $1)', [user.id]);
    await client.query('DELETE FROM services WHERE owner_id = $1', [user.id]);
    await client.query('DELETE FROM stores WHERE owner_id = $1', [user.id]);
    await client.query('DELETE FROM users WHERE id = $1', [user.id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.clearCookie('cantinhodevendas_session', cookieOptions);
  res.status(204).end();
}));

app.patch('/api/auth/address', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  const parsed = z.object({ address: z.string().trim().max(500) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Endereço inválido.' });
    return;
  }
  await pool.query('UPDATE users SET address = $1 WHERE id = $2', [parsed.data.address, user.id]);
  res.json({ user: { ...user, address: parsed.data.address } });
}));

const adminUserQuery = `SELECT id, name, email, phone, address,
  document_number AS "documentNumber", document_type AS "documentType",
  account_type AS "accountType", is_admin AS "isAdmin", can_create_store AS "canCreateStore",
  can_create_service AS "canCreateService" FROM users`;

app.get('/api/admin/users', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem gerenciar usuários.' });
    return;
  }
  const result = await pool.query(`${adminUserQuery} ORDER BY name, id`);
  res.json(result.rows);
}));

app.patch('/api/admin/users/:id/store-authorization', asyncRoute(async (req, res) => {
  const admin = await authenticatedUser(req);
  if (!admin) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!admin.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem autorizar o cadastro de lojas.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  const parsed = z.object({ authorized: z.boolean() }).strict().safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: 'Usuário ou autorização inválidos.' });
    return;
  }
  const result = await pool.query(
    `UPDATE users SET can_create_store = $1 WHERE id = $2 AND account_type = 'customer'
     AND NOT EXISTS (SELECT 1 FROM stores WHERE owner_id = users.id)
     AND EXISTS (SELECT 1 FROM users WHERE id = $3 AND is_admin)
     RETURNING id`,
    [parsed.data.authorized, id.data, admin.id],
  );
  if (!result.rowCount) {
    res.status(409).json({ error: 'Usuário não encontrado, já possui loja ou não pode ser autorizado.' });
    return;
  }
  const updated = await pool.query(`${adminUserQuery} WHERE id = $1`, [id.data]);
  res.json(updated.rows[0]);
}));

app.patch('/api/admin/users/:id/service-authorization', asyncRoute(async (req, res) => {
  const admin = await authenticatedUser(req);
  if (!admin) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!admin.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem autorizar o cadastro de serviços.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  const parsed = z.object({ authorized: z.boolean() }).strict().safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: 'Usuário ou autorização inválidos.' });
    return;
  }
  const result = await pool.query(
    `UPDATE users SET can_create_service = $1 WHERE id = $2
     AND EXISTS (SELECT 1 FROM users WHERE id = $3 AND is_admin)
     RETURNING id`,
    [parsed.data.authorized, id.data, admin.id],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  const updated = await pool.query(`${adminUserQuery} WHERE id = $1`, [id.data]);
  res.json(updated.rows[0]);
}));

const adminUserUpdateSchema = z.object({
  name: registrationSchema.shape.name,
  email: registrationSchema.shape.email,
  phone: registrationSchema.shape.phone,
  address: z.string().trim().max(500),
  documentNumber: registrationSchema.shape.documentNumber,
  currentPassword: currentPasswordSchema,
  newPassword: registrationSchema.shape.password.optional(),
}).strict();

app.patch('/api/admin/users/:id', accountChangeLimit, asyncRoute(async (req, res) => {
  const admin = await authenticatedUser(req);
  if (!admin) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!admin.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem gerenciar usuários.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  const parsed = adminUserUpdateSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: 'Dados do usuário inválidos. Confira os campos, o documento e a senha.' });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const adminAccount = await client.query<{ password_hash: string; is_admin: boolean }>(
      'SELECT password_hash, is_admin FROM users WHERE id = $1 FOR UPDATE', [admin.id],
    );
    if (!adminAccount.rowCount || !adminAccount.rows[0].is_admin
        || !(await bcrypt.compare(data.currentPassword, adminAccount.rows[0].password_hash))) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'Senha de administrador incorreta ou acesso revogado.' });
      return;
    }
    const target = await client.query<{ email: string }>(
      'SELECT email FROM users WHERE id = $1 FOR UPDATE', [id.data],
    );
    if (!target.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const document = getDocumentDigits(data.documentNumber);
    const passwordHash = data.newPassword ? await bcrypt.hash(data.newPassword, 12) : null;
    await client.query(
      `UPDATE users SET name = $1, email = $2, phone = $3, address = $4, document_number = $5,
       document_type = $6, password_hash = COALESCE($7, password_hash) WHERE id = $8`,
      [data.name, data.email, data.phone, data.address, document,
        identifyBrazilianDocument(document), passwordHash, id.data],
    );
    if (data.newPassword || data.email !== target.rows[0].email) {
      if (id.data === admin.id) {
        const token: unknown = req.cookies?.cantinhodevendas_session;
        if (typeof token !== 'string') throw new Error('Sessão autenticada sem token.');
        await client.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [id.data, hashToken(token)]);
      } else {
        await client.query('DELETE FROM sessions WHERE user_id = $1', [id.data]);
      }
    }
    const updated = await client.query(`${adminUserQuery} WHERE id = $1`, [id.data]);
    await client.query('COMMIT');
    res.json(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
        && 'constraint' in error) {
      if (error.constraint === 'users_email_key') {
        res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
        return;
      }
      if (error.constraint === 'users_document_number_uidx') {
        res.status(409).json({ error: 'Este CPF/CNPJ já está cadastrado em uma conta.' });
        return;
      }
    }
    throw error;
  } finally {
    client.release();
  }
}));

app.get('/api/admin/stores/pending', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem revisar lojas.' });
    return;
  }
  const result = await pool.query(
    `SELECT s.id, s.name, s.address, u.name AS "ownerName", u.email AS "ownerEmail"
     FROM stores s JOIN users u ON u.id = s.owner_id
     WHERE NOT s.is_approved ORDER BY s.name`,
  );
  res.json(result.rows);
}));

app.get('/api/admin/stores/product-limits', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem alterar limites de produtos.' });
    return;
  }
  const result = await pool.query(
    `SELECT s.id, s.name, s.is_approved AS "isApproved", s.product_limit AS "productLimit",
            u.name AS "ownerName", u.email AS "ownerEmail", COUNT(p.id)::int AS "productCount"
     FROM stores s
     LEFT JOIN users u ON u.id = s.owner_id
     LEFT JOIN products p ON p.store_id = s.id
     GROUP BY s.id, u.name, u.email
     ORDER BY s.name, s.id`,
  );
  res.json(result.rows);
}));

app.patch('/api/admin/stores/:id/product-limit', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem alterar limites de produtos.' });
    return;
  }
  const id = z.string().min(1).max(254).safeParse(req.params.id);
  const parsed = z.object({
    productLimit: z.number().int().min(10).max(2147483647),
  }).strict().safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: 'Loja ou limite de produtos inválido.' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const store = await client.query<{ id: string }>(
      'SELECT id FROM stores WHERE id = $1 FOR UPDATE', [id.data],
    );
    if (!store.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    const count = await client.query<{ product_count: number }>(
      'SELECT COUNT(*)::int AS product_count FROM products WHERE store_id = $1', [id.data],
    );
    if (parsed.data.productLimit < count.rows[0].product_count) {
      await client.query('ROLLBACK');
      res.status(409).json({ error: 'O limite não pode ser menor que a quantidade atual de produtos.' });
      return;
    }
    const updated = await client.query(
      'UPDATE stores SET product_limit = $1 WHERE id = $2 RETURNING id, product_limit AS "productLimit"',
      [parsed.data.productLimit, id.data],
    );
    await client.query('COMMIT');
    res.json(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

app.patch('/api/admin/stores/:id/approval', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem aprovar lojas.' });
    return;
  }
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Loja inválida.' });
    return;
  }
  const approved = await pool.query(
    `UPDATE stores SET is_approved = true WHERE id = $1 AND NOT is_approved
     AND EXISTS (SELECT 1 FROM users WHERE id = $2 AND is_admin = true) RETURNING id`,
    [id.data, user.id],
  );
  if (!approved.rowCount) {
    const existing = await pool.query<{ is_approved: boolean }>(
      'SELECT is_approved FROM stores WHERE id = $1', [id.data],
    );
    if (!existing.rowCount) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    res.status(409).json({ error: 'A loja já foi aprovada.' });
    return;
  }
  res.json({ id: approved.rows[0].id, isApproved: true });
}));

app.get('/api/stores', asyncRoute(async (_req, res) => {
  const result = await pool.query(
    'SELECT id, name, address, logo, website, social_links AS "socialLinks" FROM stores WHERE is_approved ORDER BY name',
  );
  res.json(result.rows);
}));

app.get('/api/favorites', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para consultar seus favoritos.' });
    return;
  }
  const [services, stores] = await Promise.all([
    pool.query<ServiceRow>(
      `${serviceQuery} WHERE is_approved AND id IN
        (SELECT service_id FROM favorite_services WHERE user_id = $1) ORDER BY service_name, id`,
      [user.id],
    ),
    pool.query(
      `SELECT id, name, address, logo, website, social_links AS "socialLinks" FROM stores
       WHERE is_approved AND id IN (SELECT store_id FROM favorite_stores WHERE user_id = $1)
       ORDER BY name, id`,
      [user.id],
    ),
  ]);
  res.json({ services: services.rows.map(publicService), stores: stores.rows });
}));

const favoriteTypes = {
  services: { table: 'services', favoritesTable: 'favorite_services', foreignKey: 'service_id' },
  stores: { table: 'stores', favoritesTable: 'favorite_stores', foreignKey: 'store_id' },
} as const;

app.put('/api/favorites/:type/:id', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para salvar favoritos.' });
    return;
  }
  const type = z.enum(['services', 'stores']).safeParse(req.params.type);
  const id = (type.success && type.data === 'services' ? z.string().uuid() : z.string().min(1).max(254))
    .safeParse(req.params.id);
  if (!type.success || !id.success) {
    res.status(400).json({ error: 'Favorito inválido.' });
    return;
  }
  const { table, favoritesTable, foreignKey } = favoriteTypes[type.data];
  const result = await pool.query<{ found: boolean }>(
    `WITH target AS (SELECT id FROM ${table} WHERE id = $2 AND is_approved),
     added AS (
       INSERT INTO ${favoritesTable} (user_id, ${foreignKey})
       SELECT $1, id FROM target ON CONFLICT DO NOTHING
     )
     SELECT EXISTS (SELECT 1 FROM target) AS found`,
    [user.id, id.data],
  );
  if (!result.rows[0].found) {
    res.status(404).json({ error: 'Serviço ou loja não encontrado.' });
    return;
  }
  res.status(204).end();
}));

app.delete('/api/favorites/:type/:id', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para remover favoritos.' });
    return;
  }
  const type = z.enum(['services', 'stores']).safeParse(req.params.type);
  const id = (type.success && type.data === 'services' ? z.string().uuid() : z.string().min(1).max(254))
    .safeParse(req.params.id);
  if (!type.success || !id.success) {
    res.status(400).json({ error: 'Favorito inválido.' });
    return;
  }
  const { favoritesTable, foreignKey } = favoriteTypes[type.data];
  await pool.query(`DELETE FROM ${favoritesTable} WHERE user_id = $1 AND ${foreignKey} = $2`, [user.id, id.data]);
  res.status(204).end();
}));

app.patch('/api/stores/profile', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (user.accountType !== 'merchant' || !user.storeId) {
    res.status(403).json({ error: 'Conta sem loja vinculada.' });
    return;
  }
  const parsed = storeProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Logo, site ou redes sociais inválidos.' });
    return;
  }
  const result = await pool.query(
    'UPDATE stores SET logo = $1, website = $2, social_links = $3 WHERE id = $4 AND owner_id = $5 RETURNING id',
    [parsed.data.storeLogo, parsed.data.storeWebsite, parsed.data.storeSocialLinks, user.storeId, user.id],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Loja não encontrada.' });
    return;
  }
  res.json({ user: { ...user, ...parsed.data } });
}));

app.post('/api/auth/convert-to-merchant', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (user.accountType === 'merchant') {
    res.status(409).json({ error: 'Esta conta já é de um lojista.' });
    return;
  }
  const parsed = z.object({
    storeName: z.string().trim().min(1).max(120),
    businessAddress: z.string().trim().min(1).max(500),
    storeLogo: storeProfileSchema.shape.storeLogo.optional(),
    storeWebsite: storeProfileSchema.shape.storeWebsite.optional(),
    storeSocialLinks: storeProfileSchema.shape.storeSocialLinks.optional(),
    cnpj: z.string().max(32).refine(
      (value) => identifyBrazilianDocument(value) === 'cnpj' && isValidBrazilianDocument(value),
      'Informe um CNPJ válido.',
    ).optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dados da loja inválidos.' });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await client.query<{ account_type: string; document_type: string | null; can_create_store: boolean }>(
      'SELECT account_type, document_type, can_create_store FROM users WHERE id = $1 FOR UPDATE', [user.id],
    );
    if (!account.rowCount || account.rows[0].account_type !== 'customer') {
      await client.query('ROLLBACK');
      res.status(409).json({ error: 'Esta conta já é de um lojista.' });
      return;
    }
    if (!account.rows[0].can_create_store) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'O cadastro de loja depende de autorização de um administrador.' });
      return;
    }
    if (data.cnpj && account.rows[0].document_type !== 'cpf') {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Somente um CPF pode ser substituído por CNPJ no cadastro da loja.' });
      return;
    }
    await client.query(
      `UPDATE users SET account_type = 'merchant', can_create_store = false,
       document_number = COALESCE($1, document_number),
       document_type = CASE WHEN $1::text IS NULL THEN document_type ELSE 'cnpj' END WHERE id = $2`,
      [data.cnpj ? getDocumentDigits(data.cnpj) : null, user.id],
    );
    await client.query(
      'INSERT INTO stores (id, owner_id, name, address, logo, website, social_links, is_approved) VALUES ($1, $2, $3, $4, $5, $6, $7, true)',
      [randomUUID(), user.id, data.storeName, data.businessAddress, data.storeLogo ?? null,
        data.storeWebsite ?? null, data.storeSocialLinks ?? []],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
        && 'constraint' in error && error.constraint === 'users_document_number_uidx') {
      res.status(409).json({ error: 'Este CNPJ já está cadastrado em uma conta.' });
      return;
    }
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
        && 'constraint' in error && error.constraint === 'stores_one_per_owner') {
      res.status(409).json({ error: 'Esta conta já possui uma loja.' });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
  const result = await pool.query<UserRow>(`${userQuery} WHERE u.id = $1`, [user.id]);
  res.json({ user: result.rows[0] });
}));

app.post('/api/stores', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (user.accountType !== 'merchant') {
    res.status(403).json({ error: 'Apenas lojistas podem criar lojas.' });
    return;
  }
  res.status(409).json({ error: 'Cada conta pode cadastrar apenas uma loja.' });
}));

app.get('/api/merchant/stores', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (user.accountType !== 'merchant') {
    res.status(403).json({ error: 'Apenas lojistas podem acessar isso.' });
    return;
  }
  const result = await pool.query(
    `SELECT id, name, address, logo, website, social_links AS "socialLinks", is_approved AS "isApproved", created_at AS "createdAt"
     FROM stores WHERE owner_id = $1 ORDER BY created_at DESC, id DESC`,
    [user.id],
  );
  res.json(result.rows);
}));

app.patch('/api/stores/:storeId', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (user.accountType !== 'merchant') {
    res.status(403).json({ error: 'Apenas lojistas podem fazer isso.' });
    return;
  }
  const storeId = z.string().uuid().safeParse(req.params.storeId);
  if (!storeId.success) {
    res.status(400).json({ error: 'Loja inválida.' });
    return;
  }
  const parsed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().trim().min(1).max(500).optional(),
    logo: storeProfileSchema.shape.storeLogo.optional(),
    website: storeProfileSchema.shape.storeWebsite.optional(),
    socialLinks: storeProfileSchema.shape.storeSocialLinks.optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados da loja inválidos.' });
    return;
  }
  const data = parsed.data;
  const updateFields: string[] = [];
  const updateValues: unknown[] = [];
  let paramIndex = 1;
  if (data.name !== undefined) {
    updateFields.push(`name = $${paramIndex++}`);
    updateValues.push(data.name);
  }
  if (data.address !== undefined) {
    updateFields.push(`address = $${paramIndex++}`);
    updateValues.push(data.address);
  }
  if (data.logo !== undefined) {
    updateFields.push(`logo = $${paramIndex++}`);
    updateValues.push(data.logo ?? null);
  }
  if (data.website !== undefined) {
    updateFields.push(`website = $${paramIndex++}`);
    updateValues.push(data.website ?? null);
  }
  if (data.socialLinks !== undefined) {
    updateFields.push(`social_links = $${paramIndex++}`);
    updateValues.push(data.socialLinks ?? []);
  }
  if (updateFields.length === 0) {
    res.status(400).json({ error: 'Nenhum campo para atualizar.' });
    return;
  }
  updateValues.push(storeId.data, user.id);
  const result = await pool.query(
    `UPDATE stores SET ${updateFields.join(', ')} WHERE id = $${paramIndex} AND owner_id = $${paramIndex + 1} RETURNING id, name, address, logo, website, social_links AS "socialLinks", is_approved AS "isApproved"`,
    updateValues,
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Loja não encontrada ou você não tem permissão para editá-la.' });
    return;
  }
  res.json(result.rows[0]);
}));

app.get('/api/products', asyncRoute(async (_req, res) => {
  const result = await pool.query(
    `${productQuery} WHERE p.store_id IS NULL OR s.is_approved = true ORDER BY p.created_at DESC, p.id ASC`,
  );
  res.json(result.rows);
}));

app.get('/api/products/:id/image', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    res.status(400).json({ error: 'Produto inválido.' });
    return;
  }
  const result = await pool.query<{ image_data: Buffer; image_type: string }>(
    `SELECT p.image_data, p.image_type FROM products p LEFT JOIN stores s ON s.id = p.store_id
     WHERE p.id = $1 AND p.image_data IS NOT NULL AND (p.store_id IS NULL OR s.is_approved = true)`, [id],
  );
  const image = result.rows[0];
  if (!image) {
    res.status(404).json({ error: 'Imagem não encontrada.' });
    return;
  }
  res.type(image.image_type).send(image.image_data);
}));

app.post('/api/products', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin && !user.storeId) {
    res.status(403).json({ error: 'Apenas lojistas podem cadastrar produtos.' });
    return;
  }
  if (!user.isAdmin && !user.storeApproved) {
    res.status(403).json({ error: 'A loja precisa ser aprovada antes de cadastrar produtos.' });
    return;
  }
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dados do produto inválidos.' });
    return;
  }
  const data = parsed.data;
  const storeId = user.isAdmin ? data.storeId ?? null : user.storeId;
  if (!user.isAdmin && !storeId) {
    res.status(403).json({ error: 'Conta sem loja vinculada.' });
    return;
  }
  const uploaded = data.image.startsWith('data:image/');
  const imageData = uploaded ? Buffer.from(data.image.slice(data.image.indexOf(',') + 1), 'base64') : null;
  const imageType = uploaded ? data.image.slice(5, data.image.indexOf(';')) : null;
  const discount = data.discountPercent ?? 0;
  const salePrice = discount > 0 ? discountedPrice(data.price, discount) : data.price;
  const originalPrice = discount > 0 ? data.price : data.originalPrice ?? null;
  const client = storeId ? await pool.connect() : null;
  let productId: number;
  try {
    if (client) {
      await client.query('BEGIN');
      const store = await client.query<{ is_approved: boolean; product_limit: number }>(
        'SELECT is_approved, product_limit FROM stores WHERE id = $1 FOR UPDATE', [storeId],
      );
      if (!store.rowCount) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Loja não encontrada.' });
        return;
      }
      if (!store.rows[0].is_approved) {
        await client.query('ROLLBACK');
        res.status(403).json({ error: 'A loja precisa ser aprovada antes de cadastrar produtos.' });
        return;
      }
      const count = await client.query<{ product_count: number }>(
        'SELECT COUNT(*)::int AS product_count FROM products WHERE store_id = $1', [storeId],
      );
      if (count.rows[0].product_count >= store.rows[0].product_limit) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: `Limite de ${store.rows[0].product_limit} produtos atingido para esta loja.` });
        return;
      }
    }

    const database = client ?? pool;
    const result = await database.query<{ id: number }>(
      `INSERT INTO products
       (store_id, name, category, price, original_price, rating, reviews, image, badge, featured, condition,
        description, stock, sku, brand, warranty_months, delivery_days, free_shipping,
        model, color, size, gtin, weight_kg, package_length_cm, package_width_cm, package_height_cm,
        discount_percent, image_data, image_type, is_bazaar)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
               $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30)
       RETURNING id`,
      [storeId, data.name, data.category, salePrice, originalPrice,
        user.isAdmin ? data.rating : 0, user.isAdmin ? data.reviews : 0,
        uploaded ? 'uploaded' : data.image, data.badge ?? null, data.featured ?? false, data.condition ?? null, data.description,
        data.stock, data.sku ?? null, data.brand ?? null, data.warrantyMonths, data.deliveryDays, data.freeShipping ?? false,
        data.model ?? null, data.color ?? null, data.size ?? null, data.gtin ?? null, data.weightKg ?? null,
        data.packageLengthCm ?? null, data.packageWidthCm ?? null, data.packageHeightCm ?? null,
        data.discountPercent ?? null, imageData, imageType, data.condition === 'usado'],
    );
    if (client) await client.query('COMMIT');
    productId = result.rows[0].id;
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    if (typeof error === 'object' && error !== null && 'constraint' in error
        && error.constraint === 'products_store_product_limit_check') {
      res.status(409).json({ error: 'Limite de produtos atingido para esta loja.' });
      return;
    }
    throw error;
  } finally {
    client?.release();
  }
  const product = await pool.query(`${productQuery} WHERE p.id = $1`, [productId]);
  res.status(201).json(product.rows[0]);
}));

app.put('/api/products/:id', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  if (!user.isAdmin) {
    res.status(403).json({ error: 'Apenas administradores podem editar produtos.' });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    res.status(400).json({ error: 'Produto inválido.' });
    return;
  }
  const parsed = productUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dados do produto inválidos.' });
    return;
  }
  const data = parsed.data;
  if (data.storeId) {
    const store = await pool.query<{ is_approved: boolean }>(
      'SELECT is_approved FROM stores WHERE id = $1', [data.storeId],
    );
    if (!store.rowCount) {
      res.status(400).json({ error: 'Loja não encontrada.' });
      return;
    }
    if (!store.rows[0].is_approved) {
      res.status(403).json({ error: 'A loja precisa ser aprovada antes de associar produtos.' });
      return;
    }
  }
  const hasImage = data.image !== undefined;
  const uploadedImage = data.image?.startsWith('data:image/') ? data.image : undefined;
  const uploaded = Boolean(uploadedImage);
  const imageData = uploadedImage ? Buffer.from(uploadedImage.slice(uploadedImage.indexOf(',') + 1), 'base64') : null;
  const imageType = uploadedImage ? uploadedImage.slice(5, uploadedImage.indexOf(';')) : null;
  const discount = data.discountPercent ?? 0;
  const salePrice = discount > 0 ? discountedPrice(data.price, discount) : data.price;
  const originalPrice = discount > 0 ? data.price : data.originalPrice ?? null;
  const updated = await pool.query<{ id: number }>(
    `UPDATE products SET store_id = COALESCE($1, store_id), name = $2, category = $3, price = $4,
      original_price = $5, rating = $6, reviews = $7, badge = $8, featured = $9, condition = $10,
      description = $11, stock = $12, sku = $13, brand = $14, warranty_months = $15,
      delivery_days = $16, free_shipping = $17, model = $18, color = $19, size = $20, gtin = $21,
      weight_kg = $22, package_length_cm = $23, package_width_cm = $24, package_height_cm = $25,
      discount_percent = $26, image = CASE WHEN $27 THEN $28 ELSE image END,
      image_data = CASE WHEN $27 THEN $29 ELSE image_data END,
      image_type = CASE WHEN $27 THEN $30 ELSE image_type END
      WHERE id = $31 RETURNING id`,
    [data.storeId ?? null, data.name, data.category, salePrice, originalPrice, data.rating, data.reviews,
      data.badge ?? null, data.featured ?? false, data.condition, data.description, data.stock,
      data.sku ?? null, data.brand ?? null, data.warrantyMonths, data.deliveryDays, data.freeShipping ?? false,
      data.model ?? null, data.color ?? null, data.size ?? null, data.gtin ?? null, data.weightKg ?? null,
      data.packageLengthCm ?? null, data.packageWidthCm ?? null, data.packageHeightCm ?? null,
      data.discountPercent ?? null, hasImage, uploaded ? 'uploaded' : data.image ?? null,
      imageData, imageType, id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const product = await pool.query(`${productQuery} WHERE p.id = $1`, [id]);
  res.json(product.rows[0]);
}));

app.delete('/api/products/:id', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    res.status(400).json({ error: 'Produto inválido.' });
    return;
  }
  const result = await pool.query(
    'DELETE FROM products WHERE id = $1 AND ($2::boolean OR (store_id = $3 AND $3 IS NOT NULL))',
    [id, user.isAdmin, user.storeId],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: 'Produto não encontrado ou sem permissão.' });
    return;
  }
  res.status(204).end();
}));

// Referral System Endpoints

// POST /api/referrals - Create or retrieve the user's reusable referral link
app.post('/api/referrals', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }

  const result = await pool.query<{ id: string; referral_code: string }>(
    `INSERT INTO referral_links (referrer_id, referral_code)
     VALUES ($1, $2)
     ON CONFLICT (referrer_id) DO UPDATE
       SET referral_code = referral_links.referral_code, updated_at = NOW()
     RETURNING id, referral_code`,
    [user.id, `REF${randomUUID().slice(0, 8).toUpperCase()}`],
  );

  if (!result.rowCount) {
    res.status(500).json({ error: 'Erro ao criar link de referência.' });
    return;
  }

  res.status(201).json({
    id: result.rows[0].id,
    referralCode: result.rows[0].referral_code,
    referralUrl: `${req.protocol}://${req.get('host')}/cadastro/usuario?ref=${result.rows[0].referral_code}`,
  });
}));

// GET /api/referrals - List user's referrals
app.get('/api/referrals', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }

  const result = await pool.query<{
    id: string;
    referral_code: string;
    status: string;
    referred_name: string;
    referred_email: string;
    registered_user_id: string | null;
    referred_user_name: string | null;
    referred_user_email: string | null;
    created_at: string;
    registered_at: string | null;
  }>(
    `SELECT r.id, r.referral_code, r.status, r.referred_name, r.referred_email,
            r.registered_user_id, u.name as referred_user_name, u.email as referred_user_email,
            r.created_at, r.registered_at
     FROM referrals r
     LEFT JOIN users u ON r.registered_user_id = u.id
     WHERE r.referrer_id = $1
     ORDER BY r.created_at DESC`,
    [user.id],
  );

  res.json(result.rows.map(row => ({
    id: row.id,
    referralCode: row.referral_code,
    status: row.status,
    referredUser: {
      id: row.registered_user_id,
      name: row.referred_user_name ?? row.referred_name,
      email: row.referred_user_email ?? row.referred_email,
    },
    createdAt: row.created_at,
    registeredAt: row.registered_at,
  })));
}));

// GET /api/referrals/stats - Get referral statistics and rewards
app.get('/api/referrals/stats', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }

  const result = await pool.query<{
    total_referrals: string;
    pending_referrals: string;
    completed_referrals: string;
    total_rewards_earned: string;
    pending_rewards: string;
  }>(
    `SELECT
      COUNT(r.id)::text as total_referrals,
      COUNT(CASE WHEN r.status = 'pending' THEN 1 END)::text as pending_referrals,
      COUNT(CASE WHEN r.status IN ('registered', 'completed') THEN 1 END)::text as completed_referrals,
      COALESCE(SUM(CASE WHEN rr.claimed THEN rr.reward_value ELSE 0 END), 0)::text as total_rewards_earned,
      COUNT(CASE WHEN rr.id IS NOT NULL AND NOT rr.claimed THEN 1 END)::text as pending_rewards
     FROM referrals r
     LEFT JOIN referral_rewards rr ON r.id = rr.referral_id
     WHERE r.referrer_id = $1`,
    [user.id],
  );

  if (result.rowCount === 0) {
    res.json({
      totalReferrals: 0,
      pendingReferrals: 0,
      completedReferrals: 0,
      totalRewardsEarned: 0,
      pendingRewards: 0,
    });
    return;
  }

  const stats = result.rows[0];
  res.json({
    totalReferrals: parseInt(stats.total_referrals, 10),
    pendingReferrals: parseInt(stats.pending_referrals, 10),
    completedReferrals: parseInt(stats.completed_referrals, 10),
    totalRewardsEarned: parseFloat(stats.total_rewards_earned),
    pendingRewards: parseInt(stats.pending_rewards, 10),
  });
}));

// POST /api/referrals/claim - Claim pending referral rewards
app.post('/api/referrals/claim', asyncRoute(async (req, res) => {
  const user = await authenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Faça login para continuar.' });
    return;
  }

  const schema = z.object({
    referralId: z.string().min(1),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ID de referência inválido.' });
    return;
  }

  // Get the referral reward
  const reward = await pool.query<{ referral_id: string; reward_value: number }>(
    `SELECT rr.referral_id, rr.reward_value
     FROM referral_rewards rr
     JOIN referrals r ON rr.referral_id = r.id
     WHERE rr.id = $1 AND r.referrer_id = $2 AND NOT rr.claimed`,
    [parsed.data.referralId, user.id],
  );

  if (!reward.rowCount) {
    res.status(404).json({ error: 'Recompensa não encontrada ou já foi reivindicada.' });
    return;
  }

  // Claim the reward
  const claimed = await pool.query<{ id: string }>(
    `UPDATE referral_rewards SET claimed = true, claimed_at = NOW() WHERE id = $1 AND NOT claimed RETURNING id`,
    [parsed.data.referralId],
  );

  if (!claimed.rowCount) {
    res.status(500).json({ error: 'Erro ao reivindicar recompensa.' });
    return;
  }

  res.json({
    message: 'Recompensa reivindicada com sucesso!',
    rewardAmount: reward.rows[0].reward_value,
  });
}));

// GET /api/referrals/:referralCode/status - Check referral status (public endpoint)
app.get('/api/referrals/:referralCode/status', asyncRoute(async (req, res) => {
  const { referralCode } = req.params;
  if (typeof referralCode !== 'string') {
    res.status(400).json({ error: 'Código de referência inválido.' });
    return;
  }

  const result = await pool.query<{ has_registrations: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM referrals
       WHERE referral_code = $1 AND registered_user_id IS NOT NULL
     ) AS has_registrations
     FROM referral_links
     WHERE referral_code = $1`,
    [referralCode.toUpperCase()],
  );

  if (!result.rowCount) {
    res.status(404).json({ error: 'Link de referência inválido.' });
    return;
  }

  res.json({
    status: 'active',
    isRegistered: result.rows[0].has_registrations,
  });
}));

app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  void next;
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23514'
      && 'constraint' in error && error.constraint === 'products_store_product_limit_check') {
    res.status(409).json({ error: 'Limite de produtos atingido para esta loja.' });
    return;
  }
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    const constraint = 'constraint' in error ? error.constraint : undefined;
    if (constraint === 'services_document_number_uidx') {
      res.status(409).json({ error: 'Este CPF/CNPJ já está cadastrado em um serviço.' });
      return;
    }
  }
  if (typeof error === 'object' && error !== null && 'type' in error) {
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'JSON inválido.' });
      return;
    }
    if (error.type === 'entity.too.large') {
      res.status(413).json({ error: 'Requisição muito grande.' });
      return;
    }
  }
  console.error('Erro na API:', error instanceof Error ? error.message : 'erro desconhecido');
  res.status(500).json({ error: 'Erro interno. Tente novamente.' });
});
