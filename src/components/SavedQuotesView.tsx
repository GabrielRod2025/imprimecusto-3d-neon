import React, { useState } from 'react';
import { 
  FolderArchive, 
  Search, 
  Trash2, 
  RotateCcw, 
  Calendar, 
  User, 
  ArrowRight,
  Sparkles,
  Layers,
  Clock
} from 'lucide-react';
import { SavedQuote, ProjectInput } from '../types';
import { formatCurrency } from '../utils/calculations';

interface SavedQuotesViewProps {
  savedQuotes: SavedQuote[];
  setSavedQuotes: React.Dispatch<React.SetStateAction<SavedQuote[]>>;
  onLoadQuote: (quote: SavedQuote) => void;
  onOpenClientQuoteWithItem?: (quote: SavedQuote) => void;
  onGoToCalculator: () => void;
}

export const SavedQuotesView: React.FC<SavedQuotesViewProps> = ({
  savedQuotes,
  setSavedQuotes,
  onLoadQuote,
  onOpenClientQuoteWithItem,
  onGoToCalculator,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const handleDelete = (id: string) => {
    if (confirm('Tem certeza que deseja excluir este orçamento salvo?')) {
      setSavedQuotes(prev => prev.filter(q => q.id !== id));
    }
  };

  const filteredQuotes = savedQuotes.filter(q => 
    q.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (q.clientName && q.clientName.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (q.project.category && q.project.category.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl shadow-black/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              Histórico & Catálogo
            </span>
            <span className="text-xs text-slate-400">
              {savedQuotes.length} {savedQuotes.length === 1 ? 'peça salva' : 'peças salvas'}
            </span>
          </div>
          <h2 className="text-2xl font-black text-white">
            Orçamentos & Catálogo de Peças 3D
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Recarregue qualquer peça salva com um clique para alterar parâmetros ou gerar propostas rápidas.
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Buscar por peça, cliente ou categoria..."
            className="w-full text-xs font-medium rounded-xl border border-white/10 pl-9 pr-3 py-2.5 bg-white/[0.04] text-slate-100 placeholder-slate-500 focus:bg-slate-900/80 focus:border-indigo-400 focus:outline-none transition"
          />
        </div>
      </div>

      {filteredQuotes.length === 0 ? (
        <div className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-12 text-center border border-white/10 shadow-2xl space-y-4">
          <div className="w-16 h-16 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center mx-auto text-indigo-400">
            <FolderArchive className="w-8 h-8" />
          </div>
          <h3 className="font-bold text-lg text-white">Nenhum orçamento encontrado</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {searchTerm
              ? 'Tente buscar com outro termo ou limpe o campo de busca.'
              : 'Você ainda não salvou nenhum orçamento. Use a calculadora para configurar uma peça e clique em "Salvar Peça".'}
          </p>
          <button
            onClick={onGoToCalculator}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-indigo-500/25"
          >
            <span>Ir para Calculadora</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredQuotes.map(quote => (
            <div
              key={quote.id}
              className="bg-white/[0.04] backdrop-blur-xl rounded-3xl p-5 border border-white/10 shadow-xl shadow-black/20 hover:border-white/20 transition-all flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-300 border border-white/10">
                    {quote.project.category || 'Peça 3D'}
                  </span>
                  <div className="flex items-center gap-1 text-slate-400 text-xs">
                    <Calendar className="w-3 h-3" />
                    <span>{quote.date}</span>
                  </div>
                </div>

                <h4 className="font-bold text-base text-white line-clamp-1" title={quote.title}>
                  {quote.title}
                </h4>

                {quote.clientName && (
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                    <User className="w-3 h-3 text-slate-400" />
                    <span>Cliente: <strong className="text-slate-200">{quote.clientName}</strong></span>
                  </p>
                )}

                <div className="flex items-center gap-3 text-xs text-slate-400 mt-3 pt-3 border-t border-white/10 font-mono flex-wrap">
                  <div className="flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{quote.project.filamentUsedGrams}g</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{quote.project.printTimeHours}h {quote.project.printTimeMinutes}m</span>
                  </div>
                  {quote.project.piecesPerBed && quote.project.piecesPerBed > 1 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-sans">
                      {quote.project.piecesPerBed} pçs/mesa
                    </span>
                  )}
                </div>
              </div>

              {/* Price Grid */}
              <div className="bg-white/[0.03] p-3 rounded-2xl border border-white/10 backdrop-blur-md space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Custo Real:</span>
                  <span className="font-bold text-white">{formatCurrency(quote.calculatedCostTotal)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Venda Direta (Pix):</span>
                  <span className="font-bold text-emerald-400">{formatCurrency(quote.suggestedPrices.directPix)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Shopee / Mercado Livre:</span>
                  <span className="font-bold text-indigo-300">
                    {formatCurrency(quote.suggestedPrices.shopee)} / {formatCurrency(quote.suggestedPrices.mercadoLivre)}
                  </span>
                </div>
              </div>

              {/* Card Actions */}
              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                <button
                  onClick={() => onLoadQuote(quote)}
                  className="flex-1 py-2 px-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white rounded-xl text-xs font-bold transition shadow-md shadow-indigo-500/20 flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-indigo-200" />
                  <span>Carregar & Editar</span>
                </button>
                <button
                  onClick={() => handleDelete(quote.id)}
                  title="Excluir"
                  className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl text-xs transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
