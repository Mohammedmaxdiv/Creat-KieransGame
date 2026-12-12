import React, { useEffect, useState } from 'react';
import { Leva, useControls } from 'leva';
import { useCharacterStore } from '../store/characterStore';

const LevaControlsInner: React.FC = () => {
  const config = useCharacterStore((s) => s.config);
  const setConfig = useCharacterStore((s) => s.setConfig);

  const [, set] = useControls(() => ({
    'الطول': {
      value: config.height,
      min: 0.78,
      max: 1.28,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.height) > 0.005) {
          setConfig({ height: v });
        }
      },
    },
    'الوزن': {
      value: config.weight,
      min: 0,
      max: 1,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.weight) > 0.005) {
          setConfig({ weight: v });
        }
      },
    },
    'الأكتاف': {
      value: config.shoulderWidth,
      min: 0.78,
      max: 1.28,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.shoulderWidth) > 0.005) {
          setConfig({ shoulderWidth: v });
        }
      },
    },
    'الرقبة': {
      value: config.neckLength,
      min: 0.75,
      max: 1.25,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.neckLength) > 0.005) {
          setConfig({ neckLength: v });
        }
      },
    },
    'حجم الرأس': {
      value: config.headSize,
      min: 0.78,
      max: 1.3,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.headSize) > 0.005) {
          setConfig({ headSize: v });
        }
      },
    },
    'العين اليمنى': {
      value: config.rightEyeSize,
      min: 0.55,
      max: 1.45,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.rightEyeSize) > 0.005) {
          setConfig({ rightEyeSize: v });
        }
      },
    },
    'العين اليسرى': {
      value: config.leftEyeSize,
      min: 0.55,
      max: 1.45,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.leftEyeSize) > 0.005) {
          setConfig({ leftEyeSize: v });
        }
      },
    },
    'حجم الأنف': {
      value: config.noseSize,
      min: 0.65,
      max: 1.45,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.noseSize) > 0.005) {
          setConfig({ noseSize: v });
        }
      },
    },
    'طول الشعر': {
      value: config.hairLength,
      min: 0.6,
      max: 1.6,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.hairLength) > 0.005) {
          setConfig({ hairLength: v });
        }
      },
    },
    'شدة تعبير العين': {
      value: config.eyeExpressionIntensity,
      min: 0,
      max: 1,
      step: 0.01,
      onChange: (v: number) => {
        if (Math.abs(v - useCharacterStore.getState().config.eyeExpressionIntensity) > 0.005) {
          setConfig({ eyeExpressionIntensity: v });
        }
      },
    },
  }));

  useEffect(() => {
    set({
      'الطول': config.height,
      'الوزن': config.weight,
      'الأكتاف': config.shoulderWidth,
      'الرقبة': config.neckLength,
      'حجم الرأس': config.headSize,
      'العين اليمنى': config.rightEyeSize,
      'العين اليسرى': config.leftEyeSize,
      'حجم الأنف': config.noseSize,
      'طول الشعر': config.hairLength,
      'شدة تعبير العين': config.eyeExpressionIntensity,
    });
  }, [
    config.height,
    config.weight,
    config.shoulderWidth,
    config.neckLength,
    config.headSize,
    config.rightEyeSize,
    config.leftEyeSize,
    config.noseSize,
    config.hairLength,
    config.eyeExpressionIntensity,
    set,
  ]);

  return (
    <div dir="ltr" className="fixed top-16 left-4 z-30 w-72 max-w-[calc(100vw-2rem)] shadow-2xl">
      <Leva
        fill
        collapsed={false}
        oneLineLabels={false}
        titleBar={{ title: 'سلايدرات الدقة - KARINS', drag: false, filter: false }}
        theme={{
          colors: {
            elevation1: '#12121b',
            elevation2: '#1a1a26',
            elevation3: '#262638',
            accent1: '#d4af37',
            accent2: '#f3d778',
            accent3: '#b48a1e',
            highlight1: '#f8fafc',
            highlight2: '#cbd5e1',
            highlight3: '#94a3b8',
            vivid1: '#8b5cf6',
          },
          radii: {
            xs: '4px',
            sm: '8px',
            lg: '12px',
          },
        }}
      />
    </div>
  );
};

export const LevaSlidersPanel: React.FC = () => {
  const showLeva = useCharacterStore((s) => s.showLeva);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  if (!isDesktop || !showLeva) return null;

  return <LevaControlsInner />;
};
