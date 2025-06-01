'use client';

import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { 
  Users, 
  MessageSquare, 
  LayoutDashboard, 
  Settings, 
  LogOut,
  Contact
} from 'lucide-react';

export default function Sidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  const isActive = (path: string) => {
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const navItems = [
    {
      label: 'Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
      role: ['owner', 'collaborator'],
    },
    {
      label: 'Sessions',
      href: '/dashboard/sessions',
      icon: MessageSquare,
      role: ['owner'],
    },
    {
      label: 'Contacts',
      href: '/contacts',
      icon: Contact,
      role: ['owner', 'collaborator'],
    },
    {
      label: 'Collaborators',
      href: '/dashboard/collaborators',
      icon: Users,
      role: ['owner'],
    },
    {
      label: 'Settings',
      href: '/dashboard/settings',
      icon: Settings,
      role: ['owner', 'collaborator'],
    },
  ];

  return (
    <div className="flex h-full flex-col border-r bg-white">
      <div className="p-4">
        <Link href="/dashboard" className="flex items-center gap-2">
          <MessageSquare className="h-6 w-6 text-[#25D366]" />
          <span className="font-bold">WhatsApp Lead Gen</span>
        </Link>
      </div>
      <div className="flex-1 overflow-auto py-2">
        <nav className="grid items-start px-2 gap-1">
          {navItems
            .filter((item) => user && item.role.includes(user.role))
            .map((item, index) => (
              <Link
                key={index}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium hover:bg-gray-100 transition-colors',
                  isActive(item.href) ? 'bg-gray-100 text-gray-900' : 'text-gray-500'
                )}
              >
                <item.icon className={cn(
                  'h-5 w-5',
                  isActive(item.href) ? 'text-[#25D366]' : 'text-gray-500'
                )} />
                {item.label}
              </Link>
            ))}
        </nav>
      </div>
      <div className="mt-auto p-4 border-t">
        <div className="mb-2 px-3 py-2">
          <div className="text-sm font-medium">{user?.full_name}</div>
          <div className="text-xs text-gray-500 capitalize">{user?.role}</div>
        </div>
        <Button 
          onClick={logout} 
          variant="outline" 
          className="w-full justify-start text-red-500 hover:text-red-600 hover:bg-red-50"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Log out
        </Button>
      </div>
    </div>
  );
}