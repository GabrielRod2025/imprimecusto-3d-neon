import crypto from 'node:crypto';
import { IntegrationsStore } from './integrationsStore.js';
import { PaymentsStore, PaymentOrder } from './paymentsStore.js';
import { MercadoPagoWebhookEvent } from '../src/types.js';

const MP_AUTH_ENDPOINT = 'https://auth.mercadopago.com.br/authorization';
const MP_TOKEN_ENDPOINT = 'https://api.mercadopago.com/oauth/token';
const MP_API_BASE = 'https://api.mercadolibre.com';
const MP_PAYMENTS_API_BASE = 'https://api.mercadopago.com';

const SIMULATED_TOKEN_PREFIXES = ['TEST-mp-', 'SIMULATED_', 'sim_mp_', 'card_mp_'];

function isPlaceholderOrSimulatedValue(value?: string): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (
    trimmed.startsWith('MY_') ||
    trimmed.includes('PLACEHOLDER') ||
    SIMULATED_TOKEN_PREFIXES.some(prefix => trimmed.startsWith(prefix))
  ) {
    return true;
  }
  return false;
}

function getPlanAmount(plan: 'monthly' | 'annual'): number {
  return plan === 'annual' ? 166.8 : 19.9;
}

export class MercadoPagoService {
  /**
   * Checks if Mercado Pago OAuth app credentials are configured in environment
   */
  public static isOAuthConfigured(): boolean {
    const clientId = process.env.MERCADOPAGO_CLIENT_ID;
    const clientSecret = process.env.MERCADOPAGO_CLIENT_SECRET;
    return !isPlaceholderOrSimulatedValue(clientId) && !isPlaceholderOrSimulatedValue(clientSecret);
  }

  /**
   * Checks if Mercado Pago OAuth OR direct environment Access Token is configured
   */
  public static isConfigured(): boolean {
    return this.isOAuthConfigured() || !isPlaceholderOrSimulatedValue(process.env.MERCADOPAGO_ACCESS_TOKEN);
  }

  /**
   * Generates official Mercado Pago OAuth authorization URL.
   * Never generates simulated/fake OAuth redirect URLs when credentials are absent.
   */
  public static getAuthUrl(userId: string, redirectUri: string): string {
    const clientId = process.env.MERCADOPAGO_CLIENT_ID?.trim();
    const clientSecret = process.env.MERCADOPAGO_CLIENT_SECRET?.trim();

    if (isPlaceholderOrSimulatedValue(clientId) || isPlaceholderOrSimulatedValue(clientSecret)) {
      throw new Error(
        'Mercado Pago OAuth não está configurado neste ambiente. Defina MERCADOPAGO_CLIENT_ID e MERCADOPAGO_CLIENT_SECRET válidos antes de conectar.'
      );
    }

    const state = JSON.stringify({
      userId,
      nonce: crypto.randomBytes(8).toString('hex'),
      ts: Date.now(),
    });

    const params = new URLSearchParams({
      client_id: clientId!,
      response_type: 'code',
      platform_id: 'mp',
      redirect_uri: redirectUri,
      state,
    });

    return `${MP_AUTH_ENDPOINT}?${params.toString()}`;
  }

  /**
   * Exchanges OAuth authorization code for real Mercado Pago tokens.
   * Rejects simulated codes and fails cleanly when OAuth credentials are missing.
   */
  public static async exchangeCode(
    code: string,
    redirectUri: string
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    publicKey?: string;
    accountInfo: any;
  }> {
    if (!code || isPlaceholderOrSimulatedValue(code)) {
      throw new Error('Código de autorização OAuth do Mercado Pago inválido ou simulado.');
    }

    if (!this.isOAuthConfigured()) {
      throw new Error(
        'Mercado Pago OAuth não está configurado (MERCADOPAGO_CLIENT_ID / MERCADOPAGO_CLIENT_SECRET ausentes).'
      );
    }

    const res = await fetch(MP_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_secret: process.env.MERCADOPAGO_CLIENT_SECRET!.trim(),
        client_id: process.env.MERCADOPAGO_CLIENT_ID!.trim(),
        grant_type: 'authorization_code',
        code: code.trim(),
        redirect_uri: redirectUri,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.message || errData.error_description || `Falha ao autenticar no Mercado Pago (HTTP ${res.status}).`
      );
    }

    const tokenData = await res.json();
    if (!tokenData.access_token || isPlaceholderOrSimulatedValue(tokenData.access_token)) {
      throw new Error('Resposta inválida da API do Mercado Pago: access_token ausente.');
    }

    const meRes = await fetch(`${MP_PAYMENTS_API_BASE}/users/me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!meRes.ok) {
      throw new Error(
        `Token obtido, mas não foi possível validar a conta na API do Mercado Pago (HTTP ${meRes.status}).`
      );
    }

    const u = await meRes.json();
    const accountInfo = {
      id: u.id || tokenData.user_id,
      nickname: u.nickname || u.first_name || 'Conta Mercado Pago',
      email: u.email,
      publicKey: tokenData.public_key,
      isSandbox: tokenData.live_mode === false,
      siteId: u.site_id || 'MLB',
    };

    return {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || '',
      expiresIn: tokenData.expires_in || 15552000,
      publicKey: tokenData.public_key,
      accountInfo,
    };
  }

  /**
   * Refreshes an expired Mercado Pago OAuth token using the real API.
   */
  public static async refreshToken(currentRefreshToken: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  }> {
    if (!currentRefreshToken || isPlaceholderOrSimulatedValue(currentRefreshToken)) {
      throw new Error('Refresh token do Mercado Pago ausente ou inválido.');
    }

    if (!this.isOAuthConfigured()) {
      throw new Error(
        'Não é possível renovar token OAuth: MERCADOPAGO_CLIENT_ID / MERCADOPAGO_CLIENT_SECRET não configurados.'
      );
    }

    const res = await fetch(MP_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_secret: process.env.MERCADOPAGO_CLIENT_SECRET!.trim(),
        client_id: process.env.MERCADOPAGO_CLIENT_ID!.trim(),
        grant_type: 'refresh_token',
        refresh_token: currentRefreshToken.trim(),
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Falha ao renovar token do Mercado Pago (HTTP ${res.status}).`);
    }

    const data = await res.json();
    if (!data.access_token) {
      throw new Error('API do Mercado Pago não retornou novo access_token.');
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || currentRefreshToken,
      expiresIn: data.expires_in || 15552000,
    };
  }

  /**
   * Validates and saves direct Access Token + Public Key credentials against the real Mercado Pago API.
   * Never persists unvalidated or rejected tokens.
   */
  public static async saveDirectCredentials(
    userId: string,
    accessToken: string,
    publicKey?: string
  ): Promise<{ accountInfo: any }> {
    const cleanToken = (accessToken || '').trim().replace(/^Bearer\s+/i, '');
    if (!cleanToken || isPlaceholderOrSimulatedValue(cleanToken)) {
      throw new Error('Access Token do Mercado Pago inválido.');
    }

    let meRes: Response;
    try {
      meRes = await fetch(`${MP_PAYMENTS_API_BASE}/users/me`, {
        headers: { Authorization: `Bearer ${cleanToken}` },
      });
    } catch {
      throw new Error(
        'Não foi possível contatar a API do Mercado Pago para validar o Access Token. Verifique a conectividade e tente novamente.'
      );
    }

    if (!meRes.ok) {
      const errData = await meRes.json().catch(() => ({}));
      throw new Error(
        errData.message || `Access Token rejeitado pela API do Mercado Pago (HTTP ${meRes.status}).`
      );
    }

    const u = await meRes.json();
    const isSandbox = cleanToken.startsWith('TEST-');
    const accountInfo = {
      id: u.id,
      nickname: u.nickname || u.first_name || 'Conta Mercado Pago',
      email: u.email || '',
      publicKey: publicKey?.trim() || undefined,
      isSandbox,
      siteId: u.site_id || 'MLB',
    };

    IntegrationsStore.save({
      userId,
      plataforma: 'mercadopago',
      accessToken: cleanToken,
      accountInfo,
      status: 'conectado',
    });

    return { accountInfo };
  }

  /**
   * Processes incoming Mercado Pago Webhook notifications.
   * Never trusts unverified webhook body status directly: queries the real Mercado Pago API
   * with the configured access token before approving any payment order.
   */
  public static async processWebhookNotification(
    payload: any,
    query: any,
    userId?: string
  ): Promise<{ event: MercadoPagoWebhookEvent; verifiedWithGateway: boolean }> {
    const action = String(payload?.action || payload?.type || query?.topic || 'payment.updated');
    const dataId = String(payload?.data?.id || query?.['data.id'] || query?.id || '');

    let verifiedStatus: MercadoPagoWebhookEvent['status'] = 'received';
    let verifiedWithGateway = false;
    let amount: number | undefined;
    let payerEmail: string | undefined;

    const effectiveToken = this.getEffectiveAccessToken(userId);
    if (dataId && effectiveToken) {
      try {
        const mpRes = await fetch(
          `${MP_PAYMENTS_API_BASE}/v1/payments/${encodeURIComponent(dataId)}`,
          {
            headers: { Authorization: `Bearer ${effectiveToken}` },
          }
        );
        if (mpRes.ok) {
          const mpData = await mpRes.json();
          verifiedWithGateway = true;
          const rawStatus = String(mpData.status || 'pending');
          if (
            rawStatus === 'approved' ||
            rawStatus === 'pending' ||
            rawStatus === 'rejected' ||
            rawStatus === 'refunded'
          ) {
            verifiedStatus = rawStatus;
          }
          amount = typeof mpData.transaction_amount === 'number' ? mpData.transaction_amount : undefined;
          payerEmail = mpData.payer?.email || undefined;

          const targetOrderId = mpData.external_reference || dataId;
          if (rawStatus === 'approved') {
            PaymentsStore.updateStatus(targetOrderId, 'approved', {
              approvedAt: new Date().toISOString(),
              mercadoPagoPaymentId: String(mpData.id || dataId),
            });
          } else if (rawStatus === 'rejected' || rawStatus === 'cancelled' || rawStatus === 'refunded') {
            PaymentsStore.updateStatus(targetOrderId, rawStatus as PaymentOrder['status'], {
              mercadoPagoPaymentId: String(mpData.id || dataId),
            });
          }
        }
      } catch {
        verifiedWithGateway = false;
      }
    }

    const event: MercadoPagoWebhookEvent = {
      id: `wh-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      receivedAt: new Date().toISOString(),
      action,
      type: String(payload?.type || query?.topic || 'payment'),
      dataId: dataId || 'unknown',
      status: verifiedWithGateway ? verifiedStatus : 'received',
      amount,
      payerEmail,
    };

    if (userId) {
      IntegrationsStore.addWebhookEvent(userId, event);
    }

    return { event, verifiedWithGateway };
  }

  /**
   * Resolves the real Mercado Pago Access Token from the authenticated user's integration
   * or the global environment variable MERCADOPAGO_ACCESS_TOKEN.
   * Never leaks credentials across different users and never accepts simulated tokens.
   */
  public static getEffectiveAccessToken(userId?: string): string | null {
    if (userId && userId.trim()) {
      const userTokens = IntegrationsStore.getDecryptedTokens(userId.trim(), 'mercadopago');
      if (userTokens.accessToken && !isPlaceholderOrSimulatedValue(userTokens.accessToken)) {
        return userTokens.accessToken.trim();
      }
    }

    const envToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
    if (envToken && !isPlaceholderOrSimulatedValue(envToken)) {
      return envToken;
    }

    return null;
  }

  /**
   * Generates a real PIX payment via Mercado Pago Payments API (/v1/payments).
   * Fails with a clear error when credentials are missing or when the API rejects/fails —
   * NEVER generates fake QR codes, fake EMV strings, or fake orders.
   */
  public static async createPixPayment(params: {
    userId: string;
    userEmail: string;
    userName?: string;
    plan: 'monthly' | 'annual';
    appUrl?: string;
  }): Promise<{ order: PaymentOrder; isConfigured: boolean }> {
    const accessToken = this.getEffectiveAccessToken(params.userId);
    if (!accessToken) {
      throw new Error(
        'Gateway Mercado Pago não configurado neste ambiente. Configure MERCADOPAGO_ACCESS_TOKEN ou conecte sua conta Mercado Pago antes de gerar cobranças PIX.'
      );
    }

    const amount = getPlanAmount(params.plan);
    const orderId = `ord_pix_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const description =
      params.plan === 'annual'
        ? 'ImprimeCusto 3D PRO - Assinatura Anual (12 meses)'
        : 'ImprimeCusto 3D PRO - Assinatura Mensal (30 dias)';

    const firstName = (params.userName || 'Cliente').split(' ')[0] || 'Cliente';
    const lastName = (params.userName || 'ImprimeCusto').split(' ').slice(1).join(' ') || '3D';
    const idempotencyKey = crypto.randomUUID();
    const webhookUrl = params.appUrl
      ? `${params.appUrl.replace(/\/$/, '')}/api/integrations/mercadopago/webhook`
      : '';
    const isHttpsWebhook =
      webhookUrl.startsWith('https://') && !webhookUrl.includes('localhost');

    let mpRes: Response;
    try {
      mpRes = await fetch(`${MP_PAYMENTS_API_BASE}/v1/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          transaction_amount: Number(amount.toFixed(2)),
          description,
          payment_method_id: 'pix',
          payer: {
            email: params.userEmail || 'cliente@example.invalid',
            first_name: firstName,
            last_name: lastName,
          },
          external_reference: orderId,
          ...(isHttpsWebhook ? { notification_url: webhookUrl } : {}),
        }),
      });
    } catch {
      throw new Error(
        'Erro de comunicação com a API do Mercado Pago ao gerar cobrança PIX. Nenhum pedido foi criado.'
      );
    }

    if (!mpRes.ok) {
      const errData = await mpRes.json().catch(() => ({}));
      const detail = errData?.message || errData?.cause?.[0]?.description || `HTTP ${mpRes.status}`;
      throw new Error(`A API do Mercado Pago recusou a criação do PIX: ${detail}`);
    }

    const mpData = await mpRes.json();
    const txData = mpData.point_of_interaction?.transaction_data;
    const qrCode = txData?.qr_code;
    const qrBase64Raw = txData?.qr_code_base64;

    if (!mpData.id || !qrCode) {
      throw new Error(
        'A API do Mercado Pago não retornou código PIX válido. Nenhum QR Code ou pedido foi gerado.'
      );
    }

    const qrCodeBase64 = qrBase64Raw
      ? qrBase64Raw.startsWith('data:image')
        ? qrBase64Raw
        : `data:image/png;base64,${qrBase64Raw}`
      : undefined;

    const order = PaymentsStore.createOrder({
      id: orderId,
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      plan: params.plan,
      amount,
      status: mpData.status === 'approved' ? 'approved' : 'pending',
      paymentMethod: 'pix',
      mercadoPagoPaymentId: String(mpData.id),
      qrCode,
      qrCodeBase64,
      ticketUrl: txData?.ticket_url,
      isSandbox: accessToken.startsWith('TEST-'),
    });

    return { order, isConfigured: true };
  }

  /**
   * Checks real payment status against Mercado Pago API.
   * Never marks an order approved without gateway verification.
   */
  public static async checkPaymentStatus(
    orderId: string,
    userId?: string
  ): Promise<{
    order: PaymentOrder | null;
    status: string;
    verifiedWithGateway: boolean;
    error?: string;
  }> {
    const order = PaymentsStore.getById(orderId);
    if (!order || !userId || order.userId !== userId) {
      return { order: null, status: 'not_found', verifiedWithGateway: false };
    }

    if (!order.mercadoPagoPaymentId || isPlaceholderOrSimulatedValue(order.mercadoPagoPaymentId)) {
      return {
        order,
        status: order.status,
        verifiedWithGateway: false,
        error: 'Pedido sem ID de pagamento real do Mercado Pago.',
      };
    }

    const accessToken = this.getEffectiveAccessToken(userId || order.userId);
    if (!accessToken) {
      return {
        order,
        status: order.status,
        verifiedWithGateway: false,
        error: 'Gateway Mercado Pago não configurado para consultar o status real deste pagamento.',
      };
    }

    try {
      const mpRes = await fetch(
        `${MP_PAYMENTS_API_BASE}/v1/payments/${encodeURIComponent(order.mercadoPagoPaymentId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      if (!mpRes.ok) {
        return {
          order,
          status: order.status,
          verifiedWithGateway: false,
          error: `Falha ao consultar pagamento na API do Mercado Pago (HTTP ${mpRes.status}).`,
        };
      }

      const mpData = await mpRes.json();
      const mpStatus = String(mpData.status || 'pending');

      if (mpStatus === 'approved' && order.status !== 'approved') {
        const updated = PaymentsStore.updateStatus(order.id, 'approved', {
          approvedAt: new Date().toISOString(),
        });
        return { order: updated, status: 'approved', verifiedWithGateway: true };
      }
      if (mpStatus === 'rejected' || mpStatus === 'cancelled' || mpStatus === 'refunded') {
        const updated = PaymentsStore.updateStatus(order.id, mpStatus as PaymentOrder['status']);
        return { order: updated, status: mpStatus, verifiedWithGateway: true };
      }

      return { order, status: mpStatus, verifiedWithGateway: true };
    } catch {
      return {
        order,
        status: order.status,
        verifiedWithGateway: false,
        error: 'Erro de rede ao consultar status real no Mercado Pago.',
      };
    }
  }

  /**
   * Creates a real Mercado Pago Checkout Pro Preference (/checkout/preferences).
   * Fails clearly when credentials are missing or when the API fails —
   * NEVER returns a fake redirect URL or fake order.
   */
  public static async createCheckoutPreference(params: {
    userId: string;
    userEmail: string;
    userName?: string;
    plan: 'monthly' | 'annual';
    appUrl: string;
  }): Promise<{ order: PaymentOrder; initPoint: string; isConfigured: boolean }> {
    const accessToken = this.getEffectiveAccessToken(params.userId);
    if (!accessToken) {
      throw new Error(
        'Gateway Mercado Pago não configurado neste ambiente. Configure MERCADOPAGO_ACCESS_TOKEN ou conecte sua conta Mercado Pago antes de abrir o Checkout Pro.'
      );
    }

    const amount = getPlanAmount(params.plan);
    const orderId = `ord_pref_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const title =
      params.plan === 'annual'
        ? 'ImprimeCusto 3D PRO - Plano Anual'
        : 'ImprimeCusto 3D PRO - Plano Mensal';

    const cleanAppUrl = params.appUrl.replace(/\/$/, '');
    const backUrls = {
      success: `${cleanAppUrl}/?mp_payment_status=approved&order_id=${orderId}`,
      failure: `${cleanAppUrl}/?mp_payment_status=failure&order_id=${orderId}`,
      pending: `${cleanAppUrl}/?mp_payment_status=pending&order_id=${orderId}`,
    };

    const isHttpsAppUrl = cleanAppUrl.startsWith('https://') && !cleanAppUrl.includes('localhost');

    let mpRes: Response;
    try {
      mpRes = await fetch(`${MP_PAYMENTS_API_BASE}/checkout/preferences`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: [
            {
              id: `imprimecusto_pro_${params.plan}`,
              title,
              quantity: 1,
              currency_id: 'BRL',
              unit_price: Number(amount.toFixed(2)),
            },
          ],
          payer: {
            email: params.userEmail || 'cliente@example.invalid',
          },
          back_urls: backUrls,
          ...(isHttpsAppUrl
            ? {
                auto_return: 'approved',
                notification_url: `${cleanAppUrl}/api/integrations/mercadopago/webhook`,
              }
            : {}),
          external_reference: orderId,
        }),
      });
    } catch {
      throw new Error(
        'Erro de comunicação com a API do Mercado Pago ao criar Checkout Pro. Nenhum pedido foi gerado.'
      );
    }

    if (!mpRes.ok) {
      const errData = await mpRes.json().catch(() => ({}));
      const detail = errData?.message || `HTTP ${mpRes.status}`;
      throw new Error(`A API do Mercado Pago recusou a criação do Checkout Pro: ${detail}`);
    }

    const prefData = await mpRes.json();
    const isSandbox = accessToken.startsWith('TEST-');
    const initPoint = isSandbox
      ? prefData.sandbox_init_point || prefData.init_point
      : prefData.init_point;

    if (!prefData.id || !initPoint) {
      throw new Error('A API do Mercado Pago não retornou URL válida de Checkout Pro.');
    }

    const order = PaymentsStore.createOrder({
      id: orderId,
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      plan: params.plan,
      amount,
      status: 'pending',
      paymentMethod: 'mercadopago_checkout_pro',
      mercadoPagoPreferenceId: String(prefData.id),
      initPoint,
      isSandbox,
    });

    return { order, initPoint, isConfigured: true };
  }

  /**
   * Direct un-tokenized credit card processing is intentionally rejected so no fake approval
   * or insecure card handling ever occurs. Card payments must go through official Checkout Pro.
   */
  public static async processCardPayment(): Promise<never> {
    throw new Error(
      'Aprovação direta/simulada de cartão foi desativada por segurança. Utilize o Mercado Pago Checkout Pro oficial quando o gateway estiver configurado.'
    );
  }
}

void MP_API_BASE;
