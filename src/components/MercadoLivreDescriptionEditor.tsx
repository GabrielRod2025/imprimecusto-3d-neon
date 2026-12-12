import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect } from 'react';
import {
  FileText,
  Sparkles,
  Send,
  Copy,
  Check,
  RotateCcw,
  AlertCircle,
  ExternalLink,
  ArrowDown,
  ArrowUp,
  Loader2,
  CheckCircle2,
  Info,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { MercadoLivreListing, MercadoLivreAiListingAudit } from '../types';

interface MercadoLivreDescriptionEditorProps {
  listing: MercadoLivreListing;
  aiAudit: MercadoLivreAiListingAudit | null;
  loadingAi?: boolean;
  onRefreshAi?: () => void;
  safeToast: (msg: string) => void;
  onListingUpdated?: (updatedListing: MercadoLivreListing) => void;
}

export const MercadoLivreDescriptionEditor: React.FC<MercadoLivreDescriptionEditorProps> = ({
  listing,
  aiAudit,
  loadingAi = false,
  onRefreshAi,
  safeToast,
  onListingUpdated,
}) => {
  // Default fallback description if listing has none
  const initialOriginal = listing.description || `PRODUTO FABRICADO EM IMPRESSÃO 3D DE ALTA PRECISÃO

${listing.title}

Destaques do Produto:
- Produzido com filamento premium de primeira linha (PLA / PETG).
- Acabamento fino com excelente detalhamento de camadas e alta resistência estrutural.
- Design moderno, funcional e exclusivo.

Especificações Técnicas:
- Tecnologia de Fabricação: FDM (Fused Deposition Modeling)
- Material: Termoplástico de engenharia de alta qualidade
- Conteúdo da Embalagem: 1x ${listing.title}

Cuidados de Conservação:
- Não expor a temperaturas superiores a 60°C ou à radiação solar contínua por longos períodos.
- Para limpeza, utilizar pano macio levemente umedecido em água.

Envio rápido e seguro via Mercado Envios com embalagem reforçada e nota fiscal!
Ficou com alguma dúvida? Envie sua pergunta abaixo no campo de perguntas.`;

  const [originalText, setOriginalText] = useState<string>(initialOriginal);
  const [initialSavedText, setInitialSavedText] = useState<string>(initialOriginal);
  const [aiText, setAiText] = useState<string>('');

  const [isSavingOriginal, setIsSavingOriginal] = useState<boolean>(false);
  const [isSavingAi, setIsSavingAi] = useState<boolean>(false);
  const [copiedOriginal, setCopiedOriginal] = useState<boolean>(false);
  const [copiedAi, setCopiedAi] = useState<boolean>(false);

  const [syncSuccess, setSyncSuccess] = useState<{
    time: string;
    message: string;
    source: 'original' | 'ai';
  } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Sync state when listing prop changes
  useEffect(() => {
    if (listing.description) {
      setOriginalText(listing.description);
      setInitialSavedText(listing.description);
    } else {
      // Try to fetch live description from backend if not in listing
      fetchLiveDescription();
    }
  }, [listing.id]);

  // Sync AI text when AI audit completes
  useEffect(() => {
    if (aiAudit?.descriptionOptimization?.suggestedDescription) {
      setAiText(aiAudit.descriptionOptimization.suggestedDescription);
    }
  }, [aiAudit?.descriptionOptimization?.suggestedDescription]);

  const fetchLiveDescription = async () => {
    try {
      const res = await apiFetch(`/api/admin/mercadolivre/description/${listing.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.description && data.description.trim() !== '') {
          setOriginalText(data.description);
          setInitialSavedText(data.description);
        }
      }
    } catch {
      // Silent fail, use default template
    }
  };

  const handleCopyText = (text: string, type: 'original' | 'ai') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'original') {
        setCopiedOriginal(true);
        setTimeout(() => setCopiedOriginal(false), 2000);
        safeToast('Texto da descrição original copiado!');
      } else {
        setCopiedAi(true);
        setTimeout(() => setCopiedAi(false), 2000);
        safeToast('Sugestão de descrição da IA copiada!');
      }
    }
  };

  const handleResetOriginal = () => {
    setOriginalText(initialSavedText);
    safeToast('Descrição original restaurada para a versão salva.');
  };

  const handleCopyAiToOriginal = () => {
    if (!aiText.trim()) {
      safeToast('Nenhuma sugestão da IA disponível para copiar.');
      return;
    }
    setOriginalText(aiText);
    safeToast('Sugestão da IA transferida para o campo da Descrição Original!');
  };

  const handleCopyOriginalToAi = () => {
    if (!originalText.trim()) {
      safeToast('A descrição original está vazia.');
      return;
    }
    setAiText(originalText);
    safeToast('Texto original transferido para o campo de edição da IA!');
  };

  const handleSendToMercadoLivre = async (textToSend: string, source: 'original' | 'ai') => {
    const clean = (textToSend || '').trim();
    if (!clean) {
      safeToast('O texto da descrição não pode estar vazio para envio ao Mercado Livre.');
      return;
    }

    if (source === 'original') {
      setIsSavingOriginal(true);
    } else {
      setIsSavingAi(true);
    }
    setSyncError(null);

    try {
      const res = await apiFetch('/api/admin/mercadolivre/update-description', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          listingId: listing.id,
          description: clean,
        }),
      });

      const data = await res.json();

      if (data.success) {
        const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const successMsg = data.message || `Descrição do anúncio ${listing.id} atualizada com sucesso no Mercado Livre!`;
        
        setSyncSuccess({
          time,
          message: successMsg,
          source,
        });

        // Update the active original text to this newly confirmed text
        setOriginalText(clean);
        setInitialSavedText(clean);

        // Update parent listing state so other views reflect the change immediately
        if (onListingUpdated) {
          onListingUpdated({
            ...listing,
            description: clean,
          });
        }

        safeToast(`✅ Sucesso! Descrição atualizada no Mercado Livre (${listing.id}).`);
      } else {
        throw new Error(data.error || 'A API do Mercado Livre rejeitou a atualização.');
      }
    } catch (err: any) {
      console.error('Failed to update description on ML:', err);
      const msg = err.message || 'Erro ao conectar à API do Mercado Livre.';
      setSyncError(msg);
      safeToast(`Erro na atualização: ${msg}`);
    } finally {
      if (source === 'original') {
        setIsSavingOriginal(false);
      } else {
        setIsSavingAi(false);
      }
    }
  };

  const isOriginalDirty = originalText !== initialSavedText;

  return (
    <div className="space-y-6" id="mercadolivre-description-editor-container">
      {/* Top Header & API Details */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-slate-900/90 via-slate-900/60 to-purple-950/40 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center justify-center shrink-0 shadow-inner">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-black text-white tracking-tight">
                Editor & Sincronizador de Descrição no Mercado Livre
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                PUT /items/{listing.id}/description
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                listing.status === 'active'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                {listing.status === 'active' ? '● Anúncio Ativo' : '● Anúncio Pausado'}
              </span>
            </div>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Altere o texto da descrição original ou aprimore com a sugestão de alta conversão gerada pela Inteligência Artificial.
              Ambas as caixas podem ser editadas livremente e enviadas diretamente para a API do Mercado Livre com um clique.
            </p>
          </div>
        </div>

        <a
          href={listing.permalink}
          target="_blank"
          rel="noreferrer"
          className="px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl text-xs font-semibold border border-white/10 flex items-center gap-1.5 transition shrink-0 self-start md:self-auto"
          title="Ver anúncio oficial no Mercado Livre"
        >
          <span>Abrir no Mercado Livre</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Sync Success Notification Banner */}
      {syncSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3 animate-in fade-in duration-300 shadow-lg">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-300">
                Descrição Sincronizada com Sucesso no Mercado Livre!
              </span>
              <span className="text-[10px] text-emerald-400/80 font-mono">
                Às {syncSuccess.time} ({syncSuccess.source === 'original' ? 'via Descrição Original' : 'via Sugestão da IA'})
              </span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              {syncSuccess.message}
            </p>
          </div>
        </div>
      )}

      {/* Sync Error Notification Banner */}
      {syncError && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3 shadow-lg">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <span className="text-xs font-bold text-rose-300">
              Falha ao atualizar descrição no Mercado Livre
            </span>
            <p className="text-xs text-rose-200 leading-relaxed">
              {syncError}
            </p>
          </div>
        </div>
      )}

      {/* CARD 1: DESCRIÇÃO ORIGINAL DO ANÚNCIO (ATUAL / EDITÁVEL) */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center font-bold text-xs">
              1
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white">
                  Descrição Original do Anúncio (Ativa no Mercado Livre)
                </h4>
                {isOriginalDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Modificado
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Texto publicado atualmente no anúncio. Você pode editar qualquer parte diretamente abaixo.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {isOriginalDirty && (
              <button
                type="button"
                onClick={handleResetOriginal}
                className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl text-xs transition flex items-center gap-1 border border-white/5 cursor-pointer"
                title="Desfazer alterações e voltar ao texto original salvo"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restaurar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCopyText(originalText, 'original')}
              className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 border border-white/10 cursor-pointer"
            >
              {copiedOriginal ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedOriginal ? 'Copiado!' : 'Copiar'}</span>
            </button>
          </div>
        </div>

        {/* Textarea for Original Description */}
        <div className="space-y-1.5">
          <textarea
            id="ml-original-description-textarea"
            value={originalText}
            onChange={(e) => setOriginalText(e.target.value)}
            rows={8}
            placeholder="Digite ou edite a descrição original do anúncio aqui..."
            className="w-full p-4 rounded-2xl bg-black/60 border border-white/15 text-slate-200 placeholder-slate-500 font-mono text-xs leading-relaxed focus:border-sky-500 focus:ring-1 focus:ring-sky-500/50 focus:outline-none transition resize-y shadow-inner"
          />

          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 font-mono">
            <span>
              {originalText.length} caracteres • {originalText.split(/\s+/).filter(Boolean).length} palavras • {originalText.split('\n').length} linhas
            </span>
            <span className="text-slate-400">
              {originalText.trim() ? 'Pronto para sincronização' : 'Aviso: descrição vazia'}
            </span>
          </div>
        </div>

        {/* Action Button for Original Description */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>O Mercado Livre permite atualizar a descrição a qualquer momento via API.</span>
          </div>

          <button
            type="button"
            id="btn-send-original-desc-to-ml"
            onClick={() => handleSendToMercadoLivre(originalText, 'original')}
            disabled={isSavingOriginal || !originalText.trim()}
            className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-md cursor-pointer active:scale-98"
          >
            {isSavingOriginal ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Enviando para o Mercado Livre...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Enviar Descrição Original (Editada) para o Mercado Livre</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* QUICK BRIDGE ACTIONS: TRANSFER BETWEEN FIELDS */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-2 py-1">
        <button
          type="button"
          onClick={handleCopyAiToOriginal}
          disabled={!aiText.trim()}
          className="px-3.5 py-1.5 bg-purple-500/10 hover:bg-purple-500/20 disabled:opacity-40 text-purple-300 border border-purple-500/30 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          title="Copia todo o texto da sugestão da IA para o campo da descrição original"
        >
          <ArrowUp className="w-3.5 h-3.5 text-purple-400" />
          <span>Copiar Sugestão da IA para a Descrição Original</span>
        </button>

        <button
          type="button"
          onClick={handleCopyOriginalToAi}
          disabled={!originalText.trim()}
          className="px-3.5 py-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-300 border border-white/10 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          title="Copia o texto do campo original para o campo de edição da IA"
        >
          <ArrowDown className="w-3.5 h-3.5 text-slate-400" />
          <span>Copiar Texto Original para a Sugestão da IA</span>
        </button>
      </div>

      {/* CARD 2: SUGESTÃO GERADA POR IA (EDITÁVEL & SINCRONIZÁVEL) */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-purple-950/30 via-slate-900/60 to-slate-900/80 border border-purple-500/25 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center font-bold text-xs">
              2
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>Sugestão Gerada por IA para essa Descrição (Copywriting 3D)</span>
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-500/30 text-purple-200 border border-purple-500/40">
                  Gemini 3.8 Flash
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Texto otimizado com gatilhos de valor, especificações de manufatura 3D, cuidados e quebra de objeções. Você também pode editá-lo livremente.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {onRefreshAi && (
              <button
                type="button"
                onClick={onRefreshAi}
                disabled={loadingAi}
                className="px-2.5 py-1.5 bg-purple-500/20 hover:bg-purple-500/30 disabled:opacity-50 text-purple-300 rounded-xl text-xs font-semibold transition flex items-center gap-1 border border-purple-500/30 cursor-pointer"
                title="Pedir à IA para gerar uma nova versão da descrição"
              >
                {loadingAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                <span>{loadingAi ? 'Gerando...' : 'Regenerar com IA'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCopyText(aiText, 'ai')}
              disabled={!aiText.trim()}
              className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-40 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 border border-white/10 cursor-pointer"
            >
              {copiedAi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedAi ? 'Copiado!' : 'Copiar'}</span>
            </button>
          </div>
        </div>

        {/* Textarea for AI Description */}
        <div className="space-y-1.5">
          {loadingAi && !aiText ? (
            <div className="w-full h-44 rounded-2xl bg-black/40 border border-purple-500/20 flex flex-col items-center justify-center gap-2 text-slate-400 font-mono text-xs">
              <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
              <span>A Inteligência Artificial está gerando a descrição otimizada para o seu produto...</span>
            </div>
          ) : (
            <textarea
              id="ml-ai-suggested-description-textarea"
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              rows={9}
              placeholder="Aguardando sugestão da Inteligência Artificial..."
              className="w-full p-4 rounded-2xl bg-black/60 border border-purple-500/30 text-purple-100 placeholder-slate-500 font-mono text-xs leading-relaxed focus:border-purple-400 focus:ring-1 focus:ring-purple-400/50 focus:outline-none transition resize-y shadow-inner"
            />
          )}

          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 font-mono">
            <span>
              {aiText.length} caracteres • {aiText.split(/\s+/).filter(Boolean).length} palavras • {aiText.split('\n').length} linhas
            </span>
            <span className="text-purple-300/80">
              Campo editável pelo usuário
            </span>
          </div>
        </div>

        {/* Technical Highlights & Care instructions reference cards */}
        {aiAudit?.descriptionOptimization && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3.5 bg-purple-950/20 border border-purple-500/20 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] text-purple-300 font-bold uppercase tracking-wider">
                <Zap className="w-3.5 h-3.5 text-purple-400" />
                <span>Diferenciais Técnicos 3D Integrados:</span>
              </div>
              <ul className="space-y-1 text-slate-300 text-xs">
                {(aiAudit.descriptionOptimization.technicalHighlights || []).map((th, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-purple-400 font-bold leading-none mt-1">•</span>
                    <span>{th}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 bg-amber-950/20 border border-amber-500/20 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] text-amber-300 font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                <span>Cuidados & Garantia Orientados:</span>
              </div>
              <p className="text-slate-300 text-xs leading-relaxed">
                {aiAudit.descriptionOptimization.careInstructions || 'Orientações sobre temperatura e limpeza suave para evitar devoluções.'}
              </p>
            </div>
          </div>
        )}

        {/* Action Button for AI Suggestion */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Você pode alterar qualquer palavra da sugestão antes de enviar ao Mercado Livre.</span>
          </div>

          <button
            type="button"
            id="btn-send-ai-desc-to-ml"
            onClick={() => handleSendToMercadoLivre(aiText, 'ai')}
            disabled={isSavingAi || !aiText.trim()}
            className="px-5 py-2.5 bg-gradient-to-r from-purple-600 via-purple-500 to-amber-600 hover:from-purple-500 hover:to-amber-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-98"
          >
            {isSavingAi ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Enviando para o Mercado Livre...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <Send className="w-4 h-4" />
                <span>Enviar Sugestão da IA (Editada) para o Mercado Livre</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
