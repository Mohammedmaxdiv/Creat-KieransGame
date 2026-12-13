import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Zap, Keyboard, RotateCcw, Compass, Move } from 'lucide-react';
import { useCharacterStore } from '../store/characterStore';
import { PlayKeyAction } from '../types/character';
import { formatKeyCodeLabel, playInput } from '../utils/playInput';

interface VirtualJoystickProps {
  label: string;
  icon: React.ReactNode;
  accent?: 'gold' | 'violet';
  externalX?: number;
  externalY?: number;
  onChange: (x: number, y: number) => void;
}

const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  label,
  icon,
  accent = 'gold',
  externalX = 0,
  externalY = 0,
  onChange,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const maxRadius = 38;

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      setKnob({ x: dx, y: dy });
      // Normalized x (-1..1 right), y (-1..1 up)
      onChange(dx / maxRadius, -dy / maxRadius);
    },
    [onChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const resetStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  const displayX = active ? knob.x : externalX * maxRadius * 0.85;
  const displayY = active ? knob.y : -externalY * maxRadius * 0.85;

  const ringBorder =
    accent === 'gold'
      ? active
        ? 'border-[#f3d778] bg-[#141422]/85'
        : 'border-[#d4af37]/45 bg-[#10101a]/75'
      : active
        ? 'border-[#a78bfa] bg-[#141424]/85'
        : 'border-[#8b5cf6]/45 bg-[#10101a]/75';

  const knobStyle =
    accent === 'gold'
      ? 'bg-gradient-to-br from-[#f3d778] to-[#b48a1e] border-[#fff6d6]/50 text-[#09090e]'
      : 'bg-gradient-to-br from-[#c4b5fd] to-[#7c3aed] border-[#ede9fe]/50 text-white';

  return (
    <div className="flex flex-col items-center gap-1.5 select-none pointer-events-auto">
      <div
        ref={padRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 backdrop-blur-md shadow-2xl touch-none flex items-center justify-center transition-colors ${ringBorder}`}
      >
        {/* Crosshair guide lines */}
        <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute w-full h-px bg-white/10" />
        <div className="pointer-events-none absolute h-full w-px bg-white/10" />

        {/* Movable analog thumbstick knob */}
        <div
          className={`pointer-events-none w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 shadow-xl flex items-center justify-center transition-transform duration-75 ${knobStyle}`}
          style={{
            transform: `translate3d(${displayX}px, ${displayY}px, 0)`,
          }}
        >
          {icon}
        </div>
      </div>
      <span className="text-[11px] font-bold text-slate-200 bg-[#0d0d16]/85 px-2.5 py-0.5 rounded-md border border-white/10">
        {label}
      </span>
    </div>
  );
};

const KEY_SLOT_META: { action: PlayKeyAction; label: string }[] = [
  { action: 'forward', label: 'أمام' },
  { action: 'backward', label: 'خلف' },
  { action: 'left', label: 'يسار' },
  { action: 'right', label: 'يمين' },
  { action: 'jump', label: 'قفز' },
  { action: 'sprint', label: 'جري' },
];

export const PlayArenaControls: React.FC = () => {
  const playSprintMode = useCharacterStore((s) => s.playSprintMode);
  const setPlaySprintMode = useCharacterStore((s) => s.setPlaySprintMode);
  const playKeyBindings = useCharacterStore((s) => s.playKeyBindings);
  const setPlayKeyBinding = useCharacterStore((s) => s.setPlayKeyBinding);
  const resetPlayKeyBindings = useCharacterStore((s) => s.resetPlayKeyBindings);
  const setNotice = useCharacterStore((s) => s.setNotice);

  const [listeningAction, setListeningAction] = useState<PlayKeyAction | null>(null);
  const [pressedCodes, setPressedCodes] = useState<Record<string, boolean>>({});
  const [keysExpanded, setKeysExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > 500 : true,
  );
  const touchMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keyMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pressedSetRef = useRef<Set<string>>(new Set());

  const syncCombinedMovement = useCallback(() => {
    const keys = pressedSetRef.current;
    let kx = 0;
    let ky = 0;
    if (keys.has(playKeyBindings.forward) || keys.has('ArrowUp')) ky += 1;
    if (keys.has(playKeyBindings.backward) || keys.has('ArrowDown')) ky -= 1;
    if (keys.has(playKeyBindings.right) || keys.has('ArrowRight')) kx += 1;
    if (keys.has(playKeyBindings.left) || keys.has('ArrowLeft')) kx -= 1;

    const kMag = Math.hypot(kx, ky);
    if (kMag > 1) {
      kx /= kMag;
      ky /= kMag;
    }
    keyMoveRef.current = { x: kx, y: ky };

    const tx = touchMoveRef.current.x;
    const ty = touchMoveRef.current.y;
    const useTouch = Math.hypot(tx, ty) > 0.08;
    playInput.moveStick.x = useTouch ? tx : kx;
    playInput.moveStick.y = useTouch ? ty : ky;
  }, [playKeyBindings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (listeningAction) {
        e.preventDefault();
        if (e.code === 'Escape') {
          setListeningAction(null);
          return;
        }
        setPlayKeyBinding(listeningAction, e.code);
        setListeningAction(null);
        setNotice(`تم تعيين مفتاح "${formatKeyCodeLabel(e.code)}" بنجاح`);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === playKeyBindings.jump) {
        e.preventDefault();
        playInput.jumpQueued = true;
      }
      if (e.code === playKeyBindings.sprint || e.code === 'ShiftRight') {
        playInput.shiftSprintHeld = true;
      }

      if (!pressedSetRef.current.has(e.code)) {
        pressedSetRef.current.add(e.code);
        setPressedCodes((prev) => ({ ...prev, [e.code]: true }));
        syncCombinedMovement();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === playKeyBindings.sprint || e.code === 'ShiftRight') {
        playInput.shiftSprintHeld = false;
      }
      if (pressedSetRef.current.has(e.code)) {
        pressedSetRef.current.delete(e.code);
        setPressedCodes((prev) => {
          const next = { ...prev };
          delete next[e.code];
          return next;
        });
        syncCombinedMovement();
      }
    };

    const onBlur = () => {
      pressedSetRef.current.clear();
      playInput.shiftSprintHeld = false;
      setPressedCodes({});
      syncCombinedMovement();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [listeningAction, playKeyBindings, setNotice, setPlayKeyBinding, syncCombinedMovement]);

  const handleMoveStickChange = useCallback(
    (x: number, y: number) => {
      touchMoveRef.current = { x, y };
      syncCombinedMovement();
    },
    [syncCombinedMovement],
  );

  const handleCameraStickChange = useCallback((x: number, y: number) => {
    playInput.cameraStick.x = x;
    playInput.cameraStick.y = y;
  }, []);

  const triggerJump = () => {
    playInput.jumpQueued = true;
  };

  return (
    <div dir="ltr" className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Row: Key Binding Slot ("مكان مفتاح للحركة") */}
      <div dir="rtl" className="flex items-start justify-center sm:justify-start">
        <div className="pointer-events-auto rounded-xl border border-[#d4af37]/35 bg-[#0e0e16]/90 backdrop-blur-md shadow-xl px-3 py-2 max-w-full">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setKeysExpanded((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-bold text-[#f3d778] cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>مكان مفاتيح الحركة</span>
            </button>

            <div className="flex items-center gap-1.5">
              {keysExpanded && (
                <button
                  type="button"
                  title="إعادة المفاتيح الافتراضية"
                  onClick={() => {
                    resetPlayKeyBindings();
                    setListeningAction(null);
                  }}
                  className="w-6 h-6 rounded-md border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setKeysExpanded((v) => !v)}
                className="text-[10px] text-slate-300 hover:text-white px-1.5 py-0.5 rounded border border-white/10 cursor-pointer"
              >
                {keysExpanded ? 'إخفاء' : 'عرض'}
              </button>
            </div>
          </div>

          {keysExpanded && (
            <div className="mt-2 space-y-1.5">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {KEY_SLOT_META.map((slot) => {
                  const boundCode = playKeyBindings[slot.action];
                  const isListening = listeningAction === slot.action;
                  const isPressed = Boolean(pressedCodes[boundCode]);
                  return (
                    <button
                      key={slot.action}
                      type="button"
                      onClick={() => setListeningAction(isListening ? null : slot.action)}
                      className={`min-h-[40px] min-w-[54px] rounded-lg border px-2 py-1 flex flex-col items-center justify-center transition-all cursor-pointer ${
                        isListening
                          ? 'border-[#f3d778] bg-[#d4af37]/25 text-[#f3d778] animate-pulse'
                          : isPressed
                            ? 'border-[#d4af37] bg-[#d4af37] text-[#09090e]'
                            : 'border-white/15 bg-[#171724] text-slate-200 hover:border-[#d4af37]/50'
                      }`}
                    >
                      <span className="text-[9px] opacity-80 leading-tight">{slot.label}</span>
                      <span dir="ltr" className="text-[11px] font-mono font-bold leading-tight mt-0.5">
                        {isListening ? 'اضغط...' : formatKeyCodeLabel(boundCode)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400">
                اضغط على أي خانة لتغيير مفتاح الحركة أو استخدم عصاتي التحكم بالأسفل
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Left Movement Stick | Right Camera Stick + Jump & Run Mode Buttons */}
      <div className="flex items-end justify-between gap-3 pb-1">
        {/* Left Analog Stick: Character Movement */}
        <VirtualJoystick
          label="عصا الحركة"
          icon={<Move className="w-5 h-5" />}
          accent="gold"
          externalX={keyMoveRef.current.x}
          externalY={keyMoveRef.current.y}
          onChange={handleMoveStickChange}
        />

        {/* Right Side: Sprint Mode Toggle + Jump Button + Camera Stick */}
        <div className="flex items-end gap-3 sm:gap-4">
          <div dir="rtl" className="pointer-events-auto flex flex-col items-center gap-2.5 pb-1">
            {/* Sprint / Run Mode Toggle Button */}
            <button
              type="button"
              aria-pressed={playSprintMode}
              onClick={() => setPlaySprintMode(!playSprintMode)}
              className={`min-h-[46px] min-w-[104px] rounded-xl border-2 px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-extrabold shadow-xl transition-all active:scale-95 cursor-pointer ${
                playSprintMode
                  ? 'border-[#f3d778] bg-[#d4af37] text-[#09090e]'
                  : 'border-white/20 bg-[#12121d]/90 text-slate-200 hover:border-[#d4af37]/50'
              }`}
            >
              <Zap className={`w-4 h-4 ${playSprintMode ? 'fill-current' : ''}`} />
              <span>{playSprintMode ? 'وضع الجري: مفعل' : 'تفعيل وضع الجري'}</span>
            </button>

            {/* Jump Action Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerJump();
              }}
              className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full border-2 border-[#f3d778] bg-gradient-to-br from-[#f3d778] to-[#b48a1e] text-[#09090e] shadow-2xl flex flex-col items-center justify-center gap-0.5 active:scale-90 transition-transform touch-none select-none cursor-pointer"
            >
              <ArrowUp className="w-6 h-6 stroke-[2.8]" />
              <span className="text-[11px] font-black leading-none">قفز</span>
            </button>
          </div>

          {/* Right Analog Stick: Camera Rotation */}
          <VirtualJoystick
            label="عصا الكاميرا"
            icon={<Compass className="w-5 h-5" />}
            accent="violet"
            onChange={handleCameraStickChange}
          />
        </div>
      </div>
    </div>
  );
};
