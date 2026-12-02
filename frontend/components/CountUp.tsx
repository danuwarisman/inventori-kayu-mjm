'use client';

import { useEffect, useMemo, useState } from 'react';

interface CountUpProps {
  value: number | null | undefined;
  prefix?: string;
  suffix?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export default function CountUp({
  value,
  prefix = '',
  suffix = '',
  minimumFractionDigits = 0,
  maximumFractionDigits = 3,
}: CountUpProps) {
  const target = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const [current, setCurrent] = useState(0);
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat('id-ID', {
        minimumFractionDigits,
        maximumFractionDigits: Math.max(minimumFractionDigits, maximumFractionDigits),
      }),
    [minimumFractionDigits, maximumFractionDigits]
  );

  useEffect(() => {
    if (target === 0) {
      setCurrent(0);
      return;
    }

    let frameId = 0;
    let startTime: number | undefined;
    setCurrent(0);

    const animate = (time: number) => {
      if (startTime === undefined) startTime = time;
      const progress = Math.min((time - startTime) / 750, 1);
      const eased = 1 - Math.pow(1 - progress, 3);

      setCurrent(progress === 1 ? target : target * eased);
      if (progress < 1) frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [target]);

  return (
    <span aria-label={`${prefix}${formatter.format(target)}${suffix}`}>
      {prefix}
      {formatter.format(current)}
      {suffix}
    </span>
  );
}
