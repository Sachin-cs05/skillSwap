import React, { useEffect, useRef, useState } from 'react';
import {
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  animate,
} from 'framer-motion';

/**
 * Global MotionConfig wrapper respecting the user's OS reduced-motion preference.
 */
export const MotionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
};

/**
 * Subtle route-level page entrance transition.
 */
export const PageTransition: React.FC<{
  routeKey: string;
  children: React.ReactNode;
  className?: string;
}> = ({ routeKey, children, className = '' }) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      key={routeKey}
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Scroll-triggered fade-up reveal for sections and cards.
 */
export const RevealOnScroll: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Lightweight CSS-3D perspective tilt container with spring physics.
 */
export const Tilt3DCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}> = ({ children, className = '', maxTilt = 5 }) => {
  const shouldReduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [maxTilt, -maxTilt]), {
    stiffness: 260,
    damping: 24,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-maxTilt, maxTilt]), {
    stiffness: 260,
    damping: 24,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div style={{ perspective: 1000 }} className="h-full">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        whileHover={{ y: -2 }}
        transition={{ duration: 0.18 }}
        className={`h-full will-change-transform ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Animates numeric values (e.g. 12, "14.5h") from 0 to target on mount/change.
 * Falls back immediately to raw value in SSR / reduced-motion environments.
 */
export const AnimatedCounter: React.FC<{ value: string | number }> = ({ value }) => {
  const shouldReduceMotion = useReducedMotion();
  const str = String(value);
  const match = str.match(/^(-?\d+(?:\.\d+)?)(.*)$/);
  const numericTarget = match ? Number(match[1]) : null;
  const suffix = match ? match[2] : '';
  const decimals = match && match[1].includes('.') ? match[1].split('.')[1].length : 0;

  const [display, setDisplay] = useState<string>(str);

  useEffect(() => {
    if (shouldReduceMotion || numericTarget === null || Number.isNaN(numericTarget)) {
      setDisplay(str);
      return;
    }

    const controls = animate(0, numericTarget, {
      duration: 0.65,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplay(`${latest.toFixed(decimals)}${suffix}`);
      },
    });

    return () => controls.stop();
  }, [numericTarget, decimals, suffix, str, shouldReduceMotion]);

  return <span>{display}</span>;
};

/**
 * Concentric pulse ring used for incoming calls and live indicators.
 */
export const PulseRing: React.FC<{
  colorClass?: string;
  sizeClass?: string;
}> = ({ colorClass = 'border-primary/40', sizeClass = 'inset-0' }) => {
  const shouldReduceMotion = useReducedMotion();
  if (shouldReduceMotion) return null;

  return (
    <>
      <motion.span
        aria-hidden="true"
        className={`absolute ${sizeClass} rounded-full border-2 ${colorClass} pointer-events-none`}
        initial={{ scale: 1, opacity: 0.7 }}
        animate={{ scale: 1.55, opacity: 0 }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
      />
      <motion.span
        aria-hidden="true"
        className={`absolute ${sizeClass} rounded-full border ${colorClass} pointer-events-none`}
        initial={{ scale: 1, opacity: 0.5 }}
        animate={{ scale: 1.9, opacity: 0 }}
        transition={{ duration: 1.8, delay: 0.5, repeat: Infinity, ease: 'easeOut' }}
      />
    </>
  );
};
