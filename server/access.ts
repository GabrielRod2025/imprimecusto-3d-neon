import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';

const oauthStates = new Map<string, { provider: string; value: string; expires: number }>();
const lifetimeMs = 10 * 60 * 1000;

export function bindOAuthState(rawUrl: string, provider: string) {
  const url = new URL(rawUrl);
  const value = url.searchParams.get('state');
  if (!value) throw new Error('Estado OAuth ausente.');
  const now = Date.now();
  for (const [key, state] of oauthStates) if (state.expires <= now) oauthStates.delete(key);
  if (oauthStates.size >= 500) throw new Error('Muitas autorizações pendentes. Tente novamente.');
  const key = randomBytes(32).toString('hex');
  oauthStates.set(key, { provider, value, expires: now + lifetimeMs });
  url.searchParams.set('state', key);
  return url.toString();
}

export function consumeOAuthState(key: unknown, provider: string) {
  if (typeof key !== 'string') return null;
  const state = oauthStates.get(key);
  if (!state || state.provider !== provider) return null;
  oauthStates.delete(key);
  return state.expires > Date.now() ? state.value : null;
}

export const enforceApiAccess: RequestHandler = async (req, res, next) => {
  const route = req.path.replace(/\/+$/, '').toLowerCase();
  if (route === '/api/health') return next();
  if (req.method === 'GET' && ['/api/ml/oauth-callback', '/api/integrations/mercadolivre/callback', '/api/integrations/mercadopago/callback'].includes(route)) return next();

  const bearer = req.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!bearer) { res.status(401).json({ error: 'Entre na sua conta para usar este recurso.' }); return; }
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) { res.status(503).json({ error: 'Firebase do servidor não configurado.' }); return; }
  try {
    const app = getApps()[0] || initializeApp({ projectId });
    const identity = await getAuth(app).verifyIdToken(bearer);
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const admin = !!adminEmail && identity.email_verified === true && identity.email?.toLowerCase() === adminEmail;
    const privateRoute = /^\/api\/(admin|integrations|inventory)\//.test(route) || route === '/api/ai/models/select';
    if (privateRoute && !admin) { res.status(403).json({ error: 'Acesso administrativo necessário.' }); return; }
    req.query.userId = identity.uid;
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      req.body.userId = identity.uid;
      if (route.startsWith('/api/payments/')) req.body.userEmail = identity.email;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
};

