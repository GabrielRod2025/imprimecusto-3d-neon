import React, { useState, useRef, useEffect } from 'react';
import { 
  GripVertical, 
  ChevronLeft, 
  ChevronRight, 
  Minus, 
  Plus, 
  Maximize2,
  Move
} from 'lucide-react';

export interface AdminCardLayoutConfig {
  id: string;
  colSpan: number; // 1, 2, 3, or 4
  minHeight?: number;
  order: number;
}

interface AdminCardWrapperProps {
  id: string;
  title: string;
  colSpan: number;
  minHeight?: number;
  isCustomizing: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onResize: (id: string, newColSpan: number, newHeight?: number) => void;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
  onDrop: (e: React.DragEvent, id: string) => void;
  isDraggingCurrent?: boolean;
  isDragOverTarget?: boolean;
  children: React.ReactNode;
}

export const AdminCardWrapper: React.FC<AdminCardWrapperProps> = ({
  id,
  title,
  colSpan,
  minHeight,
  isCustomizing,
  canMoveLeft,
  canMoveRight,
  onMoveLeft,
  onMoveRight,
  onResize,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  isDraggingCurrent = false,
  isDragOverTarget = false,
  children
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isMouseResizing, setIsMouseResizing] = useState(false);
  const [activeResizeType, setActiveResizeType] = useState<'width' | 'corner' | null>(null);
  const [liveColSpan, setLiveColSpan] = useState(colSpan);
  const [liveHeight, setLiveHeight] = useState<number | undefined>(minHeight);

  // Sync props to live state when not actively resizing
  useEffect(() => {
    if (!isMouseResizing) {
      setLiveColSpan(colSpan);
      setLiveHeight(minHeight);
    }
  }, [colSpan, minHeight, isMouseResizing]);

  // Col span class resolver
  const getColSpanClass = (span: number) => {
    switch (span) {
      case 1:
        return 'col-span-1 md:col-span-1 lg:col-span-1';
      case 2:
        return 'col-span-1 md:col-span-2 lg:col-span-2';
      case 3:
        return 'col-span-1 md:col-span-2 lg:col-span-3';
      case 4:
      default:
        return 'col-span-1 md:col-span-2 lg:col-span-4';
    }
  };

  const getColLabel = (span: number) => {
    switch (span) {
      case 1:
        return '1 Coluna (25%)';
      case 2:
        return '2 Colunas (50%)';
      case 3:
        return '3 Colunas (75%)';
      case 4:
      default:
        return '4 Colunas (100%)';
    }
  };

  // Mouse drag resize handler
  const handleStartResize = (e: React.MouseEvent, type: 'width' | 'corner') => {
    e.preventDefault();
    e.stopPropagation();
    setIsMouseResizing(true);
    setActiveResizeType(type);

    const startX = e.clientX;
    const startY = e.clientY;
    const currentEl = cardRef.current;
    if (!currentEl) return;

    const parent = currentEl.parentElement;
    const parentWidth = parent?.clientWidth || window.innerWidth;
    const colStepPx = parentWidth / 4;
    const startCol = liveColSpan;
    const startH = currentEl.clientHeight;

    let latestCol = startCol;
    let latestHeight = liveHeight;

    const handleMouseMove = (moveEvt: MouseEvent) => {
      moveEvt.preventDefault();
      const deltaX = moveEvt.clientX - startX;
      const deltaY = moveEvt.clientY - startY;

      if (type === 'width' || type === 'corner') {
        // Calculate how many columns were traversed based on deltaX
        const colShift = Math.round(deltaX / (colStepPx * 0.7));
        const newCol = Math.max(1, Math.min(4, startCol + colShift));
        latestCol = newCol;
        setLiveColSpan(newCol);
      }

      if (type === 'corner') {
        const newH = Math.max(120, Math.min(700, startH + deltaY));
        latestHeight = newH;
        setLiveHeight(newH);
      }
    };

    const handleMouseUp = () => {
      setIsMouseResizing(false);
      setActiveResizeType(null);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      onResize(id, latestCol, latestHeight);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div
      ref={cardRef}
      id={`admin-card-${id}`}
      draggable={isCustomizing}
      onDragStart={(e) => onDragStart(e, id)}
      onDragOver={(e) => onDragOver(e, id)}
      onDragEnd={onDragEnd}
      onDrop={(e) => onDrop(e, id)}
      style={liveHeight ? { minHeight: `${liveHeight}px` } : undefined}
      className={`relative group transition-all duration-150 flex flex-col justify-between ${getColSpanClass(liveColSpan)} ${
        isDraggingCurrent 
          ? 'opacity-40 scale-95 border-2 border-dashed border-indigo-400 rounded-3xl' 
          : isDragOverTarget 
          ? 'ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-950 scale-[1.01] rounded-3xl' 
          : ''
      } ${
        isCustomizing 
          ? 'p-1 rounded-3xl border border-indigo-500/30 bg-indigo-950/10 hover:border-indigo-400/60 shadow-md' 
          : ''
      }`}
    >
      {/* Top Customization Bar - Visible when customizing or on hover */}
      {isCustomizing && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 mb-1.5 rounded-2xl bg-slate-900/95 border border-indigo-500/40 text-xs shadow-lg backdrop-blur-md select-none animate-in fade-in">
          {/* Drag Handle */}
          <div 
            className="flex items-center gap-1.5 cursor-grab active:cursor-grabbing text-indigo-300 hover:text-white transition"
            title="Clique e arraste para reposicionar este card"
          >
            <GripVertical className="w-4 h-4 text-indigo-400" />
            <span className="font-bold text-[11px] truncate max-w-[140px] sm:max-w-[200px]">
              {title}
            </span>
          </div>

          {/* Size Info Badge */}
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
              {getColLabel(liveColSpan)}
            </span>

            {/* Quick +/- ColSpan buttons */}
            <div className="flex items-center bg-white/5 rounded-lg border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => {
                  const nextCol = Math.max(1, liveColSpan - 1);
                  setLiveColSpan(nextCol);
                  onResize(id, nextCol, liveHeight);
                }}
                disabled={liveColSpan <= 1}
                className="p-1 hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-30 rounded transition"
                title="Diminuir largura (1 coluna a menos)"
              >
                <Minus className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextCol = Math.min(4, liveColSpan + 1);
                  setLiveColSpan(nextCol);
                  onResize(id, nextCol, liveHeight);
                }}
                disabled={liveColSpan >= 4}
                className="p-1 hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-30 rounded transition"
                title="Aumentar largura (1 coluna a mais)"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Position shift arrows */}
            <div className="flex items-center bg-white/5 rounded-lg border border-white/10 p-0.5">
              <button
                type="button"
                onClick={onMoveLeft}
                disabled={!canMoveLeft}
                className="p-1 hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-30 rounded transition"
                title="Mover para a esquerda"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onMoveRight}
                disabled={!canMoveRight}
                className="p-1 hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-30 rounded transition"
                title="Mover para a direita"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Card Content */}
      <div className="flex-1 w-full h-full">
        {children}
      </div>

      {/* Mouse Drag Resize Handles (Visible during customization or hover) */}
      {isCustomizing && (
        <>
          {/* Right Edge Handle - Drag horizontally to resize width/columns */}
          <div
            onMouseDown={(e) => handleStartResize(e, 'width')}
            className={`absolute top-10 bottom-4 -right-1.5 w-4 cursor-ew-resize flex items-center justify-center group/edge z-20 ${
              isMouseResizing && activeResizeType === 'width' ? 'opacity-100' : 'opacity-60 hover:opacity-100'
            }`}
            title="Arraste para a esquerda ou direita com o mouse para redimensionar a largura deste card"
          >
            <div className="w-1.5 h-12 rounded-full bg-indigo-500/70 group-hover/edge:bg-indigo-400 group-hover/edge:w-2 transition-all shadow-md flex items-center justify-center">
              <div className="w-0.5 h-4 bg-white/70 rounded-full" />
            </div>
          </div>

          {/* Bottom-Right Corner Handle - Drag diagonally to resize both width and height */}
          <div
            onMouseDown={(e) => handleStartResize(e, 'corner')}
            className={`absolute -bottom-1 -right-1 w-6 h-6 cursor-se-resize flex items-center justify-center rounded-br-2xl bg-indigo-600/80 hover:bg-indigo-500 text-white shadow-lg z-30 transition-transform ${
              isMouseResizing && activeResizeType === 'corner' ? 'scale-125' : 'hover:scale-110'
            }`}
            title="Arraste com o mouse para aumentar ou diminuir a largura e altura do card"
          >
            <Maximize2 className="w-3 h-3 rotate-90" />
          </div>

          {/* Live Dragging Tooltip Indicator */}
          {isMouseResizing && (
            <div className="absolute inset-0 bg-indigo-950/40 border-2 border-indigo-400 rounded-3xl flex items-center justify-center z-40 backdrop-blur-xs pointer-events-none animate-in fade-in">
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-indigo-400 text-indigo-200 text-xs font-bold shadow-2xl flex items-center gap-2">
                <Move className="w-4 h-4 text-indigo-400 animate-pulse" />
                <span>Largura: {getColLabel(liveColSpan)}</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
