
'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Home, Users, LineChart, Truck, Settings, Handshake, Landmark, Lock, ListTodo, ShieldCheck, PieChart, ShoppingCart, ShoppingBag } from 'lucide-react';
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
                // User document exists, merge with auth data
                userData = { 
                    id: userDocSnap.id, 
                    email: firebaseUser.email || '', 
                    name: firebaseUser.displayName || 'Unnamed User',
                    ...userDocSnap.data() 
                } as User;
            } else {
                 // User document does NOT exist, create a basic user object from auth
                 userData = { 
                     id: firebaseUser.uid, 
                     email: firebaseUser.email || '', 
                     name: firebaseUser.displayName || 'Unnamed User', 
                     role: 'Viewer', // Assign a default role
                };
            }
            
            // Ensure avatarUrl exists
            if (!userData.avatarUrl) {
                userData.avatarUrl = `https://avatar.vercel.sh/${userData.email || firebaseUser.uid}.png`;
            }

            setUser(userData);
        } else {
            // No firebaseUser, so set user to null and redirect
            setUser(null);
            router.push('/');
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
    { href: '/dashboard', label: 'Dashboard', icon: Home },
    { href: '/dashboard/customers', label: 'Customers', icon: Users },
    { href: '/dashboard/pre-orders', label: 'Pre-Orders', icon: ShoppingCart },
    { href: '/dashboard/drop-wholesale', label: 'Drop / Wholesale', icon: ShoppingBag },
    { href: '/dashboard/product-profit', label: 'Product Profit', icon: PieChart },
    { href: '/dashboard/profit-tracker', label: 'Profit Tracker', icon: LineChart },
    { href: '/dashboard/tasks', label: 'Tasks', icon: ListTodo },
    { href: '/dashboard/supplier-payments', label: 'Supplier Hub', icon: Truck },
    { href: '/dashboard/partners', label: 'Partnership', icon: Handshake },
    { href: '/dashboard/investors', label: 'Investors', icon: Landmark },
  ];

  const settingsNav = { href: '/dashboard/settings', label: 'Settings', icon: Settings };
  
  const visibleNavItems = navItems;


  const renderDesktopNav = () => (
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-20 flex-col border-r bg-background/80 backdrop-blur-lg sm:flex">
      <nav className="flex flex-col items-center gap-4 px-2 sm:py-5">
        <Link
          href="/dashboard"
          className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full text-lg font-gebola text-primary-foreground md:h-9 md:w-9 md:text-base bg-primary shadow-lg shadow-primary/30"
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
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href={settingsNav.href}
              className={cn("flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8 hover:bg-accent hover:shadow-[0_0_15px_hsl(var(--primary)/0.5)]",
               { "bg-primary/20 text-primary shadow-[0_0_15px_hsl(var(--primary)/0.5)]": pathname.startsWith(settingsNav.href) }
              )}
            >
              <Settings className="h-5 w-5" />
              <span className="sr-only">Settings</span>
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right" className="bg-primary text-primary-foreground border-primary/50">Settings</TooltipContent>
        </Tooltip>
      </nav>
    </aside>
  );

  if (loading) {
    return (
        <div className="flex items-center justify-center min-h-screen bg-background">
            <div className="flex flex-col items-center gap-4">
                 <div className="font-gebola text-6xl">
                    <span className="text-primary">a.</span>
                </div>
                <div className="flex items-center gap-2">
                    <Skeleton className="h-4 w-4 rounded-full animate-pulse" />
                    <p className="text-muted-foreground">Authenticating...</p>
                </div>
            </div>
        </div>
    );
  }
  
  if (!user) {
    return null; // The redirect is handled in the effect
  }
  
  // Pass user and setUser to specific pages that need them
  const childrenWithProps = React.Children.map(children, child => {
    if (React.isValidElement(child)) {
      if (pathname.startsWith('/dashboard/settings') || pathname === '/dashboard' || pathname.startsWith('/dashboard/profit-tracker') || pathname.startsWith('/dashboard/partners') || pathname.startsWith('/dashboard/investors')) {
         return React.cloneElement(child, { user, setUser } as { user: User, setUser: React.Dispatch<React.SetStateAction<User | null>> });
      }
    }
    return child;
  });

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full flex-col bg-background">
        {renderDesktopNav()}
        <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-20">
          <Header orders={orders} navItems={visibleNavItems} settingsNav={settingsNav} user={user} />
          <main className="flex-1 p-4 sm:px-6 sm:py-0">
             {childrenWithProps}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
