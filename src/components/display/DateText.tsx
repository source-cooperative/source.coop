'use client';

import { useWhen } from '@/hooks/useWhen';

export function DateText({ date }: { date: string }) {
  const { text, hover } = useWhen(date);
  return <span title={hover}>{text}</span>;
}
