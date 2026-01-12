
import React, { useState } from 'react';
import { Correction } from '../types';

interface CorrectionListProps {
  corrections: Correction[];
}

export const CorrectionList: React.FC<CorrectionListProps> = ({ corrections }) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (corrections.length === 0) return null;

  const toggleExpand = (idx: number) => {
    setExpandedIndex(expandedIndex === idx ? null : idx);
  };

  return (
    <div className="mt-4 p-4 bg-amber-50/80 backdrop-blur-sm rounded-2xl border border-amber-100/50 space-y-3 shadow-sm">
      <div className="flex items-center gap-2 text-amber-800 font-bold mb-2 text-sm">
        <div className="w-6 h-6 rounded-full bg-amber-200 flex items-center justify-center text-[10px]">
          <i className="fas fa-sparkles"></i>
        </div>
        <span>Suggested Improvements:</span>
      </div>
      
      <div className="space-y-2">
        {corrections.map((corr, idx) => (
          <div 
            key={idx} 
            onClick={() => toggleExpand(idx)}
            className={`group cursor-pointer bg-white rounded-xl border transition-all duration-300 overflow-hidden ${
              expandedIndex === idx 
              ? 'border-amber-400 ring-2 ring-amber-400/10 shadow-md' 
              : 'border-amber-100 hover:border-amber-300 hover:shadow-sm'
            }`}
          >
            <div className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1 flex-1">
                  <span className="text-red-500 line-through decoration-red-300 font-medium text-xs">
                    "{corr.original}"
                  </span>
                  <span className="text-emerald-600 font-bold text-[14px] flex items-center">
                    <i className="fas fa-arrow-right mr-2 text-[10px] opacity-40 rtl:rotate-180"></i>
                    "{corr.fixed}"
                  </span>
                </div>
                <div className={`mt-1 transition-transform duration-300 ${expandedIndex === idx ? 'rotate-180 text-amber-600' : 'text-amber-300'}`}>
                  <i className="fas fa-chevron-down text-[10px]"></i>
                </div>
              </div>
              
              <div className="mt-2 flex items-center gap-1.5 text-slate-500 text-[11px] font-medium">
                <i className="fas fa-info-circle opacity-50"></i>
                <p>{corr.reason}</p>
              </div>

              {/* Detailed Explanation */}
              <div 
                className={`grid transition-all duration-300 ease-in-out ${
                  expandedIndex === idx ? 'grid-rows-[1fr] opacity-100 mt-3 pt-3 border-t border-amber-50' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="bg-amber-50/50 p-3 rounded-lg border border-amber-100">
                    <h5 className="text-[10px] uppercase tracking-wider font-bold text-amber-700 mb-1.5 flex items-center gap-1.5">
                      <i className="fas fa-graduation-cap"></i>
                      Learning Tip
                    </h5>
                    <p className="text-slate-700 text-[13px] leading-relaxed">
                      {corr.detailed_explanation}
                    </p>
                  </div>
                  <div className="mt-2 text-[10px] text-amber-600 font-bold flex items-center justify-end gap-1 px-1">
                    <span>Tap again to close</span>
                    <i className="fas fa-times-circle opacity-50"></i>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      
      {expandedIndex === null && (
        <div className="text-center">
          <p className="text-[10px] text-amber-600/60 font-medium italic">
            <i className="fas fa-lightbulb mr-1"></i>
            Tip: Click a correction to see the grammar rule
          </p>
        </div>
      )}
    </div>
  );
};
