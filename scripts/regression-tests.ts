/**
 * Isolated Regression Test Suite for ImprimeCusto 3D (Neon Copy)
 *
 * Strictly isolated in memory:
 * - Sets INTEGRATIONS_STORE_ISOLATED=1 BEFORE importing integrationsStore.ts
 * - NEVER reads, deletes, or modifies data/*.json
 * - NEVER touches Firebase, Mercado Livre, Mercado Pago, or external networks
 */

process.env.INTEGRATIONS_STORE_ISOLATED = '1';
process.env.PAYMENTS_STORE_ISOLATED = '1';
process.env.ENCRYPTION_SECRET = 'synthetic-fixture-' + 'x'.repeat(32);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateCosts,
  getMercadoLivreFixedOrShippingFee,
  simulateChannelAtPrice,
} from '../src/utils/calculations.js';
import {
  canAccessUserPath,
  canReadSystemConfig,
  canWriteSystemConfig,
  isVerifiedMasterAdmin,
  sanitizeUserProfileForStorage,
  stripProtectedProfileFields,
} from '../src/services/firestoreService.js';
import {
  clearCompetitorSearchCache,
  searchRealMarketplaceAds,
} from '../server/competitorSearch.js';
import { analyzeMarketOpportunities } from '../server/marketOpportunityService.js';
import {
  getAiModelsCatalog,
  getEnvironmentDiagnostics,
  sanitizeDiagnosticMessage,
  selectAiModel,
  setAiModelCatalogTestOverride,
  stripUnsupportedParamsForModel,
  PREFERRED_NEON_MODEL_ID,
} from '../server/aiModelService.js';
import {
  buildResilientAccountFromFirebaseAuth,
  getUserScopedCacheKey,
  readUserScopedCache,
  writeUserScopedCache,
  type StorageLike,
} from '../src/utils/userCache.js';
import type { ProjectInput, Printer, Filament } from '../src/types.js';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err?.message || err}`);
  }
}

function makeBaseProject(overrides: Partial<ProjectInput> = {}): ProjectInput {
  return {
    pieceName: 'Suporte Teste',
    category: 'Setup',
    selectedPrinterId: 'bambu-a1',
    selectedFilamentId: 'pla-default',
    piecesPerBed: 1,
    printTimeHours: 2,
    printTimeMinutes: 0,
    filamentUsedGrams: 100,
    failureRatePercent: 0,
    energyCostKwh: 0.85,
    energyState: 'SP',
    prepTimeMinutes: 0,
    postProcessTimeMinutes: 0,
    hourlyLaborRateR$: 0,
    extraCosts: [],
    pricingModel: 'margin',
    markupPercent: 100,
    desiredProfitMarginPercent: 40,
    taxPercent: 6,
    batchQuantity: 1,
    mlListingType: 'classico',
    customFilamentPriceR$: 100,
    customSpoolWeightG: 1000,
    customDepreciationCostR$: 0,
    ...overrides,
  };
}

const TEST_PRINTER: Printer = {
  id: 'bambu-a1',
  name: 'Bambu Lab A1',
  powerWatts: 200,
  purchasePriceR$: 3000,
  lifespanHours: 4000,
  maintenanceCostPerHourR$: 0,
};

const TEST_FILAMENT: Filament = {
  id: 'pla-default',
  name: 'PLA Preto',
  type: 'PLA',
  spoolWeightG: 1000,
  spoolPriceR$: 100,
};

async function main() {
  console.log('\n=== ImprimeCusto 3D (Cópia Neon) — Testes de Regressão Isolados ===\n');

  // Dynamic imports AFTER *_STORE_ISOLATED='1' are guaranteed set
  const { IntegrationsStore } = await import('../server/integrationsStore.js');
  const { PaymentsStore } = await import('../server/paymentsStore.js');
  const { MercadoPagoService } = await import('../server/mercadopago.js');
  const { MercadoLivreService } = await import('../server/mercadolivre.js');

  // ------------------------------------------------------------------
  // 1. Segurança Firestore, Regras Locais e .gitignore
  // ------------------------------------------------------------------
  console.log('1. Permissões Firestore, Regras Locais e Segurança');

  await runTest('firestore.rules local sem acesso anônimo, sem if true aberto e exige email_verified para master admin', () => {
    const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    assert.equal(rules.includes('request.auth == null'), false, 'Não pode permitir request.auth == null');
    assert.equal(/allow\s+(read|write|read,\s*write)\s*:\s*if\s+true\b/.test(rules), false, 'Não pode conter allow ...: if true');
    assert.equal(rules.includes('request.auth.token.email_verified == true'), true, 'Master admin exige email_verified == true');
    assert.equal(rules.includes('doesNotModifyProtectedProfileFields'), true, 'Deve bloquear alteração de campos protegidos no perfil');
    assert.equal(rules.includes('isSafeProfileCreate'), true, 'Deve bloquear criação de perfil com role=admin ou assinatura ativa');
    assert.equal(rules.includes('match /system/{document=**}'), true, 'Deve proteger /system');
    assert.equal(rules.includes('allow read, write: if false;'), true, 'Deve manter default deny');
  });

  await runTest('App.tsx sem duplicação inline de firestore.rules, sem TEST_USER e sem senhas fixas', () => {
    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.equal(appSrc.includes("rules_version = '2'"), false, 'App.tsx não deve duplicar firestore.rules inline');
    assert.equal(appSrc.includes('TEST_USER'), false, 'App.tsx não deve conter TEST_USER');
    assert.equal(appSrc.includes('senha123'), false, 'App.tsx não deve conter senha fixa');
  });

  await runTest('.gitignore exclui data/*.json do versionamento futuro', () => {
    const gitignore = fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8');
    assert.equal(gitignore.includes('data/*.json'), true, '.gitignore deve listar data/*.json');
  });

  await runTest('isVerifiedMasterAdmin rejeita e-mail não verificado e canRead/WriteSystemConfig exige admin validado', () => {
    assert.equal(
      isVerifiedMasterAdmin({ uid: 'u-master', email: 'admin@example.invalid', emailVerified: false }),
      false,
      'E-mail não verificado nunca pode ter privilégio de admin'
    );
    assert.equal(
      isVerifiedMasterAdmin({ uid: 'u-master', email: 'admin@example.invalid', emailVerified: true }),
      true
    );
    assert.equal(
      canReadSystemConfig({ uid: 'u1', email: 'admin@example.invalid', emailVerified: false }, false).allowed,
      false
    );
    assert.equal(
      canWriteSystemConfig({ uid: 'u1', email: 'admin@example.invalid', emailVerified: false }, false).allowed,
      false
    );
    assert.equal(
      canWriteSystemConfig({ uid: 'u1', email: 'admin@example.invalid', emailVerified: true }, false).allowed,
      true
    );
    assert.equal(
      canWriteSystemConfig({ uid: 'u2', email: 'admin@empresa.com', emailVerified: true }, true).allowed,
      true
    );
    assert.equal(
      canAccessUserPath({ uid: 'u1', email: 'a@b.com', emailVerified: true }, 'u2', false).allowed,
      false
    );
    assert.equal(
      canAccessUserPath({ uid: 'u1', email: 'a@b.com', emailVerified: true }, 'u1', false).allowed,
      true
    );
  });

  await runTest('sanitizeUserProfileForStorage + stripProtectedProfileFields impedem autopromoção e remoção de segredos', () => {
    const stored = sanitizeUserProfileForStorage({
      id: 'u1',
      name: 'Teste',
      email: 'teste@exemplo.com',
      password: 'segredo-nao-deve-persistir',
      role: 'admin',
      subscriptionStatus: 'active',
      subscriptionPlan: 'annual',
      subscriptionEndsAt: '2099-01-01',
      trialEndsAt: '2099-01-01',
      createdAt: '2026-01-01',
    });
    assert.equal('password' in stored, false);

    const editable = stripProtectedProfileFields(stored);
    assert.equal('role' in editable, false);
    assert.equal('subscriptionStatus' in editable, false);
    assert.equal('subscriptionPlan' in editable, false);
    assert.equal('subscriptionEndsAt' in editable, false);
    assert.equal('trialEndsAt' in editable, false);
    assert.equal(editable.name, 'Teste');
  });

  // ------------------------------------------------------------------
  // 2. Cálculos, Limite ≥ R$ 79, Margem Inviável e Divisor < 0.05
  // ------------------------------------------------------------------
  console.log('\n2. Cálculos, Limite ≥ R$ 79, Margem Inviável e Divisor Positivo < 0.05');

  await runTest('Limite Mercado Livre: < R$ 79 paga R$ 6,00 e ≥ R$ 79 (incluindo R$ 79,00 exato) paga R$ 19,50', () => {
    assert.equal(getMercadoLivreFixedOrShippingFee(78.99), 6.00);
    assert.equal(getMercadoLivreFixedOrShippingFee(79.00), 19.50);
    assert.equal(getMercadoLivreFixedOrShippingFee(79.01), 19.50);

    const sim7899 = simulateChannelAtPrice('mercadoLivreClassico', 78.99, 20, 6);
    const sim7900 = simulateChannelAtPrice('mercadoLivreClassico', 79.00, 20, 6);
    assert.equal(sim7899.fixedOrShippingFee, 6.00);
    assert.equal(sim7900.fixedOrShippingFee, 19.50);
  });

  await runTest('Margem inviável (70% meta + 15% imposto): sinaliza por canal sem mascarar e preserva divisor 0.01 no ML Clássico', () => {
    const proj = makeBaseProject({
      pricingModel: 'margin',
      desiredProfitMarginPercent: 70,
      taxPercent: 15,
    });
    const res = calculateCosts(proj, TEST_PRINTER, TEST_FILAMENT);

    // Shopee: 70 + 15 + 20 = 105% -> divisor = -0.05 (inviável)
    assert.equal(res.channelViability.shopee.viable, false);
    assert.equal(res.channelViability.shopee.totalDeductionsPercent, 105);
    assert.equal(res.channelViability.shopee.divisor, -0.05);
    assert.equal(res.channelViability.shopee.maxFeasibleMarginPercent, 65);
    assert.equal(res.suggestedShopeePrice, 0);
    assert.equal(res.profitInShopee, 0);

    // ML Premium: 70 + 15 + 19 = 104% -> divisor = -0.04 (inviável)
    assert.equal(res.channelViability.mercadoLivrePremium.viable, false);
    assert.equal(res.channelViability.mercadoLivrePremium.divisor, -0.04);
    assert.equal(res.suggestedMercadoLivrePremiumPrice, 0);

    // Amazon: 70 + 15 + 15 = 100% -> divisor = 0 (inviável)
    assert.equal(res.channelViability.amazon.viable, false);
    assert.equal(res.channelViability.amazon.divisor, 0);
    assert.equal(res.suggestedAmazonPrice, 0);

    // Direct Pix: 70 + 15 + 0 = 85% -> divisor = 0.15 (viável)
    assert.equal(res.channelViability.directPix.viable, true);
    assert.equal(res.channelViability.directPix.divisor, 0.15);
    assert.ok(Math.abs(res.suggestedDirectPixPrice - res.totalUnitCost / 0.15) < 1e-6);

    // ML Clássico: 70 + 15 + 14 = 99% -> divisor = 0.01 (< 0.05, NÃO pode ser clampado para 0.05!)
    assert.equal(res.channelViability.mercadoLivreClassico.viable, true);
    assert.equal(res.channelViability.mercadoLivreClassico.divisor, 0.01);
    const expectedMlClassico = (res.totalUnitCost + 19.50) / 0.01;
    assert.ok(
      Math.abs(res.suggestedMercadoLivreClassicoPrice - expectedMlClassico) < 1e-4,
      `Esperado ${expectedMlClassico}, obtido ${res.suggestedMercadoLivreClassicoPrice}`
    );
    assert.equal(res.hasAnyInfeasibleChannel, true);
  });

  await runTest('Divisor positivo < 0.05 (Shopee 70% + 6% + 20% = 96% => divisor 0.04) respeita cálculo exato', () => {
    const proj = makeBaseProject({
      pricingModel: 'margin',
      desiredProfitMarginPercent: 70,
      taxPercent: 6,
    });
    const res = calculateCosts(proj, TEST_PRINTER, TEST_FILAMENT);

    assert.equal(res.channelViability.shopee.viable, true);
    assert.equal(res.channelViability.shopee.divisor, 0.04);
    const expectedShopee = (res.totalUnitCost + 4.00) / 0.04;
    assert.ok(
      Math.abs(res.suggestedShopeePrice - expectedShopee) < 1e-4,
      `Esperado ${expectedShopee}, obtido ${res.suggestedShopeePrice}`
    );
  });

  await runTest('Consistência 1:1 entre Calculadora e Simulador nos preços sugeridos de todos os canais', () => {
    const proj = makeBaseProject({
      pricingModel: 'margin',
      desiredProfitMarginPercent: 30,
      taxPercent: 8,
    });
    const res = calculateCosts(proj, TEST_PRINTER, TEST_FILAMENT);

    const checks: Array<{ ch: 'directPix' | 'shopee' | 'mercadoLivreClassico' | 'mercadoLivrePremium' | 'amazon'; price: number; profit: number }> = [
      { ch: 'directPix', price: res.suggestedDirectPixPrice, profit: res.profitInDirectPix },
      { ch: 'shopee', price: res.suggestedShopeePrice, profit: res.profitInShopee },
      { ch: 'mercadoLivreClassico', price: res.suggestedMercadoLivreClassicoPrice, profit: res.profitInMercadoLivreClassico },
      { ch: 'mercadoLivrePremium', price: res.suggestedMercadoLivrePremiumPrice, profit: res.profitInMercadoLivrePremium },
      { ch: 'amazon', price: res.suggestedAmazonPrice || 0, profit: res.profitInAmazon || 0 },
    ];

    for (const c of checks) {
      const sim = simulateChannelAtPrice(c.ch, c.price, res.totalUnitCost, proj.taxPercent);
      assert.ok(
        Math.abs(sim.netProfit - c.profit) < 1e-4,
        `Divergência de lucro em ${c.ch}: calc=${c.profit}, sim=${sim.netProfit}`
      );
      assert.ok(
        Math.abs(sim.netMarginPercent - proj.desiredProfitMarginPercent) < 0.05,
        `Margem simulada em ${c.ch} (${sim.netMarginPercent}%) difere da meta (${proj.desiredProfitMarginPercent}%)`
      );
    }
  });

  // ------------------------------------------------------------------
  // 3. Isolamento Multi-Loja, Contagens, Proprietário e Descriptografia
  // ------------------------------------------------------------------
  console.log('\n3. Isolamento de Lojas ML, Proprietário e Falha de Descriptografia');

  await runTest('IntegrationsStore isolado inicia vazio sem recriar lojas padrão automáticas', () => {
    IntegrationsStore.enableIsolatedMemoryMode([]);
    assert.equal(IntegrationsStore.getAllMercadoLivreAccounts('default-user').length, 0);
    assert.equal(IntegrationsStore.getAllMercadoLivreAccounts('user-a').length, 0);
  });

  await runTest('Isolamento estrito por userId: usuário A nunca acessa lojas do usuário B e userId vazio retorna []', () => {
    IntegrationsStore.enableIsolatedMemoryMode([]);

    IntegrationsStore.save({
      userId: 'user-a',
      plataforma: 'mercadolivre',
      accountId: 'store-a-1',
      accessToken: 'TEST_TOKEN_A1',
      refreshToken: 'TEST_REFRESH_A1',
      expiresInSeconds: 21600,
      status: 'conectado',
      accountInfo: { id: 'store-a-1', nickname: 'LOJA_A1' },
      items: [
        { id: 'MLB1', status: 'active', title: 'Item 1', price: 50 } as any,
        { id: 'MLB2', status: 'active', title: 'Item 2', price: 60 } as any,
        { id: 'MLB3', status: 'paused', title: 'Item 3', price: 70 } as any,
      ],
    });

    IntegrationsStore.save({
      userId: 'user-a',
      plataforma: 'mercadolivre',
      accountId: 'store-a-2',
      accessToken: 'TEST_TOKEN_A2',
      refreshToken: 'TEST_REFRESH_A2',
      expiresInSeconds: 21600,
      status: 'conectado',
      accountInfo: { id: 'store-a-2', nickname: 'LOJA_A2' },
      items: [
        { id: 'MLB4', status: 'active', title: 'Item 4', price: 80 } as any,
        { id: 'MLB5', status: 'closed', title: 'Item 5', price: 90 } as any,
      ],
    });

    IntegrationsStore.save({
      userId: 'user-b',
      plataforma: 'mercadolivre',
      accountId: 'store-b-1',
      accessToken: 'TEST_TOKEN_B1',
      refreshToken: 'TEST_REFRESH_B1',
      expiresInSeconds: 21600,
      status: 'conectado',
      accountInfo: { id: 'store-b-1', nickname: 'LOJA_B1' },
      items: [{ id: 'MLB9', status: 'active', title: 'Item B', price: 100 } as any],
    });

    const accountsA = IntegrationsStore.getAllMercadoLivreAccounts('user-a');
    const accountsB = IntegrationsStore.getAllMercadoLivreAccounts('user-b');
    const accountsEmpty = IntegrationsStore.getAllMercadoLivreAccounts('');

    assert.equal(accountsA.length, 2);
    assert.equal(accountsA.every(a => a.userId === 'user-a'), true);
    assert.equal(accountsB.length, 1);
    assert.equal(accountsB[0].accountId, 'store-b-1');
    assert.equal(accountsEmpty.length, 0);

    // Cross-user direct lookup must return undefined
    assert.equal(IntegrationsStore.get('user-a', 'mercadolivre', 'store-b-1'), undefined);

    // Per-store active vs total counts
    const listA = IntegrationsStore.toConnectedAccountsList('user-a');
    const a1 = listA.find(x => x.accountId === 'store-a-1')!;
    const a2 = listA.find(x => x.accountId === 'store-a-2')!;
    assert.equal(a1.activeItemCount, 2);
    assert.equal(a1.pausedItemCount, 1);
    assert.equal(a1.totalItemCount, 3);
    assert.equal(a2.activeItemCount, 1);
    assert.equal(a2.closedItemCount, 1);
    assert.equal(a2.totalItemCount, 2);
  });

  await runTest('Falha de descriptografia exibe desconectado sem apagar nem sobrescrever registros preservados', () => {
    IntegrationsStore.enableIsolatedMemoryMode([
      {
        userId: 'user-c',
        plataforma: 'mercadolivre',
        accountId: 'store-c-1',
        accessTokenEncrypted: '00112233445566778899aabb:00112233445566778899aabbccddeeff:deadbeef',
        refreshTokenEncrypted: '00112233445566778899aabb:00112233445566778899aabbccddeeff:deadbeef',
        expiraEm: new Date(Date.now() + 3600_000).toISOString(),
        accountInfo: { id: 'store-c-1', nickname: 'LOJA_PRESERVADA' },
        status: 'conectado',
        syncData: {
          items: [{ id: 'MLB77', status: 'active', title: 'Peça Preservada', price: 49.9 } as any],
        },
        criadoEm: '2026-01-01T00:00:00.000Z',
        atualizadoEm: '2026-01-01T00:00:00.000Z',
      },
    ]);

    const record = IntegrationsStore.get('user-c', 'mercadolivre', 'store-c-1');
    assert.ok(record, 'Registro com chave incompatível deve permanecer preservado');
    assert.equal(record!.syncData?.items?.length, 1, 'Itens preservados não devem ser apagados');

    const authInfo = IntegrationsStore.inspectRecordAuth(record);
    assert.equal(authInfo.decryptionFailed, true);
    assert.equal(authInfo.publicStatus, 'disconnected');

    const pub = IntegrationsStore.toPublicStatus(record, true, 'mercadolivre', 'user-c');
    assert.equal(pub.status, 'disconnected');
    assert.ok(pub.errorMessage?.includes('descriptografar'), 'Deve informar falha de chave de criptografia');
    assert.equal(pub.activeItemCount, 1);
    assert.equal(pub.totalItemCount, 1);
  });

  // ------------------------------------------------------------------
  // 4. Anti-Fabricação (Concorrentes e Oportunidades de Mercado)
  // ------------------------------------------------------------------
  console.log('\n4. Anti-Fabricação em Concorrentes e Oportunidades de Mercado');

  await runTest('competitorSearch não mistura anúncios sintéticos e separa links manuais com isVerifiedListing=false', async () => {
    clearCompetitorSearchCache();
    const res = await searchRealMarketplaceAds('Suporte Headset 3D', 25, { skipLiveNetwork: true });

    assert.equal(res.items.length, 0, 'Sem anúncios reais, items deve ficar vazio');
    assert.equal(res.source, 'no_results');
    assert.ok(res.platformSearchLinks.length >= 3, 'Deve oferecer links externos de busca manual');
    assert.equal(
      res.platformSearchLinks.every(link => link.isVerifiedListing === false),
      true,
      'Links manuais nunca podem ser marcados como anúncios verificados'
    );
  });

  await runTest('marketOpportunityService não fabrica anúncios, STLs do MakerWorld ou estatísticas quando indisponível', async () => {
    const res = await analyzeMarketOpportunities('Suporte Alexa Echo Dot', 15, { skipLiveNetwork: true });

    assert.equal(res.opportunities.length, 0);
    assert.equal(res.otherListings.length, 0);
    assert.equal(res.makerworldModels.length, 0, 'Não deve fabricar modelos STL do MakerWorld');
    assert.equal(res.dataAvailability.mercadolivreListings, 'unavailable');
    assert.equal(res.dataAvailability.makerworldStls, 'unavailable');
    assert.equal(res.stats.averagePrice, null);
    assert.equal(res.stats.minPrice, null);
    assert.equal(res.stats.maxPrice, null);
    assert.equal(res.stats.topMonthlySales, null);
    assert.equal(res.deepAnalysis?.score_oportunidade.nota_0_a_100, null);
    assert.equal(res.deepAnalysis?.precificacao.faixa_praticada_min, null);
    assert.equal(res.strategy.targetPriceR$, null);
  });

  // ------------------------------------------------------------------
  // 5. Catálogo de Modelos de IA e Fallback da Cópia Neon
  // ------------------------------------------------------------------
  console.log('\n5. Catálogo Real de Modelos de IA e Fallback Neon');

  await runTest('Quando gemini-4-neon não está disponível na API, seleciona alternativa válida do catálogo', async () => {
    setAiModelCatalogTestOverride({
      source: 'provider_api',
      apiKeyConfigured: true,
      models: [
        {
          id: 'gemini-4-hydrogen',
          displayName: 'Gemini 4 Hydrogen',
          description: 'Fast default',
          source: 'provider_api',
          isNeon: false,
          supportsGenerateContent: true,
        },
        {
          id: 'gemini-4-carbon',
          displayName: 'Gemini 4 Carbon',
          description: 'Balanced',
          source: 'provider_api',
          isNeon: false,
          supportsGenerateContent: true,
        },
      ],
    });

    const cat = await getAiModelsCatalog(false);
    assert.equal(cat.preferredCopyModel, PREFERRED_NEON_MODEL_ID);
    assert.equal(cat.neonAvailableInApi, false);
    assert.equal(cat.fallbackActive, true);
    assert.equal(cat.activeModelId, 'gemini-4-hydrogen');

    // Seleção manual de modelo compatível funciona
    const selected = await selectAiModel('gemini-4-carbon');
    assert.equal(selected.activeModelId, 'gemini-4-carbon');
    assert.equal(selected.selectedModelId, 'gemini-4-carbon');

    // Modelo inventado deve ser rejeitado
    await assert.rejects(() => selectAiModel('gemini-99-inventado'));
  });

  await runTest('Quando gemini-4-neon está disponível no catálogo ao vivo, ativa Neon como padrão', async () => {
    setAiModelCatalogTestOverride({
      source: 'provider_api',
      apiKeyConfigured: true,
      models: [
        {
          id: 'gemini-4-neon',
          displayName: 'Gemini 4 Neon',
          description: 'Neon model',
          source: 'provider_api',
          isNeon: true,
          supportsGenerateContent: true,
        },
        {
          id: 'gemini-4-hydrogen',
          displayName: 'Gemini 4 Hydrogen',
          description: 'Fast default',
          source: 'provider_api',
          isNeon: false,
          supportsGenerateContent: true,
        },
      ],
    });

    const cat = await getAiModelsCatalog(false);
    assert.equal(cat.neonAvailableInApi, true);
    assert.equal(cat.fallbackActive, false);
    assert.equal(cat.activeModelId, 'gemini-4-neon');

    setAiModelCatalogTestOverride(null);
  });

  await runTest('stripUnsupportedParamsForModel remove temperature/topP/topK em gemini-4-* e mantém em gemini-3.5-*', () => {
    const cleaned4 = stripUnsupportedParamsForModel('gemini-4-neon', {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      responseMimeType: 'application/json',
    });
    assert.equal('temperature' in (cleaned4 || {}), false);
    assert.equal('topP' in (cleaned4 || {}), false);
    assert.equal('topK' in (cleaned4 || {}), false);
    assert.equal(cleaned4?.responseMimeType, 'application/json');

    const cleaned35 = stripUnsupportedParamsForModel('gemini-3.5-flash-lite', {
      temperature: 0.5,
      responseMimeType: 'application/json',
    });
    assert.equal(cleaned35?.temperature, 0.5);
  });

  // ------------------------------------------------------------------
  // 6. Zero Pagamentos, PIX, Cartão e OAuth Fictícios sem Credenciais
  // ------------------------------------------------------------------
  console.log('\n6. Pagamentos, PIX, Cartão e OAuth sem Credenciais (Zero Simulação)');

  await runTest('MercadoPagoService falha claramente sem credenciais e nunca gera QR, pedido, URL ou aprovação fictícia', async () => {
    IntegrationsStore.enableIsolatedMemoryMode([]);
    PaymentsStore.enableIsolatedMemoryMode([]);

    const savedEnv = {
      MP_CID: process.env.MERCADOPAGO_CLIENT_ID,
      MP_CSEC: process.env.MERCADOPAGO_CLIENT_SECRET,
      MP_TOK: process.env.MERCADOPAGO_ACCESS_TOKEN,
      ML_CID: process.env.MERCADOLIVRE_CLIENT_ID,
      ML_CSEC: process.env.MERCADOLIVRE_CLIENT_SECRET,
    };

    delete process.env.MERCADOPAGO_CLIENT_ID;
    delete process.env.MERCADOPAGO_CLIENT_SECRET;
    delete process.env.MERCADOPAGO_ACCESS_TOKEN;
    delete process.env.MERCADOLIVRE_CLIENT_ID;
    delete process.env.MERCADOLIVRE_CLIENT_SECRET;

    try {
      assert.throws(() => MercadoPagoService.getAuthUrl('u-test', 'https://example.com/cb'), /não está configurado/i);
      await assert.rejects(() => MercadoPagoService.exchangeCode('SIMULATED_MP_123', 'https://example.com/cb'));
      await assert.rejects(() =>
        MercadoPagoService.createPixPayment({
          userId: 'u-test',
          userEmail: 'teste@exemplo.com',
          plan: 'monthly',
        })
      );
      await assert.rejects(() =>
        MercadoPagoService.createCheckoutPreference({
          userId: 'u-test',
          userEmail: 'teste@exemplo.com',
          plan: 'annual',
          appUrl: 'https://example.com',
        })
      );
      await assert.rejects(() => MercadoPagoService.processCardPayment());
      assert.throws(() => MercadoLivreService.getAuthUrl('u-test', 'https://example.com/cb'), /não está configurado/i);

      assert.equal(PaymentsStore.getAll().length, 0, 'Nenhum pedido fictício pode ser persistido em caso de erro/ausência de credenciais');
    } finally {
      if (savedEnv.MP_CID !== undefined) process.env.MERCADOPAGO_CLIENT_ID = savedEnv.MP_CID;
      if (savedEnv.MP_CSEC !== undefined) process.env.MERCADOPAGO_CLIENT_SECRET = savedEnv.MP_CSEC;
      if (savedEnv.MP_TOK !== undefined) process.env.MERCADOPAGO_ACCESS_TOKEN = savedEnv.MP_TOK;
      if (savedEnv.ML_CID !== undefined) process.env.MERCADOLIVRE_CLIENT_ID = savedEnv.ML_CID;
      if (savedEnv.ML_CSEC !== undefined) process.env.MERCADOLIVRE_CLIENT_SECRET = savedEnv.ML_CSEC;
    }
  });

  await runTest('PaywallView e IntegrationsView não possuem botões/fluxos de aprovação ou conexão simulada', () => {
    const paywallSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/PaywallView.tsx'), 'utf8');
    const integrationsSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/IntegrationsView.tsx'), 'utf8');
    assert.equal(paywallSrc.includes('simulate-sandbox-approve'), false);
    assert.equal(paywallSrc.includes('handleSimulateSandboxPayment'), false);
    assert.equal(paywallSrc.includes('window.open('), false);
    assert.equal(integrationsSrc.includes('connect-demo'), false);
    assert.equal(integrationsSrc.includes('test-webhook'), false);
    assert.equal(integrationsSrc.includes('handleSimulateWebhook'), false);
  });

  // ------------------------------------------------------------------
  // 7. Isolamento de Diretório Privado de Dados (Sem Leitura de data/*.json)
  // ------------------------------------------------------------------
  console.log('\n7. Diretório Privado de Dados Neon (Zero Leitura de data/*.json)');

  await runTest('IntegrationsStore e PaymentsStore apontam para diretório privado .neon-runtime-data e nunca para data/*.json legado', () => {
    const intPath = IntegrationsStore.getStorageFilePath();
    const payPath = PaymentsStore.getStorageFilePath();
    const gitignore = fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8');

    assert.equal(intPath.includes(`${path.sep}data${path.sep}integrations_database.json`), false);
    assert.equal(payPath.includes(`${path.sep}data${path.sep}payments_database.json`), false);
    assert.ok(intPath.includes('.neon-runtime-data'), `Esperado .neon-runtime-data, obtido ${intPath}`);
    assert.ok(payPath.includes('.neon-runtime-data'), `Esperado .neon-runtime-data, obtido ${payPath}`);
    assert.equal(gitignore.includes('.neon-runtime-data/'), true);
  });

  // ------------------------------------------------------------------
  // 8. Resiliência de Login Firebase e Isolamento de Cache por UID
  // ------------------------------------------------------------------
  console.log('\n8. Login Resiliente (Sem Privilégios Extras) e Cache Isolado por UID');

  await runTest('buildResilientAccountFromFirebaseAuth garante conta comum sem privilégios extras se Firestore falhar', () => {
    const accRegular = buildResilientAccountFromFirebaseAuth(
      {
        uid: 'uid-regular-1',
        email: 'usuario@teste.com',
        emailVerified: true,
        displayName: 'Usuário Comum',
      },
      false
    );
    assert.equal(accRegular.id, 'uid-regular-1');
    assert.equal(accRegular.role, 'user');
    assert.equal(accRegular.subscriptionStatus, 'trial');
    assert.equal(accRegular.subscriptionPlan, undefined);
  });

  await runTest('userCache isola chaves por UID sem vazamento entre contas e rejeita UID vazio', () => {
    const backing = new Map<string, string>();
    const fakeStorage: StorageLike = {
      getItem: (k) => backing.get(k) ?? null,
      setItem: (k, v) => { backing.set(k, v); },
      removeItem: (k) => { backing.delete(k); },
    };

    assert.equal(getUserScopedCacheKey('', 'project'), null);
    assert.equal(writeUserScopedCache('', 'project', { pieceName: 'Invalido' }, fakeStorage), false);

    assert.equal(writeUserScopedCache('uid-A', 'project', { pieceName: 'Peça A' }, fakeStorage), true);
    assert.equal(writeUserScopedCache('uid-B', 'project', { pieceName: 'Peça B' }, fakeStorage), true);

    const readA = readUserScopedCache<{ pieceName: string }>('uid-A', 'project', { pieceName: 'Default' }, fakeStorage);
    const readB = readUserScopedCache<{ pieceName: string }>('uid-B', 'project', { pieceName: 'Default' }, fakeStorage);
    const readC = readUserScopedCache<{ pieceName: string }>('uid-C', 'project', { pieceName: 'Default' }, fakeStorage);

    assert.equal(readA.pieceName, 'Peça A');
    assert.equal(readB.pieceName, 'Peça B');
    assert.equal(readC.pieceName, 'Default');
  });

  // ------------------------------------------------------------------
  // 9. Seletor Gemini (Referência vs Confirmada) e Diagnóstico sem Segredos
  // ------------------------------------------------------------------
  console.log('\n9. Diagnóstico Gemini (Referência vs API Confirmada) sem Expor Segredos');

  await runTest('Catálogo distingue isReferenceOnly/connectionStatus e sanitiza segredos em diagnósticos', async () => {
    setAiModelCatalogTestOverride({
      source: 'verified_catalog',
      apiKeyConfigured: false,
      models: [
        {
          id: 'gemini-4-hydrogen',
          displayName: 'Gemini 4 Hydrogen',
          description: 'Ref',
          source: 'verified_catalog',
          isNeon: false,
          supportsGenerateContent: true,
        },
      ],
    });
    const refCat = await getAiModelsCatalog(false);
    assert.equal(refCat.isReferenceOnly, true);
    assert.equal(refCat.connectionStatus, 'unconfigured');

    setAiModelCatalogTestOverride({
      source: 'provider_api',
      apiKeyConfigured: true,
      models: [
        {
          id: 'gemini-4-hydrogen',
          displayName: 'Gemini 4 Hydrogen',
          description: 'Live',
          source: 'provider_api',
          isNeon: false,
          supportsGenerateContent: true,
        },
      ],
    });
    const liveCat = await getAiModelsCatalog(false);
    assert.equal(liveCat.isReferenceOnly, false);
    assert.equal(liveCat.connectionStatus, 'confirmed_api');
    setAiModelCatalogTestOverride(null);

    const sanitized = sanitizeDiagnosticMessage(
      'Erro usando AIzaSyDummySecretValue123456789012345 e APP_USR-999999999-token e Bearer abc.def.ghi'
    );
    assert.equal(sanitized.includes('AIzaSyDummy'), false);
    assert.equal(sanitized.includes('APP_USR-999999'), false);
    assert.equal(sanitized.includes('abc.def.ghi'), false);

    const diags = getEnvironmentDiagnostics('unconfigured');
    const serialized = JSON.stringify(diags);
    assert.equal(serialized.includes('AIza'), false, 'Diagnóstico nunca deve expor chaves Gemini');
    assert.equal(serialized.includes('APP_USR-'), false, 'Diagnóstico nunca deve expor tokens Mercado Pago');
  });

  console.log(`\n=== Resumo: ${passed} passou(aram), ${failed} falhou(aram) ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch(err => {
  console.error('Erro inesperado na suíte de regressão:', err);
  process.exit(1);
});
