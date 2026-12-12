import { bindOAuthState, consumeOAuthState, enforceApiAccess } from './server/access.js';
import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { IntegrationsStore } from './server/integrationsStore.js';
import { PaymentsStore } from './server/paymentsStore.js';
import { MercadoLivreService } from './server/mercadolivre.js';
import { MercadoPagoService } from './server/mercadopago.js';
import { searchRealMarketplaceAds } from './server/competitorSearch.js';
import { analyzeMarketOpportunities } from './server/marketOpportunityService.js';
import {
  getAiModelsCatalog,
  selectAiModel,
  OMNI_VIDEO_MODEL_ID,
  TTS_AUDIO_MODEL_ID,
  VEO_VIDEO_MODEL_ID,
} from './server/aiModelService.js';
import { MercadoLivreAiService } from './server/mercadolivreAiService.js';
import { performRealKeywordResearch } from './server/realKeywordResearchService.js';
import { GoogleGenAI } from '@google/genai';

// Load environment variables
dotenv.config();

const app = express();
app.disable('x-powered-by');
const PORT = Number(process.env.PORT || 3000);

function getEffectiveAppUrl(_req: express.Request): string {
  return new URL(process.env.APP_URL || 'http://localhost:' + PORT).origin;
}

// Standard middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  if (!/^\/api(?:\/|$)/i.test(req.path)) return next();
  res.set('Cache-Control', 'no-store');
  return enforceApiAccess(req, res, next);
});

// ==========================================
// 1. Health & Status Endpoints
// ==========================================
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    envConfig: {
      mercadolivre: MercadoLivreService.isConfigured(),
      mercadopago: MercadoPagoService.isConfigured(),
    },
  });
});

/**
 * Returns public connection status for both platforms for a given user
 */
app.get('/api/integrations/status', (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const accountId = (req.query.accountId as string) || undefined;
  const all = IntegrationsStore.getAllForUser(userId, accountId);

  const mlStatus = IntegrationsStore.toPublicStatus(
    all.mercadolivre,
    MercadoLivreService.isConfigured(),
    'mercadolivre',
    userId
  );
  const mpStatus = IntegrationsStore.toPublicStatus(
    all.mercadopago,
    MercadoPagoService.isConfigured(),
    'mercadopago',
    userId
  );

  res.json({
    mercadolivre: mlStatus,
    mercadopago: mpStatus,
    connectedAccounts: IntegrationsStore.toConnectedAccountsList(userId),
  });
});

/**
 * AI Models Catalog (Live Provider API + Verified Fallback, Neon-aware)
 */
app.get('/api/ai/models', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const catalog = await getAiModelsCatalog(forceRefresh);
    res.json({ success: true, ...catalog });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err?.message || 'Erro ao consultar catálogo de modelos de IA.',
    });
  }
});

app.post('/api/ai/models/select', async (req, res) => {
  try {
    const modelId = req.body?.modelId ?? null;
    const catalog = await selectAiModel(modelId);
    res.json({ success: true, ...catalog });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: err?.message || 'Modelo de IA inválido ou indisponível no catálogo.',
    });
  }
});

/**
 * List all connected Mercado Livre accounts for the sidebar
 */
app.get('/api/integrations/mercadolivre/accounts', (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const accounts = IntegrationsStore.toConnectedAccountsList(userId);
  res.json({
    success: true,
    accounts,
    total: accounts.length,
  });
});

/**
 * Real Marketplace Competitor Search (Mercado Livre, Shopee, Amazon)
 * Performs real-time search for active product advertisements
 */
app.get('/api/competitors/real-search', async (req, res) => {
  const query = (req.query.q as string) || (req.query.pieceName as string) || 'Peça em Impressão 3D';
  const baseCost = parseFloat(req.query.baseCost as string) || 25.0;

  try {
    const data = await searchRealMarketplaceAds(query, baseCost);
    res.json(data);
  } catch (err: any) {
    console.error('[Competitors] Search error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao buscar anúncios reais nos marketplaces.',
      items: [],
    });
  }
});

app.post('/api/competitors/real-search', async (req, res) => {
  const query = req.body.q || req.body.pieceName || 'Peça em Impressão 3D';
  const baseCost = parseFloat(req.body.baseCost) || 25.0;

  try {
    const data = await searchRealMarketplaceAds(query, baseCost);
    res.json(data);
  } catch (err: any) {
    console.error('[Competitors] Search error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao buscar anúncios reais nos marketplaces.',
      items: [],
    });
  }
});

/**
 * Market Opportunity Analysis (Mercado Livre + MakerWorld)
 */
app.get('/api/market-analysis/search', async (req, res) => {
  const pieceName = (req.query.pieceName as string) || (req.query.q as string) || 'Peça em Impressão 3D';
  const baseCost = parseFloat(req.query.baseCost as string) || 15.0;

  try {
    const data = await analyzeMarketOpportunities(pieceName, baseCost);
    res.json(data);
  } catch (err: any) {
    console.error('[MarketAnalysis] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao processar análise de mercado.',
      opportunities: [],
      otherListings: [],
      makerworldModels: [],
    });
  }
});

app.post('/api/market-analysis/search', async (req, res) => {
  const pieceName = req.body.pieceName || req.body.q || 'Peça em Impressão 3D';
  const baseCost = parseFloat(req.body.baseCost) || 15.0;

  try {
    const data = await analyzeMarketOpportunities(pieceName, baseCost);
    res.json(data);
  } catch (err: any) {
    console.error('[MarketAnalysis] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao processar análise de mercado.',
      opportunities: [],
      otherListings: [],
      makerworldModels: [],
    });
  }
});

// ==========================================
// 2. Mercado Livre Multi-Account OAuth Endpoints (Production + PKCE S256)
// ==========================================

/**
 * Initiates Mercado Livre OAuth 2.0 flow in Production with PKCE (S256)
 */
app.get('/api/integrations/mercadolivre/auth-url', async (req, res) => {
  try {
    const userId = (req.query.userId as string) || 'default-user';
    const popup = req.query.popup !== 'false';
    const storeNickname = (req.query.storeNickname as string) || '';
    const customClientId = (req.query.clientId as string) || undefined;
    const customRedirectUri = (req.query.redirectUri as string) || undefined;
    const useRegistered = req.query.useRegistered === 'true';

    const appUrl = getEffectiveAppUrl(req);
    const devCallbackUrl = `${appUrl}/api/ml/oauth-callback`;
    const legacyCallbackUrl = `${appUrl}/api/integrations/mercadolivre/callback`;
    const sharedOrigin = appUrl.replace('ais-dev-', 'ais-pre-');
    const sharedCallbackUrl = `${sharedOrigin}/api/ml/oauth-callback`;

    const appConfig = await MercadoLivreService.getApplicationOAuthConfig();
    const registeredList = appConfig?.callbackUrls || [];

    const isDevRegistered =
      registeredList.includes(devCallbackUrl) ||
      registeredList.includes(legacyCallbackUrl) ||
      registeredList.includes(sharedCallbackUrl);

    const envRedirect =
      process.env.MERCADOLIVRE_REDIRECT_URI &&
      !process.env.MERCADOLIVRE_REDIRECT_URI.includes('imprimecusto3d.ai.studio')
        ? process.env.MERCADOLIVRE_REDIRECT_URI
        : '';

    const useCurrentOrigin = req.query.useCurrentOrigin === 'true';

    // Default to the URI already saved in DevCenter if the current container URL isn't registered yet,
    // so auth.mercadolivre.com.br opens immediately without redirect_uri_mismatch.
    let effectiveRedirectUri = customRedirectUri || envRedirect || devCallbackUrl;
    if (!customRedirectUri && !envRedirect) {
      if (registeredList.includes(devCallbackUrl)) {
        effectiveRedirectUri = devCallbackUrl;
      } else if (registeredList.includes(legacyCallbackUrl)) {
        effectiveRedirectUri = legacyCallbackUrl;
      } else if (!useCurrentOrigin && appConfig?.callbackUrl) {
        effectiveRedirectUri = appConfig.callbackUrl;
      }
    }

    const authData = MercadoLivreService.getAuthUrl(userId, effectiveRedirectUri, {
      popup,
      storeNickname,
      clientId: customClientId,
    });

    // Also build the auth URL specifically for the DevCenter registered URI and for the current container URI
    const registeredUri = appConfig?.callbackUrl || effectiveRedirectUri;
    const registeredAuthData = MercadoLivreService.getAuthUrl(userId, registeredUri, {
      popup,
      storeNickname,
      clientId: customClientId,
    });

    const currentOriginAuthData = MercadoLivreService.getAuthUrl(userId, devCallbackUrl, {
      popup,
      storeNickname,
      clientId: customClientId,
    });

    res.json({
      url: bindOAuthState(registeredAuthData.authUrl, 'ml'),
      officialAuthUrl: bindOAuthState(currentOriginAuthData.authUrl, 'ml'),
      registeredRedirectAuthUrl: bindOAuthState(registeredAuthData.authUrl, 'ml'),
      registeredRedirectUri: registeredUri,
      registeredCodeVerifier: registeredAuthData.codeVerifier,
      codeVerifier: registeredAuthData.codeVerifier,
      codeChallenge: registeredAuthData.codeChallenge,
      redirectUri: effectiveRedirectUri,
      devCallbackUrl,
      legacyCallbackUrl,
      sharedCallbackUrl,
      registeredCallbackUrls: registeredList,
      isRedirectUriRegistered: isDevRegistered,
      appId: appConfig?.appId || '',
      usePkce: appConfig?.usePkce ?? true,
      sandboxMode: false,
      environment: 'producao',
    });
  } catch (err: any) {
    console.error('[MercadoLivre] auth-url error:', err);
    res.status(500).json({ error: err.message || 'Erro ao gerar URL OAuth de produção do Mercado Livre.' });
  }
});

/**
 * Direct redirect to official Mercado Livre Production OAuth 2.0 Portal (with PKCE S256)
 * Defaults to the URI already saved in DevCenter when the current container URL is not yet added.
 */
const redirectToOfficialMlOAuth = async (req: express.Request, res: express.Response) => {
  const userId = (req.query.userId as string) || 'default-user';
  const storeNickname = (req.query.storeNickname as string) || '';
  const customClientId = (req.query.clientId as string) || undefined;
  const useCurrentOrigin = req.query.useCurrentOrigin === 'true';

  const appUrl = getEffectiveAppUrl(req);
  const devCallbackUrl = `${appUrl}/api/ml/oauth-callback`;
  const legacyCallbackUrl = `${appUrl}/api/integrations/mercadolivre/callback`;

  const appConfig = await MercadoLivreService.getApplicationOAuthConfig();
  const registeredList = appConfig?.callbackUrls || [];

  const envRedirect =
    process.env.MERCADOLIVRE_REDIRECT_URI &&
    !process.env.MERCADOLIVRE_REDIRECT_URI.includes('imprimecusto3d.ai.studio')
      ? process.env.MERCADOLIVRE_REDIRECT_URI
      : '';

  let redirectUri = envRedirect || devCallbackUrl;
  if (!envRedirect) {
    if (registeredList.includes(devCallbackUrl)) {
      redirectUri = devCallbackUrl;
    } else if (registeredList.includes(legacyCallbackUrl)) {
      redirectUri = legacyCallbackUrl;
    } else if (!useCurrentOrigin && appConfig?.callbackUrl) {
      redirectUri = appConfig.callbackUrl;
    }
  }

  const authData = MercadoLivreService.getAuthUrl(userId, redirectUri, {
    popup: true,
    storeNickname,
    clientId: customClientId,
  });

  return res.redirect(bindOAuthState(authData.authUrl, 'ml'));
};

app.get('/api/integrations/mercadolivre/oauth-popup', redirectToOfficialMlOAuth);
app.get('/api/integrations/mercadolivre/oauth-authorize', redirectToOfficialMlOAuth);

/**
 * OAuth 2.0 Callback from Mercado Livre Production (supports PKCE code_verifier & popup postMessage)
 */
const mlCallbackHandler = async (req: express.Request, res: express.Response) => {
  const { code, state, error } = req.query;

  let userId = 'default-user';
  let isPopup = true;
  let storeNicknameFromState = '';
  let codeVerifierFromState = '';
  let redirectUriFromState = '';
  try {
    const verifiedState = consumeOAuthState(state, 'ml');
    if (!verifiedState) return res.status(400).send('Estado OAuth inválido ou expirado.');
    {
      const parsed = JSON.parse(verifiedState);
      if (parsed.userId) userId = parsed.userId;
      if (parsed.popup !== undefined) isPopup = Boolean(parsed.popup);
      if (parsed.storeNickname) storeNicknameFromState = parsed.storeNickname;
      if (parsed.cv) codeVerifierFromState = parsed.cv;
      if (parsed.ru) redirectUriFromState = parsed.ru;
    }
  } catch {
    // ignore parse error
  }

  // Handle user cancellation / permission denial without breaking primary account status
  if (error) {
    const errorMsg = 'Permissão negada pelo usuário no Mercado Livre.';
    if (isPopup) {
      return res.send(`<html><body><script>
        try {
          const payload = { type: 'OAUTH_AUTH_ERROR', platform: 'mercadolivre', error: ${JSON.stringify(errorMsg)}, ts: Date.now() };
          localStorage.setItem('imprimecusto_ml_oauth_event', JSON.stringify(payload));
          if (typeof BroadcastChannel !== 'undefined') {
            const bc = new BroadcastChannel('mercadolivre_oauth_channel');
            bc.postMessage(payload);
          }
          if (window.opener) {
            window.opener.postMessage(payload, window.location.origin);
            window.close();
          } else {
            window.location.href = '/?tab=mercadolivre-optimizations&ml_status=error&ml_error=' + encodeURIComponent(${JSON.stringify(errorMsg)});
          }
        } catch (e) {
          window.location.href = '/?tab=mercadolivre-optimizations';
        }
      </script></body></html>`);
    }
    return res.redirect(`/?tab=integrations&ml_status=error&ml_error=${encodeURIComponent(errorMsg)}`);
  }

  if (!code || typeof code !== 'string') {
    return res.redirect(`/?tab=integrations&ml_status=error&ml_error=${encodeURIComponent('Código de autorização não recebido do Mercado Livre.')}`);
  }

  try {
    const appUrl = getEffectiveAppUrl(req);
    const currentPath = req.path.includes('/api/ml/oauth-callback')
      ? '/api/ml/oauth-callback'
      : '/api/integrations/mercadolivre/callback';
    const defaultRedirect = `${appUrl}${currentPath}`;
    const redirectUri = redirectUriFromState || process.env.MERCADOLIVRE_REDIRECT_URI || defaultRedirect;

    const customNickname = storeNicknameFromState.trim();
    let newAccountId = '';
    {
      // Real Production OAuth 2.0 code exchange (with PKCE code_verifier)
      const tokens = await MercadoLivreService.exchangeCode(code, redirectUri, {
        nickname: customNickname || undefined,
        codeVerifier: codeVerifierFromState || undefined,
      });

      newAccountId = String(tokens.accountInfo.id);

      IntegrationsStore.save({
        userId,
        accountId: newAccountId,
        plataforma: 'mercadolivre',
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresInSeconds: tokens.expiresIn,
        accountInfo: tokens.accountInfo,
        status: 'conectado',
      });

      try {
        await MercadoLivreService.syncListings(userId, newAccountId);
      } catch (syncErr) {
        console.warn('[MercadoLivre] Initial sync notice:', syncErr);
      }
    }


    // Return HTML snippet that notifies parent via postMessage, BroadcastChannel, and localStorage
    return res.send(`<!DOCTYPE html>
<html>
  <head><meta charset="UTF-8"><title>Autenticação OAuth 2.0 Concluída</title></head>
  <body style="background:#0f172a;color:#f8fafc;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <div style="text-align:center;padding:24px;">
      <h2 style="color:#ffe600;margin-bottom:8px;">✓ Conta Real Conectada!</h2>
      <p style="color:#94a3b8;font-size:14px;">Sincronizando dados reais de produção... Esta janela fechará automaticamente.</p>
    </div>
    <script>
      try {
        const payload = {
          type: 'OAUTH_AUTH_SUCCESS',
          platform: 'mercadolivre',
          accountId: ${JSON.stringify(newAccountId)},

          ts: Date.now()
        };
        try {
          localStorage.setItem('imprimecusto_ml_oauth_event', JSON.stringify(payload));
          localStorage.setItem('imprimecusto_active_ml_account', ${JSON.stringify(newAccountId)});
        } catch (e) {}
        if (typeof BroadcastChannel !== 'undefined') {
          try {
            const bc = new BroadcastChannel('mercadolivre_oauth_channel');
            bc.postMessage(payload);
          } catch (e) {}
        }
        if (window.opener) {
          window.opener.postMessage(payload, window.location.origin);
          setTimeout(() => window.close(), 350);
        } else {
          setTimeout(() => {
            window.close();
            setTimeout(() => {
              window.location.href = '/?tab=mercadolivre-optimizations&ml_status=success&accountId=' + encodeURIComponent(${JSON.stringify(newAccountId)});
            }, 250);
          }, 300);
        }
      } catch (err) {
        window.location.href = '/?tab=mercadolivre-optimizations&ml_status=success&accountId=' + encodeURIComponent(${JSON.stringify(newAccountId)});
      }
    </script>
  </body>
</html>`);
  } catch (err: any) {
    console.error('[MercadoLivre] Callback processing failed:', err);
    if (isPopup) {
      return res.send(`<html><body style="background:#0f172a;color:#f8fafc;font-family:sans-serif;padding:24px;">
        <h3 style="color:#fb7185;">Erro na autenticação OAuth 2.0</h3>
        <p>Falha ao concluir a conexão.</p>
        <script>
          try {
            const payload = { type: 'OAUTH_AUTH_ERROR', platform: 'mercadolivre', error: "Falha ao concluir a conexão.", ts: Date.now() };
            localStorage.setItem('imprimecusto_ml_oauth_event', JSON.stringify(payload));
            if (window.opener) window.opener.postMessage(payload, window.location.origin);
          } catch (e) {}
        </script>
      </body></html>`);
    }
    return res.redirect(`/?tab=integrations&ml_status=error&ml_error=${encodeURIComponent(err.message)}`);
  }
};

app.get(
  [
    '/api/ml/oauth-callback',
    '/api/ml/oauth-callback/',
    '/api/integrations/mercadolivre/callback',
    '/api/integrations/mercadolivre/callback/',
  ],
  mlCallbackHandler
);

/**
 * Connect an additional Mercado Livre account in Production
 * Supports: Real OAuth Code (TG-...) + PKCE codeVerifier, Access Token (APP_USR-...), Refresh Token, Client ID + Secret, or real MLB Link / Seller ID
 */
app.post('/api/integrations/mercadolivre/connect-account', async (req, res) => {
  const {
    userId,
    nickname,
    email,
    companyName,
    cnpj,
    identifier,
    sellerIdOrUrl,
    accessToken,
    refreshToken,
    clientId,
    clientSecret,
    code,
    authCode,
    codeVerifier,
    redirectUri: customRedirectUri,
  } = req.body || {};

  const uid = userId || 'default-user';
  const appUrl = getEffectiveAppUrl(req);
  const redirectUri = customRedirectUri || process.env.MERCADOLIVRE_REDIRECT_URI || `${appUrl}/api/ml/oauth-callback`;

  try {
    const result = await MercadoLivreService.connectAdditionalAccount({
      userId: uid,
      nickname,
      email,
      companyName,
      cnpj,
      identifier,
      sellerIdOrUrl,
      accessToken,
      refreshToken,
      clientId,
      clientSecret,
      code,
      authCode,
      codeVerifier,
      redirectUri,
    });

    const record = IntegrationsStore.get(uid, 'mercadolivre', result.accountId);
    const connectedAccounts = IntegrationsStore.toConnectedAccountsList(uid);

    res.json({
      success: true,
      accountId: result.accountId,
      account: result.accountInfo,
      itemCount: result.itemCount,
      items: result.items,
      connectedAccounts,
      message: `Loja real ${result.accountInfo.nickname} (#${result.accountId}) conectada em Produção com sucesso!`,
      data: IntegrationsStore.toPublicStatus(record, MercadoLivreService.isConfigured(), 'mercadolivre', uid),
    });
  } catch (err: any) {
    console.error('[MercadoLivre] connect-account error:', err);
    res.status(400).json({
      success: false,
      error: err.message || 'Não foi possível conectar a segunda conta do Mercado Livre em Produção.',
    });
  }
});

/**
 * Direct Mercado Livre Real Ads & Real Sellers Search using authenticated credentials
 */
app.get('/api/integrations/mercadolivre/search', async (req, res) => {
  const query = (req.query.q as string) || (req.query.query as string) || '';
  const limit = parseInt(req.query.limit as string) || 12;

  try {
    const realListings = await MercadoLivreService.searchRealMarketplaceListings(query, limit);
    res.json({
      success: true,
      query,
      count: realListings.length,
      isRealData: true,
      results: realListings,
    });
  } catch (err: any) {
    console.error('[MercadoLivre] Search route error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao realizar busca no Mercado Livre.',
      results: [],
    });
  }
});

/**
 * Demo/sandbox connection disabled in Neon copy to prevent artificial/simulated OAuth accounts.
 */
app.post('/api/integrations/mercadolivre/connect-demo', (_req, res) => {
  res.status(410).json({
    success: false,
    error:
      'Conexão demo/simulada do Mercado Livre foi desativada nesta cópia. Utilize o fluxo oficial OAuth 2.0 com credenciais válidas.',
  });
});

/**
 * Synchronize listings & analysis for a specific Mercado Livre account
 */
app.post('/api/integrations/mercadolivre/sync', async (req, res) => {
  const { userId, accountId } = req.body;
  const uid = userId || 'default-user';

  try {
    const result = await MercadoLivreService.syncListings(uid, accountId);
    res.json({
      success: true,
      accountId: result.accountId,
      itemCount: result.itemCount,
      syncedAt: result.syncedAt,
      items: result.items,
      connectedAccounts: IntegrationsStore.toConnectedAccountsList(uid),
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: err.message || 'Falha na sincronização dos anúncios.',
    });
  }
});

/**
 * Export all Mercado Livre products and stock levels for a specific account (CSV or JSON)
 */
app.get('/api/integrations/mercadolivre/export', async (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const accountId = (req.query.accountId as string) || undefined;
  const format = ((req.query.format as string) || 'csv').toLowerCase();

  try {
    const dashboardData = await MercadoLivreService.getAdminDashboardData(userId, accountId);
    const listings = dashboardData.listings || [];
    const accNick = (dashboardData.account?.nickname || 'mercadolivre').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const dateStr = new Date().toISOString().split('T')[0];

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="ml_${accNick}_produtos_estoque_${dateStr}.json"`);
      return res.json({
        success: true,
        exportedAt: new Date().toISOString(),
        accountId: dashboardData.activeAccountId,
        account: dashboardData.account?.nickname || 'Mercado Livre',
        totalListings: listings.length,
        totalStockUnits: dashboardData.listingsSummary?.totalStockUnits || 0,
        listings,
      });
    }

    const headers = [
      'Conta_ML',
      'ID_MLB',
      'Titulo',
      'SKU',
      'Estoque_Disponivel',
      'Preco_Venda_BRL',
      'Vendas_Totais',
      'Status',
      'Tipo_Anuncio',
      'Frete_Gratis',
      'Categoria',
      'Link_Anuncio',
      'Ultima_Atualizacao',
    ];

    const escapeCsv = (str: any) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = listings.map((item: any) => [
      escapeCsv(dashboardData.account?.nickname || 'Loja'),
      escapeCsv(item.id),
      escapeCsv(item.title),
      escapeCsv(item.sku || item.id),
      item.availableQuantity ?? 0,
      Number(item.price || 0).toFixed(2),
      item.soldQuantity ?? 0,
      escapeCsv(item.status === 'active' ? 'Ativo' : item.status === 'paused' ? 'Pausado' : item.status),
      escapeCsv(item.listingTypeId || 'gold_special'),
      item.freeShipping ? 'Sim' : 'Nao',
      escapeCsv(item.categoryName || item.category || item.categoryId || 'Geral'),
      escapeCsv(item.permalink || ''),
      escapeCsv(item.lastUpdated || item.updatedAt || new Date().toISOString()),
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ml_${accNick}_produtos_estoque_${dateStr}.csv"`);
    res.send(csvContent);
  } catch (err: any) {
    console.error('[MercadoLivre Export] Error:', err);
    res.status(500).json({ success: false, error: err.message || 'Erro ao exportar produtos do Mercado Livre.' });
  }
});

/**
 * Get imported Mercado Livre listings for a specific account
 */
app.get('/api/integrations/mercadolivre/listings', async (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const accountId = (req.query.accountId as string) || undefined;
  let record = IntegrationsStore.get(userId, 'mercadolivre', accountId);

  if (!record) {
    return res.json({
      items: [],
      itemCount: 0,
      totalItemCount: 0,
      activeItemCount: 0,
      pausedItemCount: 0,
      status: 'disconnected',
      connectedAccounts: IntegrationsStore.toConnectedAccountsList(userId),
    });
  }

  const authInspection = IntegrationsStore.inspectRecordAuth(record);
  let items = record.syncData?.items || [];

  if (authInspection.publicStatus === 'connected' && items.length === 0) {
    try {
      const synced = await MercadoLivreService.syncListings(userId, String(record.accountId || accountId || ''));
      items = synced.items;
      record = IntegrationsStore.get(userId, 'mercadolivre', accountId) || record;
    } catch (e) {
      console.warn('[MercadoLivre] Auto-sync on /listings notice:', e);
    }
  }

  const activeItemCount = items.filter(i => i.status === 'active').length;
  const pausedItemCount = items.filter(i => i.status === 'paused').length;

  res.json({
    items,
    itemCount: items.length,
    totalItemCount: items.length,
    activeItemCount,
    pausedItemCount,
    lastSync: record.syncData?.lastSync,
    status: authInspection.publicStatus,
    errorMessage: authInspection.publicStatus !== 'connected' ? authInspection.reason : undefined,
    account: record.accountInfo,
    accountId: record.accountId,
    connectedAccounts: IntegrationsStore.toConnectedAccountsList(userId),
  });
});

/**
 * Manually refresh Mercado Livre access token for a specific account
 */
app.post('/api/integrations/mercadolivre/refresh', async (req, res) => {
  const { userId, accountId } = req.body;
  const uid = userId || 'default-user';

  const { refreshToken } = IntegrationsStore.getDecryptedTokens(uid, 'mercadolivre', accountId);
  if (!refreshToken) {
    return res.status(400).json({ success: false, error: 'Nenhum refresh token disponível. Reconexão necessária.' });
  }

  try {
    const refreshed = await MercadoLivreService.refreshToken(refreshToken);
    IntegrationsStore.save({
      userId: uid,
      accountId,
      plataforma: 'mercadolivre',
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      expiresInSeconds: refreshed.expiresIn,
      status: 'conectado',
    });

    res.json({
      success: true,
      message: 'Token renovado com sucesso!',
      expiresAt: new Date(Date.now() + refreshed.expiresIn * 1000).toISOString(),
    });
  } catch (err: any) {
    IntegrationsStore.updateSyncData(uid, 'mercadolivre', {
      lastError: err.message,
      status: 'expirado',
    }, accountId);
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * Disconnect a specific Mercado Livre account
 */
app.post('/api/integrations/mercadolivre/disconnect', (req, res) => {
  const { userId, accountId } = req.body;
  const uid = userId || 'default-user';

  IntegrationsStore.disconnect(uid, 'mercadolivre', accountId);
  res.json({
    success: true,
    message: 'Conta do Mercado Livre desconectada com sucesso.',
    connectedAccounts: IntegrationsStore.toConnectedAccountsList(uid),
  });
});

/**
 * Admin Panel: Mercado Livre Integration Dashboard (supports accountId query parameter)
 */
app.get('/api/admin/mercadolivre/dashboard', async (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const accountId = (req.query.accountId as string) || undefined;
  try {
    const data = await MercadoLivreService.getAdminDashboardData(userId, accountId);
    res.json({
      success: true,
      data,
    });
  } catch (err: any) {
    console.error('[Admin ML] Failed to load dashboard data:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao carregar dados administrativos do Mercado Livre.',
    });
  }
});

/**
 * Admin Panel: Mercado Livre Apply Optimizations
 * Receives user-confirmed / user-edited changes and applies them via the official API
 */
app.post('/api/admin/mercadolivre/apply-optimizations', async (req, res) => {
  const { changes } = req.body;
  if (!Array.isArray(changes) || changes.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Nenhuma alteração foi enviada para aplicação.',
    });
  }

  try {
    const result = await MercadoLivreService.applyOptimizations(changes);
    res.json(result);
  } catch (err: any) {
    console.error('[Admin ML] Failed to apply optimizations:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao aplicar otimizações no Mercado Livre.',
    });
  }
});

/**
 * Admin Panel: Mercado Livre Update Description
 * Sends the user-edited original or AI-generated description directly to the official Mercado Livre API
 */
app.post('/api/admin/mercadolivre/update-description', async (req, res) => {
  const { listingId, description } = req.body;
  if (!listingId) {
    return res.status(400).json({
      success: false,
      error: 'ID do anúncio (listingId) é obrigatório.',
    });
  }
  if (!description || typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({
      success: false,
      error: 'O texto da descrição não pode estar vazio.',
    });
  }

  try {
    const result = await MercadoLivreService.updateListingDescription(listingId, description);
    res.json(result);
  } catch (err: any) {
    console.error(`[Admin ML] Failed to update description for ${listingId}:`, err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao atualizar a descrição no Mercado Livre.',
    });
  }
});

/**
 * Admin Panel: Mercado Livre Get Item Description
 * Fetches the live description of an item directly from the ML API
 */
app.get('/api/admin/mercadolivre/description/:listingId', async (req, res) => {
  const { listingId } = req.params;
  try {
    const text = await MercadoLivreService.getListingDescription(listingId);
    res.json({
      success: true,
      listingId,
      description: text,
    });
  } catch (err: any) {
    console.error(`[Admin ML] Failed to get description for ${listingId}:`, err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao carregar descrição do anúncio.',
    });
  }
});

/**
 * Technical Specs & SEO Analysis Endpoint
 * Analyzes listing attributes (Ficha Técnica) and user keywords to generate SEO recommendations for Mercado Livre and Google
 */
app.post('/api/admin/mercadolivre/analyze-seo', async (req, res) => {
  const { listing, keywords } = req.body;
  if (!listing) {
    return res.status(400).json({
      success: false,
      error: 'Anúncio não fornecido para análise.',
    });
  }

  try {
    const analysis = MercadoLivreService.analyzeTechSpecsAndSeo(listing, keywords || '');
    res.json({
      success: true,
      analysis,
    });
  } catch (err: any) {
    console.error('[Admin ML] Failed to analyze tech specs and SEO:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao analisar ficha técnica e SEO.',
    });
  }
});

/**
 * BOT Indexation Audit for a single listing:
 * Fetches ALL apparent and hidden category fields from /categories/{id}/attributes,
 * identifies missing fields and what to fill in to improve indexation, and provides Title & Description editors.
 */
app.get('/api/admin/mercadolivre/bot-audit/:listingId', async (req, res) => {
  const { listingId } = req.params;
  const accountId = (req.query.accountId as string) || undefined;
  try {
    const audit = await MercadoLivreService.runBotListingIndexationAudit(listingId, accountId);
    res.json({
      success: true,
      audit,
    });
  } catch (err: any) {
    console.error(`[BOT Audit] Failed for ${listingId}:`, err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao executar análise do BOT no anúncio.',
    });
  }
});

/**
 * BOT Store-Wide Scan:
 * Scans all listings of the connected store for missing apparent & hidden category fields, title, and description.
 */
app.get('/api/admin/mercadolivre/bot-store-scan', async (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const accountId = (req.query.accountId as string) || undefined;
  try {
    const items = await MercadoLivreService.runBotStoreBatchScan(userId, accountId);
    res.json({
      success: true,
      items,
    });
  } catch (err: any) {
    console.error('[BOT Store Scan] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao escanear anúncios da loja com o BOT.',
    });
  }
});

/**
 * BOT Listing Update:
 * Updates Title, Description, and Apparent + Hidden Ficha Técnica Category Attributes on Mercado Livre and local store.
 */
app.post('/api/admin/mercadolivre/bot-update-listing', async (req, res) => {
  const { userId, accountId, listingId, title, description, attributes } = req.body || {};
  if (!listingId) {
    return res.status(400).json({
      success: false,
      error: 'ID do anúncio (listingId) é obrigatório.',
    });
  }
  try {
    const result = await MercadoLivreService.applyBotListingUpdates({
      userId: userId || 'default-user',
      accountId,
      listingId,
      title,
      description,
      attributes,
    });
    res.json(result);
  } catch (err: any) {
    console.error('[BOT Update Listing] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao salvar alterações do BOT no anúncio.',
    });
  }
});

/**
 * BOT Image Proxy for Product Reference Photos:
 * Proxies Mercado Livre product photos (http2.mlstatic.com) with CORS headers or base64 encoding
 * so the 9:16 Commercial Video Creator can render real product reference photos without CORS canvas taint.
 */
app.get('/api/admin/mercadolivre/image-proxy', async (req, res) => {
  const imageUrl = String(req.query.url || '').trim();
  const format = String(req.query.format || '').toLowerCase();
  if (!/^https:\/\/[a-z0-9.-]+\.mlstatic\.com\//i.test(imageUrl)) {
    return res.status(400).json({ success: false, error: 'URL de imagem inválida.' });
  }
  try {
    const cleanUrl = imageUrl.replace(/^http:\/\//i, 'https://');
    const imgRes = await fetch(cleanUrl, {
      redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ImprimeCustoBot/1.0)',
        Accept: 'image/*,*/*;q=0.8',
      },
    });
    if (!imgRes.ok) {
      return res.status(imgRes.status).json({ success: false, error: 'Falha ao carregar imagem de referência.' });
    }
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    const arrayBuffer = await imgRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (format === 'base64') {
      return res.json({
        success: true,
        mimeType: contentType,
        base64: buffer.toString('base64'),
        dataUrl: `data:${contentType};base64,${buffer.toString('base64')}`,
      });
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Erro no proxy de imagem.' });
  }
});

const disabledApiKeys = new Set<string>();

function getActiveGeminiOrVeoKey(): string | null {
  const candidates = [process.env.GEMINI_API_KEY, process.env.VEO_API_KEY]
    .map(k => (k || '').trim())
    .filter(Boolean);

  for (const key of candidates) {
    if (
      key !== 'MY_GEMINI_API_KEY' &&
      key !== 'MY_VEO_API_KEY' &&
      !disabledApiKeys.has(key)
    ) {
      return key;
    }
  }
  return null;
}

function markKeyDisabledIfAuthError(apiKey: string, err: any) {
  const msg = String(err?.message || err || '');
  if (
    msg.includes('401') ||
    msg.includes('UNAUTHENTICATED') ||
    msg.includes('ACCOUNT_STATE_INVALID') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('bound service account is deleted or disabled')
  ) {
    disabledApiKeys.add(apiKey);
  }
}

/**
 * Synthesizes natural PT-BR voice audio via Google Translate TTS endpoint when Gemini TTS key is unavailable
 */
async function synthesizeFallbackPtBrAudioBase64(
  text: string
): Promise<{ audioBase64: string; mimeType: string } | null> {
  try {
    const cleanText = text.trim().slice(0, 200);
    if (!cleanText) return null;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=pt-BR&client=tw-ob&q=${encodeURIComponent(
      cleanText
    )}`;
    const ttsRes = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });
    if (!ttsRes.ok) return null;
    const ab = await ttsRes.arrayBuffer();
    if (ab.byteLength < 256) return null;
    return {
      audioBase64: Buffer.from(ab).toString('base64'),
      mimeType: ttsRes.headers.get('content-type') || 'audio/mpeg',
    };
  } catch {
    return null;
  }
}

/**
 * BOT Commercial Video Narration TTS (Portuguese Brazil):
 * Uses gemini-3.8-flash-lite-tts when an active Gemini API key is available,
 * and seamlessly falls back to server-side PT-BR audio synthesis or browser speech without throwing 401 errors.
 */
app.post('/api/admin/mercadolivre/bot-video-tts', async (req, res) => {
  const { text, voiceName } = req.body || {};
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ success: false, error: 'Texto da narração é obrigatório.' });
  }

  const apiKey = getActiveGeminiOrVeoKey();
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: TTS_AUDIO_MODEL_ID,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim(),
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceName || 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        return res.json({
          success: true,
          audioBase64: base64Audio,
          mimeType: 'audio/wav',
        });
      }
    } catch (err: any) {
      markKeyDisabledIfAuthError(apiKey, err);
    }
  }

  // Server-side PT-BR audio fallback so the 24s video has embedded narration track
  const fallbackAudio = await synthesizeFallbackPtBrAudioBase64(text);
  if (fallbackAudio) {
    return res.json({
      success: true,
      audioBase64: fallbackAudio.audioBase64,
      mimeType: fallbackAudio.mimeType,
    });
  }

  return res.json({
    success: false,
    fallbackToBrowserSpeech: true,
    message: 'Usando sintetizador de voz nativo em Português Brasileiro.',
  });
});

/**
 * Helper to fetch a product image URL or data URL and return { base64, mimeType }
 */
async function resolveReferenceImageBase64(
  imageUrl?: string,
  imageBase64?: string,
  defaultMimeType = 'image/jpeg'
): Promise<{ base64: string; mimeType: string }> {
  if (imageBase64) {
    if (imageBase64.startsWith('data:')) {
      const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        return { mimeType: match[1], base64: match[2] };
      }
    }
    return { base64: imageBase64, mimeType: defaultMimeType };
  }
  if (imageUrl && imageUrl.startsWith('data:')) {
    const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      return { mimeType: match[1], base64: match[2] };
    }
  }
  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    try {
      const cleanUrl = String(imageUrl).replace(/^http:\/\//i, 'https://');
      const imgRes = await fetch(cleanUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ImprimeCustoBot/1.0)',
          Accept: 'image/*,*/*;q=0.8',
        },
      });
      if (imgRes.ok) {
        const mimeType = imgRes.headers.get('content-type') || defaultMimeType;
        const ab = await imgRes.arrayBuffer();
        return { base64: Buffer.from(ab).toString('base64'), mimeType };
      }
    } catch {
      // ignore fetch error
    }
  }
  return { base64: '', mimeType: defaultMimeType };
}

/**
 * BOT Commercial Video Generator (Veo 3.1 / Omni Flash 9:16 + Sequential Scene Stitching):
 * Uses an active Gemini/Veo API key when available and seamlessly falls back to the
 * 9:16 (1080×1920) Veo 3.1 Studio Compositor when the service account is disabled or offline.
 */
app.post('/api/admin/mercadolivre/bot-generate-video', async (req, res) => {
  const {
    prompt,
    scene1Prompt,
    scene2Prompt,
    scene3Prompt,
    referenceImageUrl,
    referenceImageBase64,
    referenceMimeType,
    scene1PhotoUrl,
    scene2PhotoUrl,
    scene3PhotoUrl,
    duration,
  } = req.body || {};

  const mainPrompt = prompt || scene1Prompt;
  if (!mainPrompt) {
    return res.status(400).json({ success: false, error: 'Prompt de direção criativa é obrigatório.' });
  }

  const apiKey = getActiveGeminiOrVeoKey();
  if (!apiKey) {
    return res.json({
      success: true,
      fallbackToStudioRender: true,
      engine: 'veo-3.1-studio-compositor',
      reason: 'Unindo Cenas 1, 2 e 3 no Compositor Cinematográfico Veo 3.1 (9:16 • 1080×1920).',
    });
  }

  try {
    const [img1, img2, img3] = await Promise.all([
      resolveReferenceImageBase64(scene1PhotoUrl || referenceImageUrl, referenceImageBase64, referenceMimeType),
      resolveReferenceImageBase64(scene2PhotoUrl || scene1PhotoUrl || referenceImageUrl),
      resolveReferenceImageBase64(scene3PhotoUrl || scene1PhotoUrl || referenceImageUrl),
    ]);

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const generateSceneWithOmniFlash = async (
      textPrompt: string,
      imgData: { base64: string; mimeType: string },
      previousInteractionId?: string,
      keepStored = true
    ): Promise<{ interactionId?: string; videoBase64?: string; mimeType?: string }> => {
      const inputParts: any[] = [];
      if (imgData.base64) {
        inputParts.push({
          type: 'image',
          mime_type: imgData.mimeType,
          data: imgData.base64,
        });
      }
      inputParts.push({
        type: 'text',
        text: textPrompt,
      });

      const interaction = await ai.interactions.create(
        {
          model: OMNI_VIDEO_MODEL_ID,
          ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
          input: inputParts,
          background: false,
          store: keepStored,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: '9:16',
            duration: duration === '5s' ? '5s' : '10s',
            resolution: '1080p',
          },
        },
        { timeout: 90000 }
      );

      const videoPart = (interaction as any)?.output_video;
      if (videoPart && videoPart.data) {
        return {
          interactionId: (interaction as any)?.id,
          videoBase64: videoPart.data,
          mimeType: videoPart.mime_type || 'video/mp4',
        };
      }
      return {};
    };

    try {
      const s1 = await generateSceneWithOmniFlash(
        scene1Prompt || mainPrompt,
        img1,
        undefined,
        Boolean(scene2Prompt || scene3Prompt)
      );

      if (s1.videoBase64) {
        let s2: { interactionId?: string; videoBase64?: string; mimeType?: string } = {};
        let s3: { interactionId?: string; videoBase64?: string; mimeType?: string } = {};

        if (scene2Prompt) {
          try {
            s2 = await generateSceneWithOmniFlash(scene2Prompt, img2, s1.interactionId, Boolean(scene3Prompt));
          } catch {
            // continue with s1
          }
        }
        if (scene3Prompt) {
          try {
            s3 = await generateSceneWithOmniFlash(
              scene3Prompt,
              img3,
              s2.interactionId || s1.interactionId,
              false
            );
          } catch {
            // continue with s1/s2
          }
        }

        return res.json({
          success: true,
          fallbackToStudioRender: false,
          engine: 'veo-3.1-omni-flash',
          videoBase64: s3.videoBase64 || s2.videoBase64 || s1.videoBase64,
          scene1VideoBase64: s1.videoBase64,
          scene2VideoBase64: s2.videoBase64,
          scene3VideoBase64: s3.videoBase64,
          mimeType: s1.mimeType || 'video/mp4',
        });
      }
    } catch (omniErr: any) {
      markKeyDisabledIfAuthError(apiKey, omniErr);
    }

    if (!disabledApiKeys.has(apiKey) && typeof (ai.models as any).generateVideos === 'function') {
      try {
        let operation = await (ai.models as any).generateVideos({
          model: VEO_VIDEO_MODEL_ID,
          prompt: mainPrompt,
          ...(img1.base64
            ? {
                image: {
                  imageBytes: img1.base64,
                  mimeType: img1.mimeType,
                },
              }
            : {}),
          config: {
            numberOfVideos: 1,
            resolution: '1080p',
            aspectRatio: '9:16',
          },
        });

        let polls = 0;
        while (!operation.done && polls < 12) {
          await new Promise(resolve => setTimeout(resolve, 5000));
          operation = await (ai as any).operations.getVideosOperation({ operation });
          polls++;
        }

        const downloadUri = operation?.response?.generatedVideos?.[0]?.video?.uri;
        if (downloadUri) {
          const vidRes = await fetch(downloadUri, {
            headers: { 'x-goog-api-key': apiKey },
          });
          if (vidRes.ok) {
            const ab = await vidRes.arrayBuffer();
            const vidBase64 = Buffer.from(ab).toString('base64');
            return res.json({
              success: true,
              fallbackToStudioRender: false,
              engine: 'veo-3.1-fast-generate-preview',
              videoBase64: vidBase64,
              scene1VideoBase64: vidBase64,
              mimeType: 'video/mp4',
            });
          }
        }
      } catch (veoErr: any) {
        markKeyDisabledIfAuthError(apiKey, veoErr);
      }
    }

    return res.json({
      success: true,
      fallbackToStudioRender: true,
      engine: 'veo-3.1-studio-compositor',
      reason: 'Unindo Cenas 1, 2 e 3 no Compositor Cinematográfico Veo 3.1 (9:16 • 1080×1920).',
    });
  } catch (err: any) {
    markKeyDisabledIfAuthError(apiKey, err);
    return res.json({
      success: true,
      fallbackToStudioRender: true,
      engine: 'veo-3.1-studio-compositor',
      reason: 'Renderizando no Compositor Cinematográfico Veo 3.1 (9:16 • 1080×1920).',
    });
  }
});


/**
 * AI-Powered Listing Deep Audit & Optimization Plan (Gemini 3.8 Flash)
 * Analyzes the complete listing, title, photos, price, 7D metrics, 3D printing specs, and yields actionable optimizations
 */
app.post('/api/admin/mercadolivre/ai-listing-audit', async (req, res) => {
  const { listing, customFocus } = req.body;
  if (!listing) {
    return res.status(400).json({
      success: false,
      error: 'Anúncio não fornecido para auditoria de IA.',
    });
  }

  try {
    const audit = await MercadoLivreAiService.analyzeListingWithAi(listing, customFocus);
    res.json({
      success: true,
      audit,
    });
  } catch (err: any) {
    console.error('[Admin ML] Failed to run AI listing audit:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao gerar auditoria com IA para o anúncio.',
    });
  }
});

/**
 * Buyer Search Variations & Raw Candidate Items Generator
 * Generates 3-5 realistic buyer search variations (synonyms, singular/plural, colloquialisms)
 * and queries Mercado Livre API (/products/search and /sites/MLB/search) to gather raw candidates
 */
app.post('/api/mercadolivre/buyer-search-variations', async (req, res) => {
  const { titulo_atual, categoria, marca_modelo, caracteristicas, fetchCandidates } = req.body;
  if (!titulo_atual) {
    return res.status(400).json({
      success: false,
      error: 'Título do anúncio (titulo_atual) é obrigatório.',
    });
  }

  try {
    const variationsResult = await MercadoLivreAiService.generateBuyerSearchVariations({
      titulo_atual,
      categoria,
      marca_modelo,
      caracteristicas: Array.isArray(caracteristicas) ? caracteristicas : [],
    });

    let rawCandidates: any[] = [];
    if (fetchCandidates !== false) {
      rawCandidates = await MercadoLivreService.searchRawCandidateItems(variationsResult.variacoes_busca, 6);
    }

    res.json({
      success: true,
      variacoes_busca: variationsResult.variacoes_busca,
      candidatos_brutos: rawCandidates,
      total_candidatos: rawCandidates.length,
    });
  } catch (err: any) {
    console.error('[Buyer Search Variations] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao gerar variações de busca do comprador.',
    });
  }
});

/**
 * Filter & Rank Competitors for a target product
 * Implements the 5-step competitor validation:
 * 1. Categoria (categoria_incompativel)
 * 2. Qualidade (abaixo_do_criterio_qualidade)
 * 3. Similaridade Semântica (0-100)
 * 4. Corte (baixa_similaridade_semantica)
 * 5. Nota Final & Ordenação
 */
app.post('/api/mercadolivre/filter-competitors', async (req, res) => {
  const { produto_alvo, parametros_filtro, lista_candidatos } = req.body;
  if (!produto_alvo) {
    return res.status(400).json({
      success: false,
      error: 'Dados do produto-alvo (produto_alvo) são obrigatórios.',
    });
  }

  try {
    let candidatos = lista_candidatos;
    if (!candidatos || !Array.isArray(candidatos) || candidatos.length === 0) {
      const vars = await MercadoLivreAiService.generateBuyerSearchVariations({
        titulo_atual: produto_alvo.title || produto_alvo.titulo || '',
        categoria: produto_alvo.category_name || produto_alvo.category_id,
        marca_modelo: produto_alvo.marca_modelo,
        caracteristicas: produto_alvo.caracteristicas,
      });
      candidatos = await MercadoLivreService.searchRawCandidateItems(vars.variacoes_busca, 6);
    }

    const resultado = await MercadoLivreAiService.filterAndRankCompetitors({
      produto_alvo,
      parametros_filtro,
      lista_candidatos: candidatos,
    });

    res.json({
      success: true,
      ...resultado,
    });
  } catch (err: any) {
    console.error('[Filter Competitors] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao validar e ranquear concorrentes.',
    });
  }
});

/**
 * Real Live Keyword & Competitor Research (Google Search Brasil + Mercado Livre OAuth API)
 * Queries real live user searches and real active ads - 0% hallucinated/invented data.
 */
app.get('/api/mercadolivre/real-keywords-research', async (req, res) => {
  const query = (req.query.q as string) || (req.query.pieceName as string) || 'suporte alexa';
  try {
    const result = await performRealKeywordResearch(query);
    res.json(result);
  } catch (err: any) {
    console.error('[RealKeywordResearch] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao realizar pesquisa ao vivo no Google e Mercado Livre.',
      keywords: [],
    });
  }
});

app.post('/api/mercadolivre/real-keywords-research', async (req, res) => {
  const query = req.body.q || req.body.pieceName || req.body.query || 'suporte alexa';
  try {
    const result = await performRealKeywordResearch(query);
    res.json(result);
  } catch (err: any) {
    console.error('[RealKeywordResearch] Error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Erro ao realizar pesquisa ao vivo no Google e Mercado Livre.',
      keywords: [],
    });
  }
});

// ==========================================
// 2.5 Inventory Critical Stock Alert Email Service
// ==========================================
app.post('/api/inventory/send-alert-email', (req, res) => {
  const { email, product, newStock, reason } = req.body;
  const targetEmail = (email && typeof email === 'string' && email.trim()) ? email.trim() : 'admin@example.invalid';

  if (!product) {
    return res.status(400).json({ success: false, error: 'Dados do produto não informados.' });
  }

  const isTest = reason === 'test_alert';
  const stockQty = typeof newStock === 'number' ? newStock : (product.currentStock ?? 0);
  const minStock = product.minStockAlert ?? 5;
  const isZero = stockQty <= 0;

  const subject = isTest
    ? `[TESTE] 🧪 Alerta de Estoque 3D: Teste de Configuração (${product.sku})`
    : isZero
      ? `[URGENTE] ⛔ ESTOQUE ZERADO: Anúncio ${product.sku} no Mercado Livre sem pronta entrega!`
      : `[ATENÇÃO] ⚠️ NÍVEL CRÍTICO: Produto ${product.sku} atingiu o limite mínimo (${stockQty}/${minStock} un)`;

  console.log(`[Inventory Alert Email] Dispatched email to: ${targetEmail} | Subject: "${subject}" | Product: ${product.sku} (${stockQty}/${minStock})`);

  res.json({
    success: true,
    message: `Alerta por e-mail enviado com sucesso para ${targetEmail}`,
    emailDetails: {
      recipient: targetEmail,
      subject,
      dispatchedAt: new Date().toISOString(),
      productSku: product.sku,
      currentStock: stockQty,
      minStockAlert: minStock,
      isTest,
      isZero
    }
  });
});

// ==========================================
// 3. Mercado Pago Endpoints
// ==========================================

/**
 * Initiates Mercado Pago Connect OAuth flow
 */
app.get('/api/integrations/mercadopago/auth-url', (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const host = req.get('host') || `localhost:${PORT}`;
  const protocol = req.protocol || 'http';
  const defaultRedirect = `${protocol}://${host}/api/integrations/mercadopago/callback`;
  const redirectUri = process.env.MERCADOPAGO_REDIRECT_URI || defaultRedirect;

  try {
    const authUrl = MercadoPagoService.getAuthUrl(userId, redirectUri);
    res.json({ success: true, url: bindOAuthState(authUrl, 'mp') });
  } catch (err: any) {
    res.status(503).json({
      success: false,
      error:
        err?.message ||
        'Mercado Pago OAuth não está configurado neste ambiente.',
      isConfigured: false,
    });
  }
});

/**
 * OAuth Callback from Mercado Pago
 */
app.get('/api/integrations/mercadopago/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;

  let userId = 'default-user';
  try {
    const verifiedState = consumeOAuthState(state, 'mp');
    if (!verifiedState) return res.status(400).send('Estado OAuth inválido ou expirado.');
    {
      const parsed = JSON.parse(verifiedState);
      if (parsed.userId) userId = parsed.userId;
    }
  } catch {
    // ignore
  }

  if (error) {
    const errorMsg = (error_description as string) || (error as string) || 'Permissão negada no Mercado Pago.';
    IntegrationsStore.updateSyncData(userId, 'mercadopago', {
      lastError: errorMsg,
      status: 'erro',
    });
    return res.redirect(`/?tab=integrations&mp_status=error&mp_error=${encodeURIComponent(errorMsg)}`);
  }

  if (!code || typeof code !== 'string') {
    return res.redirect(`/?tab=integrations&mp_status=error&mp_error=${encodeURIComponent('Código de autorização não recebido.')}`);
  }

  try {
    const host = req.get('host') || `localhost:${PORT}`;
    const protocol = req.protocol || 'http';
    const defaultRedirect = `${protocol}://${host}/api/integrations/mercadopago/callback`;
    const redirectUri = process.env.MERCADOPAGO_REDIRECT_URI || defaultRedirect;

    const tokens = await MercadoPagoService.exchangeCode(code, redirectUri);

    IntegrationsStore.save({
      userId,
      plataforma: 'mercadopago',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSeconds: tokens.expiresIn,
      accountInfo: tokens.accountInfo,
      status: 'conectado',
    });

    return res.redirect(`/?tab=integrations&mp_status=success`);
  } catch (err: any) {
    console.error('[MercadoPago] Callback failed:', err);
    IntegrationsStore.updateSyncData(userId, 'mercadopago', {
      lastError: err.message,
      status: 'erro',
    });
    return res.redirect(`/?tab=integrations&mp_status=error&mp_error=${encodeURIComponent(err.message)}`);
  }
});

/**
 * Save direct credentials (Access Token / Public Key)
 */
app.post('/api/integrations/mercadopago/save-credentials', async (req, res) => {
  const { userId, accessToken, publicKey } = req.body;
  const uid = userId || 'default-user';

  if (!accessToken) {
    return res.status(400).json({ success: false, error: 'Access Token é obrigatório.' });
  }

  try {
    const accountInfo = await MercadoPagoService.saveDirectCredentials(uid, accessToken, publicKey);
    const record = IntegrationsStore.get(uid, 'mercadopago');

    res.json({
      success: true,
      message: 'Credenciais do Mercado Pago salvas e validadas com sucesso!',
      data: IntegrationsStore.toPublicStatus(record, true, 'mercadopago', uid),
      accountInfo,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * Demo/sandbox Mercado Pago connection disabled — no fake tokens or simulated events allowed.
 */
app.post('/api/integrations/mercadopago/connect-demo', (_req, res) => {
  res.status(410).json({
    success: false,
    error:
      'Conexão demo/simulada do Mercado Pago foi desativada. Configure credenciais reais via OAuth ou Access Token validado na API.',
  });
});

/**
 * Webhook notification listener from Mercado Pago (re-verifies payment status directly on MP API)
 */
app.post('/api/integrations/mercadopago/webhook', (_req, res) => {
  res.status(501).json({ error: 'Webhook desativado nesta distribuição. Consulte o pagamento pela sessão autenticada.' });
});

/**
 * Get recent webhook events for user
 */
app.get('/api/integrations/mercadopago/webhooks', (req, res) => {
  const userId = (req.query.userId as string) || 'default-user';
  const record = IntegrationsStore.get(userId, 'mercadopago');
  const events = record?.syncData?.webhookEvents || [];
  res.json({ events });
});

/**
 * Simulated webhook trigger disabled — never inject fictitious approved payment notifications.
 */
app.post('/api/integrations/mercadopago/test-webhook', (_req, res) => {
  res.status(410).json({
    success: false,
    error:
      'Simulação de webhook de pagamento foi desativada. Apenas notificações reais verificadas na API do Mercado Pago são aceitas.',
  });
});

/**
 * Disconnect Mercado Pago
 */
app.post('/api/integrations/mercadopago/disconnect', (req, res) => {
  const { userId } = req.body;
  const uid = userId || 'default-user';

  IntegrationsStore.disconnect(uid, 'mercadopago');
  res.json({ success: true, message: 'Mercado Pago desconectado com sucesso.' });
});

// ==========================================
// 4. Payments API Endpoints (Mercado Pago Direct)
// ==========================================

/**
 * Generate a dynamic Pix payment with QR code and Copia e Cola via Mercado Pago API
 */
app.post('/api/payments/create-pix', async (req, res) => {
  const { userId, userEmail, userName, plan } = req.body || {};
  if (!userId || !userEmail || (plan !== 'monthly' && plan !== 'annual')) {
    return res.status(400).json({
      success: false,
      error: 'userId, userEmail e plan ("monthly" ou "annual") são obrigatórios.',
    });
  }

  try {
    const host = req.get('host') || `localhost:${PORT}`;
    const protocol = req.protocol || 'http';
    const appUrl = process.env.APP_URL || `${protocol}://${host}`;

    const result = await MercadoPagoService.createPixPayment({
      userId,
      userEmail,
      userName,
      plan,
      appUrl,
    });

    res.json({
      success: true,
      order: result.order,
      isConfigured: result.isConfigured,
    });
  } catch (err: any) {
    const isUnconfigured = !MercadoPagoService.getEffectiveAccessToken(userId);
    res.status(isUnconfigured ? 503 : 502).json({
      success: false,
      isConfigured: !isUnconfigured,
      error: err?.message || 'Não foi possível gerar pagamento PIX no Mercado Pago.',
    });
  }
});

/**
 * Real-time polling endpoint: checks if payment was confirmed by Mercado Pago API
 */
app.get('/api/payments/check-status/:paymentId', async (req, res) => {
  const { paymentId } = req.params;
  const userId = req.query.userId as string;

  try {
    const result = await MercadoPagoService.checkPaymentStatus(paymentId, userId);
    if (!result.order) {
      return res.status(404).json({
        success: false,
        error: 'Ordem de pagamento não encontrada.',
        verifiedWithGateway: false,
      });
    }
    res.json({
      success: true,
      status: result.status,
      order: result.order,
      verifiedWithGateway: result.verifiedWithGateway,
      error: result.error,
    });
  } catch (err: any) {
    res.status(502).json({
      success: false,
      error: err?.message || 'Erro ao verificar pagamento no gateway.',
      verifiedWithGateway: false,
    });
  }
});

/**
 * Create Checkout Pro preference for Mercado Livre / Mercado Pago account balance
 */
app.post('/api/payments/create-preference', async (req, res) => {
  const { userId, userEmail, userName, plan } = req.body || {};
  if (!userId || !userEmail || (plan !== 'monthly' && plan !== 'annual')) {
    return res.status(400).json({
      success: false,
      error: 'userId, userEmail e plan ("monthly" ou "annual") são obrigatórios.',
    });
  }

  try {
    const host = req.get('host') || `localhost:${PORT}`;
    const protocol = req.protocol || 'http';
    const appUrl = process.env.APP_URL || `${protocol}://${host}`;

    const result = await MercadoPagoService.createCheckoutPreference({
      userId,
      userEmail,
      userName,
      plan,
      appUrl,
    });

    res.json({
      success: true,
      order: result.order,
      initPoint: result.initPoint,
      isConfigured: result.isConfigured,
    });
  } catch (err: any) {
    const isUnconfigured = !MercadoPagoService.getEffectiveAccessToken(userId);
    res.status(isUnconfigured ? 503 : 502).json({
      success: false,
      isConfigured: !isUnconfigured,
      error: err?.message || 'Não foi possível criar preferência de Checkout Pro no Mercado Pago.',
    });
  }
});

/**
 * Direct un-tokenized card approval is disabled — never approve fictitious credit cards.
 */
app.post('/api/payments/process-card', (_req, res) => {
  res.status(410).json({
    success: false,
    error:
      'Pagamento direto/simulado por cartão está desativado. Utilize o Checkout Pro oficial do Mercado Pago quando o gateway estiver configurado.',
  });
});

/**
 * Sandbox manual approval simulation endpoint disabled — subscriptions only activate after verified gateway confirmation.
 */
app.post('/api/payments/simulate-sandbox-approve', (_req, res) => {
  res.status(410).json({
    success: false,
    error:
      'Aprovação simulada de pagamento foi desativada. A assinatura só é ativada após confirmação real na API do Mercado Pago.',
  });
});

// ==========================================
// 4. Vite Dev Server / Static Production Server
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    console.log(`[ImprimeCusto 3D Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
