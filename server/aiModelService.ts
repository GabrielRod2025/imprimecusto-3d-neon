import { GoogleGenAI } from '@google/genai';

export interface AiModelCatalogEntry {
  id: string;
  displayName: string;
  description: string;
  source: 'provider_api' | 'verified_catalog';
  isNeon: boolean;
  supportsGenerateContent: boolean;
}

export interface ServiceConfigDiagnostic {
  id: 'gemini' | 'mercadopago' | 'mercadolivre' | 'encryption';
  label: string;
  status: 'confirmed' | 'configured' | 'pending' | 'warning';
  configured: boolean;
  summary: string;
  requiredEnvVars: string[];
}

export interface AiModelsCatalogResponse {
  catalogSource: 'provider_api' | 'verified_catalog';
  connectionStatus: 'confirmed_api' | 'unconfigured' | 'api_error';
  isReferenceOnly: boolean;
  apiKeyConfigured: boolean;
  preferredCopyModel: string;
  neonAvailableInApi: boolean;
  selectedModelId: string | null;
  activeModelId: string;
  fallbackActive: boolean;
  fallbackReason?: string;
  diagnosticMessage: string;
  lastSyncedAt: string | null;
  models: AiModelCatalogEntry[];
  diagnostics: ServiceConfigDiagnostic[];
}

export const PREFERRED_NEON_MODEL_ID = 'gemini-4-neon';
export const OMNI_VIDEO_MODEL_ID = 'gemini-omni-1.2-flash';
export const TTS_AUDIO_MODEL_ID = 'gemini-3.8-flash-lite-tts';
export const VEO_VIDEO_MODEL_ID = 'veo-3.1-fast-generate-preview';

/**
 * Verified official Gemini model aliases from the current SDK/provider reference.
 * Displayed strictly as a reference catalog whenever live API verification is unavailable.
 */
export const VERIFIED_FALLBACK_MODELS: AiModelCatalogEntry[] = [
  {
    id: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    description: 'Modelo preferencial desta cópia Neon (usado quando disponível na API do provedor).',
    source: 'verified_catalog',
    isNeon: true,
    supportsGenerateContent: true,
  },
  {
    id: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    description: 'Alternativa rápida e estável recomendada para tarefas gerais de texto e visão.',
    source: 'verified_catalog',
    isNeon: false,
    supportsGenerateContent: true,
  },
  {
    id: 'gemini-4-carbon',
    displayName: 'Gemini 4 Carbon',
    description: 'Equilíbrio entre velocidade e raciocínio para auditorias e análises estratégicas.',
    source: 'verified_catalog',
    isNeon: false,
    supportsGenerateContent: true,
  },
  {
    id: 'gemini-4-argon',
    displayName: 'Gemini 4 Argon',
    description: 'Alta capacidade de raciocínio para análises complexas e estruturadas.',
    source: 'verified_catalog',
    isNeon: false,
    supportsGenerateContent: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash Lite',
    description: 'Modelo leve e econômico compatível com geração de conteúdo estruturado.',
    source: 'verified_catalog',
    isNeon: false,
    supportsGenerateContent: true,
  },
];

const PREFERRED_FALLBACK_ORDER = [
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
];

const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedGenAiClient: { key: string; client: GoogleGenAI } | null = null;
let selectedModelId: string | null = null;
let liveCatalogCache: {
  models: AiModelCatalogEntry[];
  fetchedAt: number;
  apiError?: string;
} | null = null;

// Optional test-only catalog override so isolated regression tests never hit external networks
let testCatalogOverride: {
  models: AiModelCatalogEntry[];
  source: 'provider_api' | 'verified_catalog';
  apiKeyConfigured?: boolean;
  apiError?: string;
} | null = null;

/**
 * Strips any potential secret/token substring from error messages before returning to clients or logs.
 */
export function sanitizeDiagnosticMessage(rawMessage?: string): string {
  if (!rawMessage) return '';
  return String(rawMessage)
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[CHAVE_OCULTADA]')
    .replace(/APP_USR-[0-9A-Za-z\-_]{8,}/g, '[TOKEN_OCULTADO]')
    .replace(/TEST-[0-9A-Za-z\-_]{8,}/g, '[TOKEN_OCULTADO]')
    .replace(/Bearer\s+[0-9A-Za-z\-_.~+/]+=*/gi, 'Bearer [TOKEN_OCULTADO]')
    .replace(/key=[0-9A-Za-z\-_]+/gi, 'key=[CHAVE_OCULTADA]');
}

function isNonPlaceholderEnv(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('MY_') || trimmed.includes('PLACEHOLDER')) return false;
  return true;
}

export function isValidGeminiApiKey(key: string | undefined): boolean {
  if (!key) return false;
  const trimmed = key.trim();
  if (
    !trimmed ||
    trimmed === 'MY_GEMINI_API_KEY' ||
    trimmed === 'MY_VEO_API_KEY' ||
    trimmed.startsWith('AQ.') ||
    !trimmed.startsWith('AIza')
  ) {
    return false;
  }
  return trimmed.length >= 30;
}

export function getActiveGeminiApiKey(): string | null {
  const candidates = [process.env.GEMINI_API_KEY, process.env.VEO_API_KEY];
  for (const candidate of candidates) {
    if (isValidGeminiApiKey(candidate)) {
      return candidate!.trim();
    }
  }
  return null;
}

/**
 * Returns read-only configuration diagnostics for pending environment variables.
 * NEVER includes secret values, prefixes, or key lengths.
 */
export function getEnvironmentDiagnostics(
  geminiLiveStatus: 'confirmed_api' | 'unconfigured' | 'api_error' = 'unconfigured',
  geminiDetail?: string
): ServiceConfigDiagnostic[] {
  const geminiConfigured = testCatalogOverride
    ? Boolean(testCatalogOverride.apiKeyConfigured ?? true)
    : Boolean(getActiveGeminiApiKey());

  const mpOAuthConfigured =
    isNonPlaceholderEnv(process.env.MERCADOPAGO_CLIENT_ID) &&
    isNonPlaceholderEnv(process.env.MERCADOPAGO_CLIENT_SECRET);
  const mpTokenConfigured = isNonPlaceholderEnv(process.env.MERCADOPAGO_ACCESS_TOKEN);
  const mpConfigured = mpOAuthConfigured || mpTokenConfigured;

  const mlConfigured =
    isNonPlaceholderEnv(process.env.MERCADOLIVRE_CLIENT_ID) &&
    isNonPlaceholderEnv(process.env.MERCADOLIVRE_CLIENT_SECRET);

  const customEncryptionConfigured = isNonPlaceholderEnv(process.env.ENCRYPTION_SECRET);

  return [
    {
      id: 'gemini',
      label: 'API Gemini (IA)',
      status:
        geminiLiveStatus === 'confirmed_api'
          ? 'confirmed'
          : geminiConfigured
          ? 'warning'
          : 'pending',
      configured: geminiConfigured,
      summary:
        geminiLiveStatus === 'confirmed_api'
          ? 'Conexão confirmada em modo somente leitura via catálogo oficial de modelos.'
          : geminiConfigured
          ? sanitizeDiagnosticMessage(
              geminiDetail ||
                'Chave detectada no ambiente, mas a consulta somente leitura ao catálogo da API falhou.'
            )
          : 'Pendente: GEMINI_API_KEY ausente ou em formato inválido no ambiente. Recursos de IA exibirão apenas catálogo de referência.',
      requiredEnvVars: ['GEMINI_API_KEY'],
    },
    {
      id: 'mercadopago',
      label: 'Mercado Pago (Pagamentos)',
      status: mpConfigured ? 'configured' : 'pending',
      configured: mpConfigured,
      summary: mpConfigured
        ? mpOAuthConfigured && mpTokenConfigured
          ? 'Credenciais OAuth e Access Token presentes no ambiente.'
          : mpTokenConfigured
          ? 'Access Token presente no ambiente (OAuth Connect pendente).'
          : 'Credenciais OAuth presentes no ambiente (Access Token direto pendente).'
        : 'Pendente: configure MERCADOPAGO_ACCESS_TOKEN (ou MERCADOPAGO_CLIENT_ID + MERCADOPAGO_CLIENT_SECRET) para habilitar PIX e Checkout Pro reais.',
      requiredEnvVars: ['MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_CLIENT_ID', 'MERCADOPAGO_CLIENT_SECRET'],
    },
    {
      id: 'mercadolivre',
      label: 'Mercado Livre (OAuth Lojas)',
      status: mlConfigured ? 'configured' : 'pending',
      configured: mlConfigured,
      summary: mlConfigured
        ? 'Credenciais OAuth 2.0 (Client ID e Client Secret) presentes no ambiente.'
        : 'Pendente: configure MERCADOLIVRE_CLIENT_ID e MERCADOLIVRE_CLIENT_SECRET para conectar lojas via OAuth oficial.',
      requiredEnvVars: ['MERCADOLIVRE_CLIENT_ID', 'MERCADOLIVRE_CLIENT_SECRET'],
    },
    {
      id: 'encryption',
      label: 'Criptografia Local de Tokens',
      status: customEncryptionConfigured ? 'configured' : 'warning',
      configured: customEncryptionConfigured,
      summary: customEncryptionConfigured
        ? 'ENCRYPTION_SECRET própria configurada no ambiente.'
        : 'Aviso: ENCRYPTION_SECRET não definida; usando chave padrão de desenvolvimento para o armazenamento privado desta cópia.',
      requiredEnvVars: ['ENCRYPTION_SECRET'],
    },
  ];
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getActiveGeminiApiKey();
  if (!apiKey) return null;
  if (!cachedGenAiClient || cachedGenAiClient.key !== apiKey) {
    cachedGenAiClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedGenAiClient.client;
}

function normalizeModelId(rawName: string): string {
  return String(rawName || '')
    .trim()
    .replace(/^models\//i, '');
}

/**
 * Checks whether a model returned by the provider catalog is a compatible text/multimodal generateContent model.
 */
export function isCompatibleTextModel(modelId: string, supportedActions?: string[]): boolean {
  const id = normalizeModelId(modelId).toLowerCase();
  if (!id.startsWith('gemini-')) return false;

  // Exclude non-text / specialized-only endpoints
  const excludedTokens = [
    'embedding',
    'imagen',
    'veo',
    'aqa',
    'tts',
    'live',
    'native-audio',
    'image',
    'omni',
    'decision',
    'deep-research',
    'vision',
    '1.0',
    '1.5',
    '2.0',
  ];
  if (excludedTokens.some(tok => id.includes(tok))) {
    return false;
  }

  if (Array.isArray(supportedActions) && supportedActions.length > 0) {
    const supportsGen = supportedActions.some(a =>
      String(a).toLowerCase().includes('generatecontent')
    );
    if (!supportsGen) return false;
  }

  return true;
}

/**
 * Removes sampling parameters deprecated on Gemini 4 models (temperature, topP, topK).
 */
export function stripUnsupportedParamsForModel<T extends Record<string, any>>(
  modelId: string,
  config?: T
): T | undefined {
  if (!config) return undefined;
  const normalized = normalizeModelId(modelId).toLowerCase();
  if (!normalized.startsWith('gemini-4-')) {
    return { ...config };
  }
  const cleaned: Record<string, any> = { ...config };
  delete cleaned.temperature;
  delete cleaned.topP;
  delete cleaned.topK;
  return cleaned as T;
}

function sortModelsForDisplay(models: AiModelCatalogEntry[]): AiModelCatalogEntry[] {
  const priority = [PREFERRED_NEON_MODEL_ID, ...PREFERRED_FALLBACK_ORDER];
  return [...models].sort((a, b) => {
    const idxA = priority.indexOf(a.id);
    const idxB = priority.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Strictly read-only catalog query via ai.models.list().
 * NEVER invokes generateContent or any paid generation endpoint.
 */
async function fetchLiveProviderModels(forceRefresh = false): Promise<{
  models: AiModelCatalogEntry[];
  source: 'provider_api' | 'verified_catalog';
  connectionStatus: 'confirmed_api' | 'unconfigured' | 'api_error';
  apiError?: string;
}> {
  if (testCatalogOverride) {
    const configured = Boolean(testCatalogOverride.apiKeyConfigured ?? true);
    const status: 'confirmed_api' | 'unconfigured' | 'api_error' =
      testCatalogOverride.source === 'provider_api'
        ? 'confirmed_api'
        : configured
        ? 'api_error'
        : 'unconfigured';
    return {
      models: sortModelsForDisplay(testCatalogOverride.models),
      source: testCatalogOverride.source,
      connectionStatus: status,
      apiError: testCatalogOverride.apiError,
    };
  }

  const now = Date.now();
  if (!forceRefresh && liveCatalogCache && now - liveCatalogCache.fetchedAt < CACHE_TTL_MS) {
    const hasLive = liveCatalogCache.models.length > 0;
    const keyPresent = Boolean(getActiveGeminiApiKey());
    return {
      models: hasLive ? liveCatalogCache.models : VERIFIED_FALLBACK_MODELS,
      source: hasLive ? 'provider_api' : 'verified_catalog',
      connectionStatus: hasLive ? 'confirmed_api' : keyPresent ? 'api_error' : 'unconfigured',
      apiError: liveCatalogCache.apiError,
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return {
      models: VERIFIED_FALLBACK_MODELS,
      source: 'verified_catalog',
      connectionStatus: 'unconfigured',
      apiError: 'GEMINI_API_KEY não configurada ou inválida neste ambiente (exibindo apenas catálogo de referência).',
    };
  }

  try {
    const pager: any = await ai.models.list({ config: { pageSize: 100 } });
    const discovered = new Map<string, AiModelCatalogEntry>();

    const consumeEntry = (m: any) => {
      const id = normalizeModelId(m?.name || m?.id || '');
      if (!id) return;
      const actions: string[] = Array.isArray(m?.supportedActions)
        ? m.supportedActions
        : Array.isArray(m?.supportedGenerationMethods)
        ? m.supportedGenerationMethods
        : [];
      if (!isCompatibleTextModel(id, actions)) return;
      if (discovered.has(id)) return;

      discovered.set(id, {
        id,
        displayName: String(m?.displayName || id),
        description: String(m?.description || 'Modelo Gemini compatível confirmado pela API do provedor.'),
        source: 'provider_api',
        isNeon: id === PREFERRED_NEON_MODEL_ID || id.includes('neon'),
        supportsGenerateContent: true,
      });
    };

    if (pager && typeof pager[Symbol.asyncIterator] === 'function') {
      let count = 0;
      for await (const item of pager) {
        consumeEntry(item);
        count++;
        if (count >= 120) break;
      }
    } else if (Array.isArray(pager?.page)) {
      for (const item of pager.page) consumeEntry(item);
    } else if (Array.isArray(pager?.models)) {
      for (const item of pager.models) consumeEntry(item);
    }

    const list = sortModelsForDisplay(Array.from(discovered.values()));
    if (list.length > 0) {
      liveCatalogCache = { models: list, fetchedAt: now };
      return { models: list, source: 'provider_api', connectionStatus: 'confirmed_api' };
    }

    const emptyErr =
      'A API respondeu em modo somente leitura, mas não listou modelos de texto compatíveis; exibindo catálogo de referência.';
    liveCatalogCache = {
      models: [],
      fetchedAt: now,
      apiError: emptyErr,
    };
    return {
      models: VERIFIED_FALLBACK_MODELS,
      source: 'verified_catalog',
      connectionStatus: 'api_error',
      apiError: emptyErr,
    };
  } catch (err: any) {
    const reason = sanitizeDiagnosticMessage(
      err?.message || 'Erro ao consultar o catálogo de modelos na API do provedor.'
    );
    liveCatalogCache = { models: [], fetchedAt: now, apiError: reason };
    return {
      models: VERIFIED_FALLBACK_MODELS,
      source: 'verified_catalog',
      connectionStatus: 'api_error',
      apiError: reason,
    };
  }
}

function pickDefaultActiveModel(
  models: AiModelCatalogEntry[],
  catalogSource: 'provider_api' | 'verified_catalog'
): { activeModelId: string; neonAvailable: boolean; fallbackActive: boolean; fallbackReason?: string } {
  const modelIds = new Set(models.map(m => m.id));
  const neonEntry = models.find(m => m.id === PREFERRED_NEON_MODEL_ID);
  const neonAvailableInApi = catalogSource === 'provider_api' && Boolean(neonEntry);

  // Respect explicit user choice if present in active catalog
  if (selectedModelId && modelIds.has(selectedModelId)) {
    return {
      activeModelId: selectedModelId,
      neonAvailable: neonAvailableInApi,
      fallbackActive: false,
    };
  }

  // Prefer Neon when confirmed available in the live provider catalog
  if (neonAvailableInApi) {
    return {
      activeModelId: PREFERRED_NEON_MODEL_ID,
      neonAvailable: true,
      fallbackActive: false,
    };
  }

  // Otherwise pick the best valid compatible non-Neon model available in the catalog
  for (const preferredFallback of PREFERRED_FALLBACK_ORDER) {
    if (modelIds.has(preferredFallback)) {
      return {
        activeModelId: preferredFallback,
        neonAvailable: false,
        fallbackActive: true,
        fallbackReason:
          catalogSource === 'provider_api'
            ? `Modelo "${PREFERRED_NEON_MODEL_ID}" não está disponível na API deste provedor; usando alternativa compatível confirmada "${preferredFallback}".`
            : `Sem conexão confirmada com a API do provedor; catálogo em modo de referência com alternativa padrão "${preferredFallback}".`,
      };
    }
  }

  const firstCompatible = models[0]?.id || 'gemini-4-hydrogen';
  return {
    activeModelId: firstCompatible,
    neonAvailable: neonAvailableInApi,
    fallbackActive: firstCompatible !== PREFERRED_NEON_MODEL_ID,
    fallbackReason:
      firstCompatible !== PREFERRED_NEON_MODEL_ID
        ? `Modelo "${PREFERRED_NEON_MODEL_ID}" indisponível na API; usando "${firstCompatible}".`
        : undefined,
  };
}

export async function getAiModelsCatalog(forceRefresh = false): Promise<AiModelsCatalogResponse> {
  const apiKeyConfigured = testCatalogOverride
    ? Boolean(testCatalogOverride.apiKeyConfigured ?? true)
    : Boolean(getActiveGeminiApiKey());

  const { models, source, connectionStatus, apiError } = await fetchLiveProviderModels(forceRefresh);
  const decision = pickDefaultActiveModel(models, source);
  const isReferenceOnly = source !== 'provider_api';

  const diagnosticMessage =
    connectionStatus === 'confirmed_api'
      ? `Conexão confirmada com a API Gemini (somente leitura): ${models.length} modelo(s) compatível(is) disponível(is).`
      : sanitizeDiagnosticMessage(
          apiError ||
            (apiKeyConfigured
              ? 'Chave presente no ambiente, mas não foi possível confirmar a conexão com a API Gemini.'
              : 'GEMINI_API_KEY não configurada neste ambiente. Os modelos exibidos abaixo são apenas catálogo de referência.')
        );

  return {
    catalogSource: source,
    connectionStatus,
    isReferenceOnly,
    apiKeyConfigured,
    preferredCopyModel: PREFERRED_NEON_MODEL_ID,
    neonAvailableInApi: decision.neonAvailable,
    selectedModelId: selectedModelId && models.some(m => m.id === selectedModelId) ? selectedModelId : null,
    activeModelId: decision.activeModelId,
    fallbackActive: decision.fallbackActive,
    fallbackReason: sanitizeDiagnosticMessage(decision.fallbackReason || apiError) || undefined,
    diagnosticMessage,
    lastSyncedAt: liveCatalogCache ? new Date(liveCatalogCache.fetchedAt).toISOString() : null,
    models,
    diagnostics: getEnvironmentDiagnostics(connectionStatus, apiError),
  };
}

export async function selectAiModel(modelId: string | null): Promise<AiModelsCatalogResponse> {
  if (modelId === null || modelId === '' || modelId === 'auto') {
    selectedModelId = null;
    return getAiModelsCatalog(false);
  }

  const normalized = normalizeModelId(modelId);
  const catalog = await getAiModelsCatalog(false);
  const exists = catalog.models.some(m => m.id === normalized);

  if (!exists) {
    throw new Error(
      `Modelo "${normalized}" não existe no catálogo compatível atual (${catalog.models.map(m => m.id).join(', ')}).`
    );
  }

  selectedModelId = normalized;
  return getAiModelsCatalog(false);
}

export async function resolveExecutionModelChain(): Promise<string[]> {
  const catalog = await getAiModelsCatalog(false);
  const ordered: string[] = [catalog.activeModelId];

  for (const fallbackId of PREFERRED_FALLBACK_ORDER) {
    if (!ordered.includes(fallbackId) && catalog.models.some(m => m.id === fallbackId)) {
      ordered.push(fallbackId);
    }
  }
  for (const m of catalog.models) {
    if (!ordered.includes(m.id)) {
      ordered.push(m.id);
    }
  }

  return ordered;
}

function isModelUnavailableError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 404 ||
    msg.includes('404') ||
    msg.includes('not found') ||
    msg.includes('not_found') ||
    msg.includes('is not supported for generatecontent') ||
    msg.includes('model not found') ||
    msg.includes('deprecated') ||
    msg.includes('unavailable')
  );
}

export interface GenerateContentWithFallbackParams {
  contents: any;
  systemInstruction?: string;
  responseMimeType?: string;
  tools?: any[];
  config?: Record<string, any>;
}

export interface GenerateContentWithFallbackResult {
  text: string;
  candidates?: any[];
  modelUsed: string;
  usedFallback: boolean;
}

/**
 * Executes Gemini generateContent using the active selected/Neon model and falls back
 * cleanly to the next valid compatible model if the primary model is unavailable in the API.
 */
export async function generateContentWithFallback(
  params: GenerateContentWithFallbackParams
): Promise<GenerateContentWithFallbackResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY não configurada ou inválida.');
  }

  const chain = await resolveExecutionModelChain();
  let lastError: any = null;

  for (let i = 0; i < chain.length; i++) {
    const modelId = chain[i];
    const baseConfig: Record<string, any> = {
      ...(params.config || {}),
      ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
      ...(params.responseMimeType ? { responseMimeType: params.responseMimeType } : {}),
      ...(params.tools ? { tools: params.tools } : {}),
    };
    const safeConfig = stripUnsupportedParamsForModel(modelId, baseConfig);

    try {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: params.contents,
        config: safeConfig && Object.keys(safeConfig).length > 0 ? safeConfig : undefined,
      });

      return {
        text: response.text || '',
        candidates: response.candidates,
        modelUsed: modelId,
        usedFallback: i > 0,
      };
    } catch (err: any) {
      lastError = err;
      if (isModelUnavailableError(err) && i < chain.length - 1) {
        console.warn(
          `[AiModelService] Modelo "${modelId}" indisponível na API (${sanitizeDiagnosticMessage(err?.message)}); tentando alternativa "${chain[i + 1]}".`
        );
        continue;
      }
      throw new Error(sanitizeDiagnosticMessage(err?.message || 'Erro ao executar chamada na API Gemini.'));
    }
  }

  throw lastError || new Error('Nenhum modelo compatível respondeu.');
}

/**
 * Test helper: inject deterministic catalog without network access.
 */
export function setAiModelCatalogTestOverride(
  override: {
    models: AiModelCatalogEntry[];
    source: 'provider_api' | 'verified_catalog';
    apiKeyConfigured?: boolean;
    apiError?: string;
  } | null
): void {
  testCatalogOverride = override;
  selectedModelId = null;
  liveCatalogCache = null;
}
