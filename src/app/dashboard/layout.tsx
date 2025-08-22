
'use client';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Home, Users, LineChart, Truck, Settings, Handshake, Landmark, Lock, PlugZap } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet';
import Header from '@/components/dashboard/header';
import { cn } from '@/lib/utils';
import type { Order, UserRole } from '@/types';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import Image from 'next/image';

// This would come from your authentication context in a real app
const MOCK_USER_ROLE: UserRole = 'Admin'; 

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [orders, setOrders] = React.useState<Order[]>([]);

  React.useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'orders'), (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });
    return () => unsubscribe();
  }, []);

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: Home, adminOnly: false },
    { href: '/dashboard/customers', label: 'Customers', icon: Users, adminOnly: false },
    { href: '/dashboard/profit-tracker', label: 'Profit Tracker', icon: LineChart, adminOnly: false },
    { href: '/dashboard/supplier-payments', label: 'Supplier Hub', icon: Truck, adminOnly: false },
    { href: '/dashboard/partners', label: 'Partnership', icon: Handshake, adminOnly: true },
    { href: '/dashboard/investors', label: 'Investors', icon: Landmark, adminOnly: true },
  ];

  const settingsNav = { href: '/dashboard/settings', label: 'Settings', icon: Settings, adminOnly: false };
  
  const visibleNavItems = navItems.filter(item => !item.adminOnly || MOCK_USER_ROLE === 'Admin');

  const renderDesktopNav = () => (
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-20 flex-col border-r bg-black/30 backdrop-blur-lg sm:flex">
      <nav className="flex flex-col items-center gap-4 px-2 sm:py-5">
        <Link
          href="/dashboard"
          className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-lg text-lg font-gebola text-white md:h-9 md:w-9 md:text-base"
          style={{ 
            background: 'radial-gradient(circle, hsl(var(--neon-red)/0.8) 0%, hsl(var(--neon-red)/0.3) 100%)',
            boxShadow: '0 0 15px hsl(var(--neon-red)/0.5)'
          }}
        >
          <span className="text-xl transition-all group-hover:scale-110">a.</span>
          <span className="sr-only">Artronyx Vision</span>
        </Link>
        {visibleNavItems.map((item) => (
          <Tooltip key={item.label}>
            <TooltipTrigger asChild>
              <Link
                href={item.href}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8 hover:bg-cyber-purple/20 hover:shadow-[0_0_15px_hsl(var(--cyber-purple)/0.5)]",
                  { "bg-cyber-purple/30 text-white shadow-[0_0_15px_hsl(var(--cyber-purple)/0.5)]": pathname === item.href }
                )}
              >
                <item.icon className="h-5 w-5" />
                {item.adminOnly && <Lock className="absolute h-3 w-3 -bottom-1 -right-1 text-yellow-500" />}
                <span className="sr-only">{item.label}</span>
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right" className="bg-cyber-purple text-white border-cyber-purple/50">{item.label}</TooltipContent>
          </Tooltip>
        ))}
      </nav>
      <nav className="mt-auto flex flex-col items-center gap-4 px-2 sm:py-5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href={settingsNav.href}
              className={cn("flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8 hover:bg-cyber-purple/20 hover:shadow-[0_0_15px_hsl(var(--cyber-purple)/0.5)]",
               { "bg-cyber-purple/30 text-white shadow-[0_0_15px_hsl(var(--cyber-purple)/0.5)]": pathname.startsWith(settingsNav.href) }
              )}
            >
              <Settings className="h-5 w-5" />
              <span className="sr-only">Settings</span>
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right" className="bg-cyber-purple text-white border-cyber-purple/50">Settings</TooltipContent>
        </Tooltip>
      </nav>
    </aside>
  );

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full flex-col bg-background">
        {renderDesktopNav()}
        <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-20">
          <Header orders={orders} navItems={visibleNavItems} settingsNav={settingsNav} />
          <main className="flex-1 p-4 sm:px-6 sm:py-0">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}
