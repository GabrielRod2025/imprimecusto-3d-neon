import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Bot,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Eye,
  EyeOff,
  FileText,
  Edit3,
  Save,
  Wand2,
  RefreshCw,
  ExternalLink,
  Layers,
  Tag,
  Check,
  ChevronRight,
  ShieldAlert,
  Info,
  Copy,
  Filter,
} from 'lucide-react';
import {
  MercadoLivreListing,
  MercadoLivreBotListingAudit,
  MercadoLivreBotCategoryField,
  MercadoLivreBotStoreScanItem,
} from '../types';
import { MercadoLivreProductVideoCreator } from './MercadoLivreProductVideoCreator';

interface MercadoLivreIndexationBotProps {
  listings: MercadoLivreListing[];
  activeAccountId: string;
  selectedListing?: MercadoLivreListing | null;
  isModal?: boolean;
  embeddedInDetailModal?: boolean;
  onCloseModal?: () => void;
  safeToast: (msg: string) => void;
  onListingUpdated?: () => void;
}

export const MercadoLivreIndexationBot: React.FC<MercadoLivreIndexationBotProps> = ({
  listings,
  activeAccountId,
  selectedListing,
  isModal = false,
  embeddedInDetailModal = false,
  onCloseModal,
  safeToast,
  onListingUpdated,
}) => {
  const [targetListingId, setTargetListingId] = useState<string>(
    selectedListing?.id || listings[0]?.id || ''
  );
  const [audit, setAudit] = useState<MercadoLivreBotListingAudit | null>(null);
  const [loadingAudit, setLoadingAudit] = useState<boolean>(false);
  const [storeScan, setStoreScan] = useState<MercadoLivreBotStoreScanItem[]>([]);
  const [loadingScan, setLoadingScan] = useState<boolean>(false);

  // Editable states for Title, Description, and Category Fields (Apparent + Hidden)
  const [editedTitle, setEditedTitle] = useState<string>('');
  const [editedDescription, setEditedDescription] = useState<string>('');
  const [editedAttributes, setEditedAttributes] = useState<Record<string, string>>({});

  // Filtering inside Category Attributes table
  const [fieldFilter, setFieldFilter] = useState<'all' | 'missing' | 'aparente' | 'oculto' | 'filled'>('all');
  const [fieldSearch, setFieldSearch] = useState<string>('');
  const [activeWorkspaceSection, setActiveWorkspaceSection] = useState<
    'diagnostico_campos' | 'titulo_descricao' | 'todos_campos_categoria'
  >('todos_campos_categoria');

  // Saving state
  const [savingAll, setSavingAll] = useState<boolean>(false);
  const [savingTitleOnly, setSavingTitleOnly] = useState<boolean>(false);
  const [savingDescOnly, setSavingDescOnly] = useState<boolean>(false);
  const [saveReport, setSaveReport] = useState<string | null>(null);

  useEffect(() => {
    if (selectedListing?.id) {
      setTargetListingId(selectedListing.id);
    } else if (!targetListingId && listings.length > 0) {
      setTargetListingId(listings[0].id);
    }
  }, [selectedListing?.id, listings]);

  useEffect(() => {
    if (!isModal && !embeddedInDetailModal && activeAccountId) {
      fetchStoreScan();
    }
  }, [activeAccountId, isModal, embeddedInDetailModal]);

  useEffect(() => {
    if (targetListingId) {
      fetchListingAudit(targetListingId);
    }
  }, [targetListingId, activeAccountId]);

  const fetchStoreScan = async () => {
    setLoadingScan(true);
    try {
      const res = await apiFetch(
        `/api/admin/mercadolivre/bot-store-scan?accountId=${encodeURIComponent(activeAccountId)}`
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.items)) {
        setStoreScan(data.items);
      }
    } catch (e) {
      console.warn('[BOT Scan] Error:', e);
    } finally {
      setLoadingScan(false);
    }
  };

  const fetchListingAudit = async (listingId: string) => {
    if (!listingId) return;
    setLoadingAudit(true);
    setSaveReport(null);
    try {
      const res = await apiFetch(
        `/api/admin/mercadolivre/bot-audit/${encodeURIComponent(listingId)}?accountId=${encodeURIComponent(
          activeAccountId
        )}`
      );
      const data = await res.json();
      if (data.success && data.audit) {
        const a: MercadoLivreBotListingAudit = data.audit;
        setAudit(a);
        setEditedTitle(a.title || '');
        setEditedDescription(a.description || '');
        const attrMap: Record<string, string> = {};
        for (const f of a.fields) {
          attrMap[f.id] = f.currentValue || '';
        }
        setEditedAttributes(attrMap);
      }
    } catch (e: any) {
      safeToast(e.message || 'Erro ao analisar anúncio no BOT.');
    } finally {
      setLoadingAudit(false);
    }
  };

  const handleFieldChange = (fieldId: string, val: string) => {
    setEditedAttributes(prev => ({
      ...prev,
      [fieldId]: val,
    }));
  };

  const [savingSingleFieldId, setSavingSingleFieldId] = useState<string | null>(null);

  const handleApplyBotSuggestionForField = (field: MercadoLivreBotCategoryField, customVal?: string) => {
    const valToUse = customVal ?? field.botSuggestedValue;
    setEditedAttributes(prev => ({
      ...prev,
      [field.id]: valToUse,
    }));
    safeToast(`Campo "${field.name}" preenchido com "${valToUse}"!`);
  };

  const handleSaveSingleField = async (fieldId: string, fieldName: string) => {
    if (!audit) return;
    const val = (editedAttributes[fieldId] ?? '').trim();
    if (!val) {
      safeToast(`Digite um valor manual ou selecione uma sugestão semântica para "${fieldName}".`);
      return;
    }
    setSavingSingleFieldId(fieldId);
    try {
      const res = await apiFetch('/api/admin/mercadolivre/bot-update-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          listingId: audit.listingId,
          attributes: [{ id: fieldId, name: fieldName, valueName: val }],
        }),
      });
      const json = await res.json();
      if (json.success) {
        if (json.audit) setAudit(json.audit);
        safeToast(`Campo "${fieldName}" salvo com "${val}" na Ficha Técnica!`);
        onListingUpdated?.();
      } else {
        throw new Error(json.error || 'Falha ao salvar campo.');
      }
    } catch (e: any) {
      safeToast(e.message || 'Erro ao salvar campo na Ficha Técnica.');
    } finally {
      setSavingSingleFieldId(null);
    }
  };

  const handleAutoFillAllMissingFields = () => {
    if (!audit) return;
    const nextAttrs = { ...editedAttributes };
    let filledNow = 0;
    for (const f of audit.fields) {
      const curr = (nextAttrs[f.id] || '').trim();
      if (!curr && !f.readOnly && f.botSuggestedValue) {
        nextAttrs[f.id] = f.botSuggestedValue;
        filledNow++;
      }
    }
    setEditedAttributes(nextAttrs);
    if (!editedDescription.trim() && audit.botSuggestedDescription) {
      setEditedDescription(audit.botSuggestedDescription);
    }
    if (audit.botSuggestedTitle && editedTitle === audit.title) {
      setEditedTitle(audit.botSuggestedTitle);
    }
    safeToast(
      `BOT preencheu automaticamente ${filledNow} campos faltantes (aparentes e ocultos) + sugestão de título e descrição!`
    );
  };

  const handleSaveTitleOnly = async () => {
    if (!audit) return;
    if (!editedTitle.trim()) {
      safeToast('O título do anúncio não pode ficar vazio.');
      return;
    }
    setSavingTitleOnly(true);
    setSaveReport(null);
    try {
      const res = await apiFetch('/api/admin/mercadolivre/bot-update-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          listingId: audit.listingId,
          title: editedTitle.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        if (json.audit) setAudit(json.audit);
        setSaveReport(json.summaryMessage || 'Título do anúncio atualizado com sucesso!');
        safeToast(`Título do anúncio ${audit.listingId} atualizado!`);
        onListingUpdated?.();
      } else {
        throw new Error(json.error || 'Falha ao salvar título.');
      }
    } catch (e: any) {
      safeToast(e.message || 'Erro ao atualizar título.');
    } finally {
      setSavingTitleOnly(false);
    }
  };

  const handleSaveDescriptionOnly = async () => {
    if (!audit) return;
    if (!editedDescription.trim()) {
      safeToast('Digite ou gere um texto de descrição antes de salvar.');
      return;
    }
    setSavingDescOnly(true);
    setSaveReport(null);
    try {
      const res = await apiFetch('/api/admin/mercadolivre/bot-update-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          listingId: audit.listingId,
          description: editedDescription.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        if (json.audit) setAudit(json.audit);
        setSaveReport(json.summaryMessage || 'Descrição atualizada com sucesso no Mercado Livre!');
        safeToast(`Descrição do anúncio ${audit.listingId} salva com sucesso!`);
        onListingUpdated?.();
        if (!isModal) fetchStoreScan();
      } else {
        throw new Error(json.error || 'Falha ao salvar descrição.');
      }
    } catch (e: any) {
      safeToast(e.message || 'Erro ao atualizar descrição.');
    } finally {
      setSavingDescOnly(false);
    }
  };

  const handleSaveAllBotChanges = async () => {
    if (!audit) return;
    setSavingAll(true);
    setSaveReport(null);
    try {
      const attributesPayload = audit.fields
        .filter(f => !f.readOnly)
        .map(f => ({
          id: f.id,
          name: f.name,
          valueName: (editedAttributes[f.id] ?? '').trim() || null,
        }))
        .filter(a => a.valueName !== null);

      const res = await apiFetch('/api/admin/mercadolivre/bot-update-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          listingId: audit.listingId,
          title: editedTitle.trim() || audit.title,
          description: editedDescription.trim() || undefined,
          attributes: attributesPayload,
        }),
      });
      const json = await res.json();
      if (json.success) {
        if (json.audit) {
          setAudit(json.audit);
          const nextMap: Record<string, string> = {};
          for (const f of json.audit.fields) {
            nextMap[f.id] = f.currentValue || '';
          }
          setEditedAttributes(nextMap);
        }
        setSaveReport(
          json.summaryMessage ||
            'Título, Descrição e Ficha Técnica (Campos Aparentes e Ocultos) sincronizados com sucesso!'
        );
        safeToast(`Anúncio ${audit.listingId} atualizado com sucesso pelo BOT!`);
        onListingUpdated?.();
        if (!isModal) fetchStoreScan();
      } else {
        throw new Error(json.error || 'Erro ao salvar alterações do BOT.');
      }
    } catch (e: any) {
      safeToast(e.message || 'Erro ao aplicar alterações.');
    } finally {
      setSavingAll(false);
    }
  };

  const filteredFields = useMemo(() => {
    if (!audit) return [];
    return audit.fields.filter(f => {
      const currentVal = (editedAttributes[f.id] ?? f.currentValue ?? '').trim();
      const isCurrentlyFilled = currentVal.length > 0;

      if (fieldFilter === 'missing' && isCurrentlyFilled) return false;
      if (fieldFilter === 'filled' && !isCurrentlyFilled) return false;
      if (fieldFilter === 'aparente' && f.visibility !== 'aparente') return false;
      if (fieldFilter === 'oculto' && f.visibility !== 'oculto') return false;

      if (fieldSearch.trim()) {
        const q = fieldSearch.trim().toLowerCase();
        return (
          f.name.toLowerCase().includes(q) ||
          f.id.toLowerCase().includes(q) ||
          (f.groupName || '').toLowerCase().includes(q) ||
          currentVal.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [audit, editedAttributes, fieldFilter, fieldSearch]);

  // Live dynamic counts as user edits fields
  const liveStats = useMemo(() => {
    if (!audit) {
      return {
        total: 0,
        filled: 0,
        missing: 0,
        apparentTotal: 0,
        apparentFilled: 0,
        apparentMissing: 0,
        hiddenTotal: 0,
        hiddenFilled: 0,
        hiddenMissing: 0,
      };
    }
    let apparentTotal = 0;
    let apparentFilled = 0;
    let hiddenTotal = 0;
    let hiddenFilled = 0;

    for (const f of audit.fields) {
      const val = (editedAttributes[f.id] ?? f.currentValue ?? '').trim();
      const filled = val.length > 0;
      if (f.visibility === 'aparente') {
        apparentTotal++;
        if (filled) apparentFilled++;
      } else {
        hiddenTotal++;
        if (filled) hiddenFilled++;
      }
    }

    return {
      total: audit.fields.length,
      filled: apparentFilled + hiddenFilled,
      missing: audit.fields.length - (apparentFilled + hiddenFilled),
      apparentTotal,
      apparentFilled,
      apparentMissing: apparentTotal - apparentFilled,
      hiddenTotal,
      hiddenFilled,
      hiddenMissing: hiddenTotal - hiddenFilled,
    };
  }, [audit, editedAttributes]);

  const content = (
    <div className="space-y-6">
      {/* TOP BANNER: BOT DE ANÁLISE DE INDEXAÇÃO & CAMPOS DA CATEGORIA */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-amber-950/40 border border-indigo-500/30 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/20">
              <Bot className="w-7 h-7 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                  BOT Analisador de Indexação & Campos da Categoria (Aparentes + Ocultos)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-400/20 text-amber-300 border border-amber-400/40">
                  API Oficial Mercado Livre
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                O BOT inspeciona cada anúncio comparando com <strong>100% dos Campos da Categoria</strong> do Mercado Livre (tanto os <strong>Campos Aparentes</strong> visíveis na Ficha Técnica quanto os <strong>Campos Ocultos</strong> usados pelo algoritmo de busca e Google Shopping), informa exatamente <strong>o que falta preencher</strong> e permite alterar o <strong>Título do Anúncio</strong> e o <strong>Texto da Descrição</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoFillAllMissingFields}
              disabled={loadingAudit || !audit}
              className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              <span>Auto-Preencher Todos os Faltantes com BOT</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAllBotChanges}
              disabled={savingAll || loadingAudit || !audit}
              className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {savingAll ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Salvando no ML...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Salvar Tudo no Mercado Livre</span>
                </>
              )}
            </button>

            {isModal && onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition cursor-pointer"
                title="Fechar janela do BOT"
              >
                <XCircle className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Seletor rápido de Anúncio para Análise do BOT (oculto quando já aberto dentro de um anúncio específico) */}
        {!embeddedInDetailModal && listings.length > 1 && (
          <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="text-xs font-bold text-amber-300 whitespace-nowrap">
                Anúncio em Análise pelo BOT:
              </span>
              <select
                value={targetListingId}
                onChange={e => setTargetListingId(e.target.value)}
                className="flex-1 bg-slate-950/90 text-white text-xs font-bold px-3 py-2 rounded-xl border border-indigo-500/40 focus:outline-none focus:border-amber-400 truncate"
              >
                {listings.map((item, idx) => (
                  <option key={item.id} value={item.id} className="bg-slate-900 text-white">
                    #{idx + 1} • {item.id} — {item.title} (SKU: {item.sku || item.id})
                  </option>
                ))}
              </select>
            </div>

            {audit && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-mono">
                  Categoria: <strong className="text-amber-300">{audit.categoryId}</strong> ({audit.categoryName})
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-200 font-bold">
                  Score Indexação: {audit.indexingScore}/100
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* STORE-WIDE BOT SCAN CARDS (When viewing in main tab) */}
      {!isModal && !embeddedInDetailModal && storeScan.length > 0 && (
        <div className="bg-white/[0.02] border border-white/10 rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <h4 className="text-xs sm:text-sm font-bold text-white">
                Varredura do BOT em Todos os Anúncios da Loja ({storeScan.length} anúncios verificados)
              </h4>
            </div>
            <span className="text-[11px] text-slate-400">
              Clique em qualquer anúncio abaixo para abrir seus campos aparentes, ocultos, título e descrição
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
            {storeScan.map(scan => {
              const isSelected = scan.listingId === targetListingId;
              return (
                <div
                  key={scan.listingId}
                  onClick={() => setTargetListingId(scan.listingId)}
                  className={`p-3.5 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-amber-500/15 border-amber-400 shadow-md shadow-amber-500/10'
                      : 'bg-black/40 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={scan.thumbnail}
                      alt={scan.title}
                      className="w-11 h-11 rounded-xl object-cover bg-black border border-white/10 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-mono font-bold text-amber-300">
                          {scan.listingId} • SKU {scan.sku}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                            scan.indexingScore >= 80
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : scan.indexingScore >= 60
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          Indexação {scan.indexingScore}%
                        </span>
                      </div>
                      <p className="text-xs font-bold text-white truncate mt-0.5">{scan.title}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[10px] text-center">
                    <div className="p-1.5 rounded-lg bg-white/[0.03] border border-white/5">
                      <span className="text-slate-400 block">Aparentes</span>
                      <span className="font-bold text-sky-300">
                        {scan.apparentFilledCount}/{scan.apparentFieldsCount}
                      </span>
                      {scan.apparentMissingCount > 0 && (
                        <span className="text-[9px] text-amber-400 block">
                          Faltam {scan.apparentMissingCount}
                        </span>
                      )}
                    </div>
                    <div className="p-1.5 rounded-lg bg-white/[0.03] border border-white/5">
                      <span className="text-slate-400 block">Ocultos Cat.</span>
                      <span className="font-bold text-purple-300">
                        {scan.hiddenFilledCount}/{scan.hiddenFieldsCount}
                      </span>
                      {scan.hiddenMissingCount > 0 && (
                        <span className="text-[9px] text-amber-400 block">
                          Faltam {scan.hiddenMissingCount}
                        </span>
                      )}
                    </div>
                    <div className="p-1.5 rounded-lg bg-white/[0.03] border border-white/5">
                      <span className="text-slate-400 block">Descrição</span>
                      {scan.hasDescription ? (
                        <span className="font-bold text-emerald-400">{scan.descriptionCharCount} car.</span>
                      ) : (
                        <span className="font-bold text-rose-400">Vazia (0)</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {saveReport && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-between gap-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-bold">{saveReport}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveReport(null)}
            className="text-emerald-300 hover:text-white text-[11px] underline"
          >
            Ocultar
          </button>
        </div>
      )}

      {loadingAudit || !audit ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 bg-white/[0.02] border border-white/10 rounded-3xl">
          <RefreshCw className="w-8 h-8 animate-spin text-amber-400" />
          <p className="text-xs font-bold text-slate-300">
            O BOT está inspecionando todos os campos aparentes e ocultos da categoria no Mercado Livre...
          </p>
        </div>
      ) : (
        <>
          {/* SUMMARY METRICS OF APPARENT & HIDDEN CATEGORY FIELDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 min-w-0 overflow-hidden">
              <span className="text-[10px] text-slate-400 block truncate">Total Campos Categoria</span>
              <span className="text-xl font-black text-white">{liveStats.total}</span>
              <span className="text-[10px] text-indigo-300 block mt-0.5 truncate">{audit.categoryName}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30">
              <div className="flex items-center justify-between text-[10px] text-sky-300 font-bold">
                <span>Campos Aparentes</span>
                <Eye className="w-3.5 h-3.5" />
              </div>
              <span className="text-xl font-black text-white">
                {liveStats.apparentFilled}/{liveStats.apparentTotal}
              </span>
              <span className="text-[10px] text-sky-300 block mt-0.5">
                {liveStats.apparentMissing > 0
                  ? `Faltam ${liveStats.apparentMissing} aparentes`
                  : '100% preenchidos'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30">
              <div className="flex items-center justify-between text-[10px] text-purple-300 font-bold">
                <span>Campos Ocultos</span>
                <EyeOff className="w-3.5 h-3.5" />
              </div>
              <span className="text-xl font-black text-white">
                {liveStats.hiddenFilled}/{liveStats.hiddenTotal}
              </span>
              <span className="text-[10px] text-purple-300 block mt-0.5">
                {liveStats.hiddenMissing > 0
                  ? `Faltam ${liveStats.hiddenMissing} ocultos`
                  : '100% preenchidos'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30">
              <span className="text-[10px] text-amber-300 font-bold block">Faltam Preencher</span>
              <span className="text-xl font-black text-amber-400">{liveStats.missing}</span>
              <span className="text-[10px] text-amber-200 block mt-0.5">
                {audit.actionableMissingCount} editáveis agora
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
              <span className="text-[10px] text-slate-400 block">Título do Anúncio</span>
              <span className="text-xl font-black text-white">{editedTitle.length}/60</span>
              <span className="text-[10px] text-emerald-400 block mt-0.5">
                {60 - editedTitle.length} car. livres
              </span>
            </div>

            <div
              className={`p-3.5 rounded-2xl border ${
                editedDescription.trim().length === 0
                  ? 'bg-rose-500/15 border-rose-500/50'
                  : 'bg-emerald-500/10 border-emerald-500/30'
              }`}
            >
              <span className="text-[10px] text-slate-300 font-bold block">Texto da Descrição</span>
              <span
                className={`text-xl font-black ${
                  editedDescription.trim().length === 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {editedDescription.trim().length === 0
                  ? 'VAZIA'
                  : `${editedDescription.trim().length} car.`}
              </span>
              <span
                className={`text-[10px] block mt-0.5 ${
                  editedDescription.trim().length === 0 ? 'text-rose-300 font-bold' : 'text-emerald-300'
                }`}
              >
                {editedDescription.trim().length === 0 ? 'Falta preencher!' : 'Preenchida'}
              </span>
            </div>
          </div>

          {/* PAINEL DE SEMÂNTICA DO TÍTULO & BUSCA DAS MELHORES PALAVRAS PARA FICHA TÉCNICA */}
          {audit.titleSemanticProfile && (
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-indigo-950/60 via-slate-900/90 to-amber-950/30 border border-indigo-500/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <h4 className="text-xs sm:text-sm font-black text-white">
                    Motor Semântico do Título & Busca de Palavras para Ficha Técnica
                  </h4>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  100% Relacionado ao Título: &ldquo;{audit.title}&rdquo;
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
                    Palavras Semânticas Extraídas do Título do Produto:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {audit.titleSemanticProfile.semanticKeywordsFromTitle.map((kw, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 font-mono text-[11px] font-bold"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 block">
                    Melhores Palavras Buscadas no Mercado Livre para esta Semântica:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {audit.titleSemanticProfile.marketSearchBestWords.map((mw, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-200 font-mono text-[11px] font-semibold"
                      >
                        {mw}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ESTÚDIO DE CRIAÇÃO DE VÍDEO COMERCIAL 9:16 (24s • FOTOS REAIS + TÍTULO + ROTEIRO DIRETOR DE PUBLICIDADE) */}
          <MercadoLivreProductVideoCreator
            audit={audit}
            currentTitle={editedTitle || audit.title}
            editedAttributes={editedAttributes}
            safeToast={safeToast}
          />

          {/* SECTION 1: EDITOR DE TÍTULO DO ANÚNCIO E TEXTO DA DESCRIÇÃO */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Card: Alterar o Título do Anúncio */}
            <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-amber-400" />
                    <h4 className="text-sm font-bold text-white">
                      1. Alterar Título do Anúncio (SEO & Indexação)
                    </h4>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      editedTitle.length > 55
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {editedTitle.length}/60 caracteres
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">
                    Título do Anúncio ({audit.listingId}):
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={editedTitle}
                    onChange={e => setEditedTitle(e.target.value)}
                    placeholder="Digite o título do anúncio (até 60 caracteres)..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-amber-500/40 text-white font-bold text-xs sm:text-sm focus:outline-none focus:border-amber-400"
                  />
                </div>

                {/* Diagnóstico do BOT para o Título */}
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-amber-200">
                    <Bot className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{audit.titleDiagnostic}</span>
                  </div>

                  {audit.botSuggestedTitle && audit.botSuggestedTitle !== editedTitle && (
                    <div className="pt-2 border-t border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-[11px]">
                        <span className="text-slate-400 block">Sugestão de Título do BOT:</span>
                        <strong className="text-white font-mono">{audit.botSuggestedTitle}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditedTitle(audit.botSuggestedTitle);
                          safeToast('Título sugerido pelo BOT aplicado no campo!');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] shrink-0 transition cursor-pointer"
                      >
                        Usar Título do BOT
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                <span className="text-[10px] text-slate-400">
                  Categoria: <strong className="text-slate-200">{audit.categoryPath}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleSaveTitleOnly}
                  disabled={savingTitleOnly}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  {savingTitleOnly ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Salvar Novo Título</span>
                </button>
              </div>
            </div>

            {/* Card: Alterar o Texto da Descrição */}
            <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-sky-400" />
                    <h4 className="text-sm font-bold text-white">
                      2. Alterar Texto da Descrição do Anúncio
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditedDescription(audit.botSuggestedDescription);
                        safeToast('Descrição completa com Ficha Técnica gerada pelo BOT!');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>Preencher com Descrição do BOT</span>
                    </button>
                  </div>
                </div>

                {/* Diagnóstico do BOT para a Descrição */}
                <div
                  className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                    editedDescription.trim().length === 0
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : 'bg-sky-500/10 border-sky-500/25 text-sky-200'
                  }`}
                >
                  <Bot className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
                  <span>{audit.descriptionDiagnostic}</span>
                </div>

                <textarea
                  rows={6}
                  value={editedDescription}
                  onChange={e => setEditedDescription(e.target.value)}
                  placeholder="Digite o texto completo da descrição do anúncio ou clique em 'Preencher com Descrição do BOT'..."
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-sky-500/40 text-white text-xs font-mono leading-relaxed focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                <span className="text-[10px] text-slate-400">
                  {editedDescription.trim().length} caracteres no editor
                </span>
                <button
                  type="button"
                  onClick={handleSaveDescriptionOnly}
                  disabled={savingDescOnly}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  {savingDescOnly ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Salvar Texto da Descrição</span>
                </button>
              </div>
            </div>
          </div>

          {/* SECTION 2: DIAGNÓSTICO DO BOT — O QUE FALTA PREENCHER PARA MELHORAR A INDEXAÇÃO */}
          {audit.missingFieldsSummary.length > 0 && (
            <div className="p-5 rounded-3xl bg-amber-500/[0.06] border border-amber-500/30 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-500/20 pb-3">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  <div>
                    <h4 className="text-sm font-black text-white">
                      Diagnóstico do BOT: O que falta preencher neste anúncio ({liveStats.missing} campos faltantes)
                    </h4>
                    <p className="text-[11px] text-amber-200/80">
                      Preencha os campos aparentes e ocultos abaixo para destravar filtros laterais do Mercado Livre e indexação no Google Shopping.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAutoFillAllMissingFields}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Preencher Todos os Faltantes Agora</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {audit.missingFieldsSummary.slice(0, 9).map(item => {
                  const currentVal = (editedAttributes[item.fieldId] || '').trim();
                  const isFilledNow = currentVal.length > 0;
                  const semChoices =
                    item.semanticSuggestions && item.semanticSuggestions.length > 0
                      ? item.semanticSuggestions
                      : [item.suggestedValue];

                  return (
                    <div
                      key={item.fieldId}
                      className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 ${
                        isFilledNow
                          ? 'bg-emerald-500/10 border-emerald-500/30'
                          : 'bg-black/40 border-white/10'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-white truncate">{item.fieldName}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                              item.visibility === 'aparente'
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            }`}
                          >
                            {item.visibility === 'aparente' ? '👁️ Aparente' : '🔒 Oculto'}
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-200">{item.whatIsMissing}</p>

                        {/* Sugestões Semânticas relacionadas ao Título */}
                        <div className="pt-1 space-y-1">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300/90 block">
                            Sugestões Semânticas do Título (clique para usar):
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {semChoices.slice(0, 4).map((sug, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() => {
                                  handleFieldChange(item.fieldId, sug);
                                  safeToast(`Campo "${item.fieldName}" preenchido com "${sug}"!`);
                                }}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-mono transition cursor-pointer border ${
                                  currentVal.toLowerCase() === sug.toLowerCase()
                                    ? 'bg-emerald-500 text-slate-950 font-black border-emerald-300'
                                    : 'bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border-amber-500/30'
                                }`}
                              >
                                + {sug}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Campo de Preenchimento Manual + Botão Salvar */}
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                          Ou preencha manualmente:
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editedAttributes[item.fieldId] ?? ''}
                            onChange={e => handleFieldChange(item.fieldId, e.target.value)}
                            placeholder={`Manual ou sugestão: ${item.suggestedValue}`}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 focus:border-amber-400 text-white text-xs font-mono focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveSingleField(item.fieldId, item.fieldName)}
                            disabled={savingSingleFieldId === item.fieldId}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black shrink-0 transition cursor-pointer flex items-center gap-1 ${
                              isFilledNow
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            }`}
                            title="Salvar este campo na Ficha Técnica"
                          >
                            {savingSingleFieldId === item.fieldId ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Save className="w-3 h-3" />
                            )}
                            <span>Salvar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 3: TODOS OS CAMPOS APARENTES E OCULTOS DA FICHA TÉCNICA (CAMPOS DA CATEGORIA) */}
          <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-400" />
                  <h4 className="text-sm sm:text-base font-black text-white">
                    3. Todos os Campos Aparentes e Ocultos da Ficha Técnica — Campos da Categoria ({audit.categoryId})
                  </h4>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Exibindo todos os <strong>{liveStats.total} atributos oficiais da categoria {audit.categoryName}</strong>: <strong>{liveStats.apparentTotal} Campos Aparentes</strong> (visíveis na página do produto) e <strong>{liveStats.hiddenTotal} Campos Ocultos</strong> (metadados internos de indexação, cubagem, GTIN, SKU e catálogo).
                </p>
              </div>

              {/* Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 bg-black/50 p-1.5 rounded-2xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setFieldFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    fieldFilter === 'all'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Todos ({liveStats.total})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldFilter('missing')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    fieldFilter === 'missing'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-amber-300 hover:text-white'
                  }`}
                >
                  ⚠️ Faltantes ({liveStats.missing})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldFilter('aparente')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    fieldFilter === 'aparente'
                      ? 'bg-sky-500 text-slate-950 shadow'
                      : 'text-sky-300 hover:text-white'
                  }`}
                >
                  👁️ Campos Aparentes ({liveStats.apparentTotal})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldFilter('oculto')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    fieldFilter === 'oculto'
                      ? 'bg-purple-500 text-white shadow'
                      : 'text-purple-300 hover:text-white'
                  }`}
                >
                  🔒 Campos Ocultos ({liveStats.hiddenTotal})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldFilter('filled')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    fieldFilter === 'filled'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-emerald-300 hover:text-white'
                  }`}
                >
                  ✓ Preenchidos ({liveStats.filled})
                </button>
              </div>
            </div>

            {/* Search Input inside Category Fields */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fieldSearch}
                  onChange={e => setFieldSearch(e.target.value)}
                  placeholder="Pesquisar atributo aparente ou oculto (ex: Marca, Modelo, GTIN, SKU, Material, Embalagem, INMETRO)..."
                  className="w-full pl-10 pr-4 py-2 bg-black/50 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveAllBotChanges}
                disabled={savingAll}
                className="px-5 py-2 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Todos os Campos + Título e Descrição</span>
              </button>
            </div>

            {/* Complete Category Attributes Table — 100% In-Frame */}
            <div className="border border-white/10 rounded-2xl overflow-hidden bg-black/30">
              <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                <table className="w-full text-left text-xs table-fixed min-w-[680px]">
                  <thead className="sticky top-0 z-10 bg-slate-900 border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-3 px-3 w-[23%]">Campo da Categoria / ID</th>
                      <th className="py-3 px-2.5 w-[13%]">Visibilidade</th>
                      <th className="py-3 px-2.5 w-[12%]">Status</th>
                      <th className="py-3 px-3 w-[28%]">Valor do Campo (Editar / Preencher)</th>
                      <th className="py-3 px-3 w-[24%]">Diagnóstico de Indexação do BOT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredFields.map(field => {
                      const val = editedAttributes[field.id] ?? field.currentValue ?? '';
                      const isFilled = val.trim().length > 0;

                      return (
                        <tr
                          key={field.id}
                          className={`transition ${
                            !isFilled
                              ? 'bg-amber-500/[0.03] hover:bg-amber-500/[0.07]'
                              : 'hover:bg-white/[0.02]'
                          }`}
                        >
                          {/* 1. Field Name & ID */}
                          <td className="py-3 px-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-white">{field.name}</span>
                              {field.required && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                  Obrigatório
                                </span>
                              )}
                              {field.catalogRequired && !field.required && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  Catálogo
                                </span>
                              )}
                              {field.variationAttribute && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-500/20 text-indigo-300">
                                  Variação
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-slate-500">
                              <span>ID: {field.id}</span>
                              <span>•</span>
                              <span>Tipo: {field.valueType}</span>
                              {field.defaultUnit && <span>({field.defaultUnit})</span>}
                            </div>
                          </td>

                          {/* 2. Visibility: Aparente vs Oculto */}
                          <td className="py-3 px-3">
                            {field.visibility === 'aparente' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                <Eye className="w-3 h-3" />
                                <span>Aparente</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                <EyeOff className="w-3 h-3" />
                                <span>Oculto Cat.</span>
                              </span>
                            )}
                          </td>

                          {/* 3. Status */}
                          <td className="py-3 px-3">
                            {isFilled ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Preenchido</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Faltando</span>
                              </span>
                            )}
                          </td>

                          {/* 4. Value Input (Manual) + Title Semantic Suggestions + Official Allowed Values */}
                          <td className="py-3 px-3">
                            <div className="space-y-2">
                              {/* Manual Input Box + Quick Save / Apply Buttons */}
                              <div className="space-y-1">
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                                  Preenchimento Manual ou Edição:
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={val}
                                    onChange={e => handleFieldChange(field.id, e.target.value)}
                                    placeholder={
                                      field.botSuggestedValue
                                        ? `Digite manualmente ou use: ${field.botSuggestedValue}`
                                        : 'Digite o valor manualmente...'
                                    }
                                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-950 border focus:outline-none ${
                                      isFilled
                                        ? 'border-emerald-500/40 text-white focus:border-emerald-400'
                                        : 'border-amber-500/40 text-amber-200 focus:border-amber-400'
                                    }`}
                                  />
                                  {field.botSuggestedValue && val !== field.botSuggestedValue && (
                                    <button
                                      type="button"
                                      onClick={() => handleApplyBotSuggestionForField(field)}
                                      className="px-2 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/40 text-[10px] font-bold shrink-0 transition cursor-pointer"
                                      title={`Preencher com sugestão semântica do BOT: ${field.botSuggestedValue}`}
                                    >
                                      <Wand2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleSaveSingleField(field.id, field.name)}
                                    disabled={savingSingleFieldId === field.id}
                                    className="px-2 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold shrink-0 transition cursor-pointer"
                                    title="Salvar este campo agora no Mercado Livre"
                                  >
                                    {savingSingleFieldId === field.id ? (
                                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Save className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {/* Semantic Suggestions strictly derived from the Product Title & ML Search */}
                              {field.semanticSuggestions && field.semanticSuggestions.length > 0 && (
                                <div className="space-y-1">
                                  <span className="text-[9px] font-bold text-amber-300/90 block">
                                    Sugestões Semânticas do Título:
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1">
                                    {field.semanticSuggestions.slice(0, 5).map((sug, sIdx) => (
                                      <button
                                        key={sIdx}
                                        type="button"
                                        onClick={() => handleApplyBotSuggestionForField(field, sug)}
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono transition cursor-pointer border ${
                                          val.toLowerCase() === sug.toLowerCase()
                                            ? 'bg-amber-400 text-slate-950 font-black border-amber-300'
                                            : 'bg-amber-500/10 hover:bg-amber-500/25 text-amber-200 border-amber-500/30'
                                        }`}
                                      >
                                        + {sug}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Quick selector if field has official allowed values */}
                              {field.allowedValues && field.allowedValues.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="text-[9px] text-slate-500">Opções Categoria ML:</span>
                                  {field.allowedValues.slice(0, 5).map(opt => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleFieldChange(field.id, opt.name)}
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono transition cursor-pointer ${
                                        val.toLowerCase() === opt.name.toLowerCase()
                                          ? 'bg-indigo-500 text-white font-bold'
                                          : 'bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {opt.name}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* 5. BOT Diagnostic & Indexing Impact */}
                          <td className="py-3 px-3.5">
                            <p
                              className={`text-[11px] font-semibold ${
                                isFilled ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {isFilled
                                ? `✓ Campo configurado com "${val}".`
                                : field.whatIsMissingExplanation}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                              {field.indexingImpact}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in overflow-y-auto">
        <div className="w-full max-w-6xl max-h-[94vh] flex flex-col bg-slate-950 border border-indigo-500/40 rounded-3xl shadow-2xl overflow-hidden my-auto">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">{content}</div>
        </div>
      </div>
    );
  }

  return content;
};
