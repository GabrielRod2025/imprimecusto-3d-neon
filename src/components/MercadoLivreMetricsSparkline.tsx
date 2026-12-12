import React, { useState } from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface MercadoLivreMetricsSparklineProps {
  currentData: number[];
  previousData: number[];
  currentTotal: number | string;
  previousTotal: number | string;
  label: string;
  unit?: string;
  color?: 'emerald' | 'amber' | 'indigo' | 'sky' | 'purple';
  isPercentage?: boolean;
}

export const MercadoLivreMetricsSparkline: React.FC<MercadoLivreMetricsSparklineProps> = ({
  currentData = [0, 0, 0, 0, 0, 0, 0],
  previousData = [0, 0, 0, 0, 0, 0, 0],
  currentTotal,
  previousTotal,
  label,
  unit = '',
  color = 'emerald',
  isPercentage = false,
}) => {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const numCurrentTotal = typeof currentTotal === 'number' ? currentTotal : parseFloat(String(currentTotal)) || 0;
  const numPrevTotal = typeof previousTotal === 'number' ? previousTotal : parseFloat(String(previousTotal)) || 0;

  const diffPercent = numPrevTotal > 0
    ? Math.round(((numCurrentTotal - numPrevTotal) / numPrevTotal) * 1000) / 10
    : 0;

  const width = 110;
  const height = 34;
  const pad = 4;

  const allValues = [...currentData, ...previousData];
  const maxVal = Math.max(...allValues, 1);
  const minVal = Math.min(...allValues, 0);
  const range = maxVal - minVal || 1;

  const getPoints = (data: number[]) => {
    return data.map((val, idx) => {
      const x = pad + (idx / 6) * (width - pad * 2);
      const y = height - pad - ((val - minVal) / range) * (height - pad * 2);
      return { x, y, val };
    });
  };

  const currPoints = getPoints(currentData);
  const prevPoints = getPoints(previousData);

  const currPath = currPoints.reduce((acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`, '');
  const prevPath = prevPoints.reduce((acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`, '');

  const areaPath = `${currPath} L ${(width - pad).toFixed(1)} ${(height - pad).toFixed(1)} L ${pad.toFixed(1)} ${(height - pad).toFixed(1)} Z`;

  const colorMap = {
    emerald: {
      stroke: '#10b981',
      fill: 'rgba(16, 185, 129, 0.15)',
      text: 'text-emerald-400',
      badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    },
    amber: {
      stroke: '#f59e0b',
      fill: 'rgba(245, 158, 11, 0.15)',
      text: 'text-amber-400',
      badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    },
    indigo: {
      stroke: '#6366f1',
      fill: 'rgba(99, 102, 241, 0.15)',
      text: 'text-indigo-400',
      badge: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
    },
    sky: {
      stroke: '#0ea5e9',
      fill: 'rgba(14, 165, 233, 0.15)',
      text: 'text-sky-400',
      badge: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
    },
    purple: {
      stroke: '#a855f7',
      fill: 'rgba(168, 85, 247, 0.15)',
      text: 'text-purple-400',
      badge: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
    },
  }[color];

  return (
    <div className="flex flex-col gap-1 min-w-[124px]">
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-[10px] text-slate-400 font-medium">{label}:</span>
        <div className="flex items-center gap-1">
          <span className="text-xs font-bold text-white font-mono">
            {isPercentage ? `${numCurrentTotal}%` : numCurrentTotal.toLocaleString('pt-BR')}
            {unit && <span className="text-[10px] text-slate-400 ml-0.5">{unit}</span>}
          </span>
          {diffPercent > 0 ? (
            <span className="text-[9px] font-bold text-emerald-400 flex items-center" title={`+${diffPercent}% vs mês anterior`}>
              <TrendingUp className="w-2.5 h-2.5" />
              <span>+{diffPercent}%</span>
            </span>
          ) : diffPercent < 0 ? (
            <span className="text-[9px] font-bold text-rose-400 flex items-center" title={`${diffPercent}% vs mês anterior`}>
              <TrendingDown className="w-2.5 h-2.5" />
              <span>{diffPercent}%</span>
            </span>
          ) : (
            <span className="text-[9px] font-bold text-slate-500 flex items-center">
              <Minus className="w-2.5 h-2.5" />
              <span>0%</span>
            </span>
          )}
        </div>
      </div>

      {/* Mini Graphic Comparison Chart */}
      <div className="relative group bg-black/40 p-1 rounded-lg border border-white/5 flex flex-col items-center">
        <svg
          width={width}
          height={height}
          className="overflow-visible cursor-crosshair"
          onMouseLeave={() => setHoveredDay(null)}
        >
          <defs>
            <linearGradient id={`grad-${label.replace(/\s+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colorMap.stroke} stopOpacity="0.3" />
              <stop offset="100%" stopColor={colorMap.stroke} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Area fill for current 7 days */}
          <path d={areaPath} fill={`url(#grad-${label.replace(/\s+/g, '')})`} />

          {/* Previous month 7-day line (dashed gray) */}
          <path
            d={prevPath}
            fill="none"
            stroke="#64748b"
            strokeWidth="1.2"
            strokeDasharray="2 2"
            strokeOpacity="0.7"
          />

          {/* Current 7-day line (solid bright colored) */}
          <path
            d={currPath}
            fill="none"
            stroke={colorMap.stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interactive day dots on hover */}
          {currPoints.map((pt, idx) => (
            <g key={idx}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredDay === idx ? 3.5 : 1.5}
                fill={colorMap.stroke}
                className="transition-all"
                onMouseEnter={() => setHoveredDay(idx)}
              />
              {hoveredDay === idx && (
                <line
                  x1={pt.x}
                  y1={0}
                  x2={pt.x}
                  y2={height}
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="1"
                  strokeDasharray="1 1"
                />
              )}
            </g>
          ))}
        </svg>

        {/* Legend / Hover Details */}
        <div className="w-full flex items-center justify-between text-[8px] text-slate-500 mt-0.5 px-0.5">
          {hoveredDay !== null ? (
            <span className="text-[9px] text-amber-300 font-mono font-bold w-full text-center">
              D{hoveredDay + 1}: {currentData[hoveredDay]} atual vs {previousData[hoveredDay]} mês ant.
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colorMap.stroke }} />
                Últimos 7d
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-1.5 h-0.5 border-b border-dashed border-slate-400" />
                Mês ant. ({isPercentage ? `${numPrevTotal}%` : numPrevTotal})
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
