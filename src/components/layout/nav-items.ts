import {
  Briefcase,
  FileText,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Library,
  Settings,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const NAV_ITEMS: NavItem[] = [
  { href: '/overview', label: 'Overview', icon: LayoutDashboard },
  { href: '/profile', label: 'My Profile', icon: UserRound },
  { href: '/resume', label: 'Resume', icon: FileText },
  { href: '/experience', label: 'Work Experience', icon: Briefcase },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/education', label: 'Education', icon: GraduationCap },
  { href: '/knowledge-base', label: 'Knowledge Base', icon: Library },
  { href: '/settings', label: 'Settings', icon: Settings },
];
