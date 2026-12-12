import React from 'react';
import {
  X,
  Play,
  RotateCw,
  Hand,
  Sparkles,
} from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { TestMotionId } from '../types/character';

const MOTIONS: {
  id: TestMotionId;
  label: string;
  icon: string;
  desc: string;
}[] = [
  { id: 'idle', label: 'وقوف طبيعي', icon: '🧍', desc: 'وقوف هادئ مع تنفس' },
  { id: 'walk', label: 'مشي واقعي', icon: '🚶', desc: 'حركة مشي مانهوا سلسة' },
  { id: 'run', label: 'جري سريع', icon: '🏃', desc: 'ركض مع انحناء الجذع' },
  { id: 'jump', label: 'قفز بالهواء', icon: '🦘', desc: 'قفز ديناميكي مع هبوط' },
  { id: 'spin', label: 'دوران 360°', icon: '🔄', desc: 'استعراض كامل من كل الزوايا' },
  { id: 'wave', label: 'تحية وترحيب', icon: '👋', desc: 'تلويح باليد وابتسامة' },
  { id: 'dance', label: 'رقصة آيدول', icon: '💃', desc: 'حركات إيقاعية كورية' },
];

export const MotionTestControls: React.FC = () => {
  const isTestingMotion = useCharacterStore((s) => s.isTestingMotion);
  const testMotion = useCharacterStore((s) => s.testMotion);
  const setTestMotion = useCharacterStore((s) => s.setTestMotion);
  const setIsTestingMotion = useCharacterStore((s) => s.setIsTestingMotion);

  if (!isTestingMotion) return null;

  return (
    <div
      dir="rtl"
      className="fixed top-14 inset-x-2 sm:inset-x-auto sm:right-3 sm:w-80 z-30 pointer-events-auto"
    >
      <div className="rounded-2xl border border-[#d4af37]/45 bg-[#101018] p-3 shadow-2xl space-y-2.5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <h3 className="text-xs font-bold text-[#f3d778] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>اختبار حركة الشخصية</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setIsTestingMotion(false)}
            title="إغلاق وضع الاختبار"
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Motion Buttons Grid */}
        <div className="grid grid-cols-2 gap-1.5">
          {MOTIONS.map((m) => {
            const active = testMotion === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setTestMotion(m.id)}
                className={`min-h-[44px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-right transition-all cursor-pointer ${
                  active
                    ? 'border border-[#d4af37] bg-[#d4af37] text-[#09090e] font-bold shadow-md scale-[1.02]'
                    : 'border border-white/10 bg-[#161622] text-slate-200 hover:border-white/20 hover:bg-[#1a1a28]'
                }`}
              >
                <span className="text-base shrink-0">{m.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs truncate">{m.label}</div>
                  <div
                    className={`text-[9px] truncate ${
                      active ? 'text-[#09090e]/75 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {m.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick hint */}
        <div className="text-[10px] text-center text-[#f3d778]/80 bg-[#d4af37]/10 rounded-lg py-1 px-2">
          يتم تطبيق الحركة على الهيكل العظمي 3D في الزمن الحقيقي
        </div>
      </div>
    </div>
  );
};
