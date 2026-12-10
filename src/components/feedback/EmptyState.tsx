'use client';

import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: LucideIcon;
  bullets?: string[];
};

export function EmptyState({ title, description, action, icon: Icon = Inbox, bullets }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center rounded-[18px] border border-dashed border-[#D9DCE3] bg-white px-6 py-12 text-center"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#ECEFFE] text-[#2846F5]">
        <Icon size={24} strokeWidth={1.9} />
      </span>
      <h2 className="mb-1 mt-4 text-[18px] font-extrabold tracking-[-0.02em] text-[#0F1222]">{title}</h2>
      <p className="m-0 max-w-[440px] text-[15px] leading-relaxed text-[#6B7280]">{description}</p>
      {bullets?.length ? (
        <ul className="m-0 mt-3 list-none space-y-1 p-0 text-[14px] text-[#6B7280]">
          {bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </motion.div>
  );
}
