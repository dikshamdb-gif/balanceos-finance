import React from 'react';

/** The design's own icon files, drawn as a mask so they take the text colour. */
const FILES = import.meta.glob<string>('../../assets/figma/*.svg', { eager: true, query: '?url', import: 'default' });
const URLS = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.split('/').pop()!.replace('.svg', ''), v]));

/** Drawn size in the design where it is not 16 × 16. */
const SIZE: Record<string, number> = { attachment: 20, edit: 14, delete: 14, search: 15, bell: 17, updown: 13 };
const COLOR: Record<string, string> = { 'tab-income': '#15803d', 'tab-expense': '#b91c1c', 'tab-transfer': '#004cb6', 'tab-borrow': '#ba9fe9', 'tab-loan': '#8fa239', 'tab-withdraw': '#c38005' };

export const Icon: React.FC<{ name: string; size?: number; className?: string }> = ({ name, size = SIZE[name] || 16, className = '' }) => {
  const mask = `url("${URLS[name]}") center / contain no-repeat`;
  return <span aria-hidden="true" className={`inline-block shrink-0 ${className}`} style={{ width: size, height: size, background: COLOR[name] || 'currentColor', mask, WebkitMask: mask }} />;
};
