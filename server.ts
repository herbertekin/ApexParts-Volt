import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NhtsaResultRowSchema = z.object({
  ModelYear: z.string().optional().default(''),
  Make: z.string().optional().default(''),
  Model: z.string().optional().default(''),
  Trim: z.string().optional().default(''),
  Series: z.string().optional().default(''),
  DisplacementL: z.string().optional().default(''),
  EngineCylinders: z.string().optional().default(''),
  EngineModel: z.string().optional().default(''),
  FuelTypePrimary: z.string().optional().default(''),
  ErrorCode: z.string().optional().default(''),
  ErrorText: z.string().optional().default(''),
});

const NhtsaResponseSchema = z.object({
  Results: z.array(NhtsaResultRowSchema).min(1),
});

const AdminPasswordSchema = z.object({
  password: z.string().min(8, 'Passcode must be at least 8 characters').max(128),
});

const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/i;
const ADMIN_AUTH_DIR = path.resolve(__dirname, '.data');
const ADMIN_AUTH_FILE = path.join(ADMIN_AUTH_DIR, 'admin-auth.json');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredAdminCredential {
  salt: string;
  hash: string;
}

const activeAdminTokens = new Map<string, number>();

function readClaimedAdminCredential(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return { salt: parsed.salt, hash: parsed.hash };
    }
  } catch {
    // ignore malformed store
  }
  return null;
}

function writeClaimedAdminCredential(cred: StoredAdminCredential): void {
  fs.mkdirSync(ADMIN_AUTH_DIR, { recursive: true });
  fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(cred), { encoding: 'utf8', mode: 0o600 });
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifySecretConstantTime(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function issueAdminToken(): string {
  const now = Date.now();
  for (const [tok, exp] of activeAdminTokens.entries()) {
    if (exp <= now) activeAdminTokens.delete(tok);
  }
  const token = crypto.randomBytes(32).toString('hex');
  activeAdminTokens.set(token, now + TOKEN_TTL_MS);
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim();
}

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'apexparts-volt' });
  });

  // Server-verified Admin Authentication (when Supabase is not configured)
  app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    const claimed = readClaimedAdminCredential() !== null;
    res.json({
      passcodeConfigured: envPasscode.length > 0,
      claimed,
    });
  });

  app.post('/api/admin/auth/claim', (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0 || readClaimedAdminCredential() !== null) {
      res.status(409).json({ error: 'Admin access has already been configured.' });
      return;
    }

    const parsed = AdminPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid passcode.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(parsed.data.password, salt);
    writeClaimedAdminCredential({ salt, hash });

    const token = issueAdminToken();
    res.json({ token, role: 'admin' });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const parsed = AdminPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid admin passcode.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      if (!verifySecretConstantTime(parsed.data.password, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      const token = issueAdminToken();
      res.json({ token, role: 'admin' });
      return;
    }

    const claimed = readClaimedAdminCredential();
    if (!claimed) {
      res.status(403).json({ error: 'Admin passcode has not been claimed yet.' });
      return;
    }

    const candidateHash = hashPasswordScrypt(parsed.data.password, claimed.salt);
    const valid = crypto.timingSafeEqual(
      Buffer.from(candidateHash, 'hex'),
      Buffer.from(claimed.hash, 'hex')
    );

    if (!valid) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const token = issueAdminToken();
    res.json({ token, role: 'admin' });
  });

  app.get('/api/admin/auth/verify', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ valid: false });
      return;
    }
    const exp = activeAdminTokens.get(token);
    if (!exp || exp <= Date.now()) {
      activeAdminTokens.delete(token);
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, role: 'admin' });
  });

  app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      activeAdminTokens.delete(token);
    }
    res.json({ ok: true });
  });

  // Strict server-side NHTSA vPIC API proxy to avoid CORS issues and validate 17-char VINs
  app.get('/api/vin/:vin', async (req: Request, res: Response) => {
    const rawVin = String(req.params.vin ?? '').trim().toUpperCase();
    if (!VIN_REGEX.test(rawVin)) {
      res.status(400).json({
        error: 'Invalid VIN format. Enter a standard 17-character alphanumeric VIN (excluding I, O, Q).',
      });
      return;
    }

    try {
      const endpoint = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(rawVin)}?format=json`;
      const upstream = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: `NHTSA vPIC service returned HTTP ${upstream.status}` });
        return;
      }

      const rawJson: unknown = await upstream.json();
      const parsed = NhtsaResponseSchema.safeParse(rawJson);

      if (!parsed.success) {
        res.status(502).json({ error: 'Unexpected response payload from NHTSA vPIC API.' });
        return;
      }

      const row = parsed.data.Results[0];
      const yearNum = Number.parseInt(row.ModelYear, 10);

      if (!Number.isFinite(yearNum) || !row.Make || !row.Model) {
        res.status(404).json({
          error: row.ErrorText || 'VIN could not be decoded to a recognized Year, Make, and Model.',
        });
        return;
      }

      const displacement = row.DisplacementL ? `${Number.parseFloat(row.DisplacementL).toFixed(1)}L` : '';
      const cylinders = row.EngineCylinders ? `V${row.EngineCylinders}` : '';
      const engineSummary = [displacement, cylinders, row.EngineModel]
        .filter((part) => part.trim().length > 0)
        .join(' ')
        .trim();

      res.json({
        vin: rawVin,
        year: yearNum,
        make: row.Make.trim(),
        model: row.Model.trim(),
        submodel: (row.Trim || row.Series || 'Base').trim(),
        engine: engineSummary || row.FuelTypePrimary || 'Standard Engine',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach NHTSA vPIC API.';
      res.status(503).json({ error: `NHTSA VIN lookup unavailable: ${message}` });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ApexParts & Volt server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
