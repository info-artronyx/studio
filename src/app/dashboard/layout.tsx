
'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Home, Users, LineChart, Truck, Settings, Handshake, Landmark, Lock, ListTodo, ShieldCheck, PieChart, ShoppingCart, ShoppingBag, Package } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet';
import Header from '@/components/dashboard/header';
import { cn } from '@/lib/utils';
import type { Order, UserRole, User } from '@/types';
import { collection, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import Image from 'next/image';
import { onAuthStateChanged } from 'firebase/auth';
import { Skeleton } from '@/components/ui/skeleton';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
            const userDocRef = doc(db, "users", firebaseUser.uid);
            const userDocSnap = await getDoc(userDocRef);
            
            let userData: User;

            if (userDocSnap.exists()) {
                userData = { 
                    id: userDocSnap.id, 
                    email: firebaseUser.email || '', 
                    name: firebaseUser.displayName || 'Unnamed User',
                    ...userDocSnap.data() 
                } as User;

                // This is a critical check. If a dropshipper somehow lands here, redirect them.
                if (userData.role === 'dropshipper') {
                    router.replace('/d');
                    return; // Stop further processing for this user
                }

            } else {
                 // If no user doc, they shouldn't be here.
                 router.replace('/');
                 return;
            }
            
            if (!userData.avatarUrl) {
                userData.avatarUrl = `https://avatar.vercel.sh/${userData.email || firebaseUser.uid}.png`;
            }
            
            setUser(userData);
        } else {
            // No user is logged in, send them to the login page.
            router.replace('/');
        }
        setLoading(false);
    });

    const unsubscribeOrders = onSnapshot(collection(db, 'orders'), (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });

    return () => {
        unsubscribeAuth();
        unsubscribeOrders();
    };
  }, [router]);

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: Home, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/customers', label: 'Customers', icon: Users, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/drop-wholesale', label: 'Dropshop', icon: ShoppingBag, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/pre-orders', label: 'Pre-Orders', icon: ShoppingCart, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/product-profit', label: 'Product Profit', icon: PieChart, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/profit-tracker', label: 'Profit Tracker', icon: LineChart, roles: ['Admin'] },
    { href: '/dashboard/tasks', label: 'Tasks', icon: ListTodo, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/supplier-payments', label: 'Supplier Hub', icon: Truck, roles: ['Admin', 'Staff'] },
    { href: '/dashboard/partners', label: 'Partnership', icon: Handshake, roles: ['Admin'] },
    { href: '/dashboard/investors', label: 'Investors', icon: Landmark, roles: ['Admin'] },
  ];
  
  const settingsNav = { href: '/dashboard/settings', label: 'Settings', icon: Settings, roles: ['Admin'] };

  const userNavItems = navItems.filter(item => user && item.roles.includes(user.role));
  const userSettingsNav = user && settingsNav.roles.includes(user.role) ? settingsNav : null;

  if (loading || !user) {
    return (
        <div className="flex items-center justify-center min-h-screen bg-background">
            <div className="flex flex-col items-center gap-4">
                 <div className="font-gebola text-6xl">
                    <span className="text-primary">a.</span>
                </div>
                <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-primary animate-pulse" />
                    <p className="text-muted-foreground">Authenticating & Loading Dashboard...</p>
                </div>
            </div>
        </div>
    );
  }
  
  const childrenWithProps = React.Children.map(children, child => {
    if (React.isValidElement(child)) {
        return React.cloneElement(child, { user } as { user: User });
    }
    return child;
  });

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full flex-col bg-background">
        <aside className="fixed inset-y-0 left-0 z-10 hidden w-20 flex-col border-r bg-background/80 backdrop-blur-lg sm:flex">
          <nav className="flex flex-col items-center gap-4 px-2 sm:py-5">
            <Link
              href="/dashboard"
              className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full text-lg font-gebola text-primary-foreground md:h-9 md:w-9 md:text-base bg-primary shadow-lg shadow-primary/30"
            >
               <span className="text-xl transition-all group-hover:scale-110">a.</span>
              <span className="sr-only">Artronyx Vision</span>
            </Link>
            {userNavItems.map((item) => (
              <Tooltip key={item.label}>
                <TooltipTrigger asChild>
                  <Link
                    href={item.href}
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8 hover:bg-accent hover:shadow-[0_0_15px_hsl(var(--primary)/0.5)]",
                      pathname === item.href ? "bg-primary/20 text-primary shadow-[0_0_15px_hsl(var(--primary)/0.5)]"
                      : item.href !== '/dashboard' && pathname.startsWith(item.href)
                        ? "bg-primary/20 text-primary shadow-[0_0_15px_hsl(var(--primary)/0.5)]"
                        : ""
                    )}
                  >
                    <item.icon className="h-5 w-5" />
                    <span className="sr-only">{item.label}</span>
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" className="bg-primary text-primary-foreground border-primary/50">{item.label}</TooltipContent>
              </Tooltip>
            ))}
          </nav>
          <nav className="mt-auto flex flex-col items-center gap-4 px-2 sm:py-5">
            {userSettingsNav && <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href={userSettingsNav.href}
                  className={cn("flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8 hover:bg-accent hover:shadow-[0_0_15px_hsl(var(--primary)/0.5)]",
                   { "bg-primary/20 text-primary shadow-[0_0_15px_hsl(var(--primary)/0.5)]": pathname.startsWith(userSettingsNav.href) }
                  )}
                >
                  <Settings className="h-5 w-5" />
                  <span className="sr-only">Settings</span>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right" className="bg-primary text-primary-foreground border-primary/50">Settings</TooltipContent>
            </Tooltip>}
          </nav>
        </aside>
        <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-20">
          <Header orders={orders} navItems={userNavItems} settingsNav={userSettingsNav} user={user} />
          <main className="flex-1 p-4 sm:px-6 sm:py-0">
             {childrenWithProps}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
