import React, { useState } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  MessageSquare, 
  Printer, 
  Share2, 
  Sparkles,
  Layers,
  Calendar
} from 'lucide-react';
import { ProjectInput, CostBreakdownResult, Filament } from '../types';
import { formatCurrency } from '../utils/calculations';

interface ClientQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectInput;
  results: CostBreakdownResult;
  selectedFilament?: Filament;
}

export const ClientQuoteModal: React.FC<ClientQuoteModalProps> = ({
  isOpen,
  onClose,
  project,
  results,
  selectedFilament,
}) => {
  if (!isOpen) return null;

  const [clientName, setClientName] = useState('');
  const [deliveryDays, setDeliveryDays] = useState('2 a 4 dias úteis');
  const [copied, setCopied] = useState(false);

  const pixViable = results.channelViability.directPix.viable;
  const cardViable = results.channelViability.directCard.viable;

  const pixFormatted = pixViable
    ? `${formatCurrency(results.suggestedDirectPixPrice * project.batchQuantity)} (com desconto de pagamento direto)`
    : 'Margem inviável (ajuste margem alvo/imposto na calculadora)';
  const cardFormatted = cardViable
    ? `${formatCurrency(results.suggestedDirectCardPrice * project.batchQuantity)} (em até 3x ou link online)`
    : 'Margem inviável (ajuste margem alvo/imposto na calculadora)';

  // Generate clean WhatsApp message
  const whatsappText = `👋 Olá${clientName ? ` ${clientName}` : ''}! Segue a proposta detalhada para sua impressão 3D:

📦 *Peça:* ${project.pieceName}${project.batchQuantity > 1 ? ` (${project.batchQuantity} unidades)` : ''}
🧵 *Material de Alta Precisão:* ${selectedFilament?.name || 'Filamento Premium'} (${selectedFilament?.type || 'PLA'})
⏱️ *Tempo de Produção:* ${deliveryDays}

💰 *Valor:*
• *À vista no Pix:* ${pixFormatted}
• *No Cartão de Crédito:* ${cardFormatted}

🛡️ *Garantia:* Peça inspecionada contra defeitos estruturais e falhas de laminação.
📍 *Envio:* Retirada combinada ou envio via Sedex/Melhor Envio/Motoboy.

Ficou alguma dúvida ou gostaria de confirmar a produção para colocarmos na fila de impressão hoje?`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Falha ao copiar:', err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900/90 backdrop-blur-2xl rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl shadow-black/70 border border-white/10 p-6 space-y-5">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center font-bold">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-white">Gerador de Proposta para Cliente</h3>
              <p className="text-xs text-slate-400">Pronta para envio no WhatsApp ou Direct do Instagram</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick parameters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/[0.03] p-4 rounded-2xl border border-white/10 backdrop-blur-md">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">Nome do Cliente</label>
            <input
              type="text"
              value={clientName}
              onChange={e => setClientName(e.target.value)}
              placeholder="Ex: João Silva"
              className="w-full text-xs font-medium rounded-xl border border-white/10 p-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-950/90 focus:border-indigo-400 focus:outline-none transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">Prazo de Produção Estimado</label>
            <input
              type="text"
              value={deliveryDays}
              onChange={e => setDeliveryDays(e.target.value)}
              placeholder="Ex: 2 a 3 dias úteis"
              className="w-full text-xs font-medium rounded-xl border border-white/10 p-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-950/90 focus:border-indigo-400 focus:outline-none transition"
            />
          </div>
        </div>

        {/* Message Preview Box */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200">Mensagem Formatada (WhatsApp):</span>
            <span className="text-[11px] text-slate-400 font-mono">Texto com formatação nativa</span>
          </div>

          <div className="bg-black/50 text-slate-200 p-4 rounded-2xl font-mono text-xs whitespace-pre-wrap leading-relaxed border border-white/10 shadow-inner">
            {whatsappText}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition"
          >
            Fechar
          </button>

          <button
            onClick={handleCopy}
            className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold transition shadow-lg ${
              copied
                ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                : 'bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white shadow-indigo-500/25'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copiado com Sucesso!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copiar Mensagem para WhatsApp</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
