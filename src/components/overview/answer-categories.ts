import type { AnswerCategory } from '@/lib/database.types';
import { Code2, FileText, MessagesSquare, Trophy, UsersRound, type LucideIcon } from 'lucide-react';

export type CategoryStyle = {
  label: string;
  icon: LucideIcon;
  tile: string;
  ink: string;
};

export const ANSWER_CATEGORIES: Record<AnswerCategory, CategoryStyle> = {
  technical: { label: 'Technical challenge', icon: Code2, tile: '#ECE9FE', ink: '#5B3FD9' },
  achievement: { label: 'Achievement', icon: Trophy, tile: '#FFEDE3', ink: '#EA5B1C' },
  collaboration: { label: 'Teamwork & feedback', icon: MessagesSquare, tile: '#E3F5EA', ink: '#178A4A' },
  customer: { label: 'Customer impact', icon: UsersRound, tile: '#E4EEFE', ink: '#2A63E6' },
  general: { label: 'General', icon: FileText, tile: '#F0F1F4', ink: '#4B5160' },
};

export const CATEGORY_OPTIONS = (Object.keys(ANSWER_CATEGORIES) as AnswerCategory[]).map((value) => ({
  value,
  label: ANSWER_CATEGORIES[value].label,
}));
