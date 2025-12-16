
'use client';
import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import type { User } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { ShoppingBag, Package, Menu, LayoutDashboard, Box, HandCoins, Truck, LogOut, Phone, ListChecks } from 'lucide-react';
import { ThemeToggle } from '@/components/dashboard/theme-toggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { signOut } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

function HeaderContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const impersonatedId = searchParams.get('impersonate');
  const { toast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [originalUser, setOriginalUser] = useState<User | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

   const handleLogout = async () => {
    try {
        await signOut(auth);
        toast({ title: "Logged Out", description: "You have been successfully logged out." });
        router.push('/');
    } catch (error) {
        console.error("Logout Error:", error);
        toast({ variant: 'destructive', title: "Logout Failed", description: "An error occurred while logging out." });
    }
  };


  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
            const userDocRef = doc(db, "users", firebaseUser.uid);
            const userDocSnap = await getDoc(userDocRef);

            if (userDocSnap.exists()) {
                const loggedInUser = { id: userDocSnap.id, ...userDocSnap.data() } as User;
                
                if (!loggedInUser.role) {
                     router.push('/'); // Or a "not authorized" page
                     return;
                }
                
                let targetUserId = firebaseUser.uid;
                let userForHeader = loggedInUser;

                if (impersonatedId && loggedInUser.role === 'Admin') {
                    setOriginalUser(loggedInUser);
                    targetUserId = impersonatedId;
                    
                    try {
                        const dropshipperUserSnap = await getDoc(doc(db, 'users', targetUserId));
                        if (dropshipperUserSnap.exists()) {
                            userForHeader = { id: dropshipperUserSnap.id, ...dropshipperUserSnap.data() } as User;
                        }
                    } catch (e) {
                         router.push('/dashboard');
                    }


                } else if (loggedInUser.role !== 'dropshipper') {
                     toast({ variant: 'destructive', title: 'Access Denied', description: 'You do not have permission to view this page.'});
                    router.push('/dashboard');
                    return;
                } else if (impersonatedId) {
                    // A dropshipper cannot impersonate, clear the param.
                    router.push('/d');
                    return;
                }
                
                if (!userForHeader.avatarUrl) {
                    userForHeader.avatarUrl = `https://avatar.vercel.sh/${userForHeader.email || userForHeader.id}.png`;
                }
                setUser(userForHeader);

            } else {
                 router.push('/');
            }
        } else {
            router.push('/');
        }
        setLoading(false);
    });

    return () => unsubscribeAuth();
  }, [router, impersonatedId, toast]);

  if (loading) {
      return (
         <div className="flex items-center justify-center min-h-screen bg-background">
            <div className="flex flex-col items-center gap-4">
                 <div className="font-gebola text-6xl">
                    <span className="text-primary">a.</span>
                </div>
                <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-primary animate-pulse" />
                    <p className="text-muted-foreground">Authenticating...</p>
                </div>
            </div>
        </div>
      );
  }

  const headerUser = impersonatedId && originalUser ? originalUser : user;
  
  const navItems = [
    { href: '/d', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/d/orders', label: 'My Orders', icon: ShoppingBag },
    { href: '/d/products', label: 'Products', icon: Box },
    { href: '/d/instructions', label: 'Instructions', icon: ListChecks },
    { href: '/d/payouts', label: 'Payouts', icon: HandCoins },
    { href: '/d/track', label: 'Track Order', icon: Truck },
    { href: 'https://wa.me/8801615923340', label: 'Support', icon: Phone, isExternal: true },
  ];

  return (
       <>
          {impersonatedId && originalUser?.role === 'Admin' && (
              <div className="bg-yellow-400 text-yellow-900 text-center p-2 text-sm font-semibold">
                  You are viewing as {user?.name}. <Link href="/dashboard/drop-wholesale" className="underline font-bold">Return to Admin View</Link>
              </div>
          )}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-background/80 backdrop-blur-lg px-4 sm:px-6">
              <div className="flex items-center gap-4">
                  <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
                    <SheetTrigger asChild>
                      <Button size="icon" variant="outline" className="sm:hidden">
                        <Menu className="h-5 w-5" />
                        <span className="sr-only">Toggle Menu</span>
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="left" className="sm:max-w-xs">
                       <SheetHeader className="sr-only">
                         <SheetTitle>Menu</SheetTitle>
                         <SheetDescription>Main navigation for the dropshipper dashboard.</SheetDescription>
                       </SheetHeader>
                       <nav className="grid gap-6 text-lg font-medium">
                         <Link
                            href="/d"
                            className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
                            onClick={() => setIsMobileMenuOpen(false)}
                          >
                            <ShoppingBag className="h-5 w-5 transition-all group-hover:scale-110" />
                            <span className="sr-only">Droptronyx</span>
                          </Link>
                          {navItems.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                target={item.isExternal ? '_blank' : undefined}
                                rel={item.isExternal ? 'noopener noreferrer' : undefined}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className={cn("flex items-center gap-4 px-2.5", {
                                    "text-muted-foreground hover:text-foreground": pathname !== item.href && !pathname.startsWith(item.href + '/'),
                                    "text-foreground font-semibold": pathname === item.href || pathname.startsWith(item.href + '/')
                                })}
                            >
                                <item.icon className="h-5 w-5" />
                                {item.label}
                            </Link>
                          ))}
                          <Link
                            href="#"
                            onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
                            className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                          >
                            <LogOut className="h-5 w-5" />
                            Logout
                          </Link>
                       </nav>
                    </SheetContent>
                  </Sheet>
                  <Link href="/d" className="flex items-center gap-2">
                    <ShoppingBag className="h-6 w-6 text-primary"/>
                    <h1 className="text-2xl font-bold" style={{fontFamily: 'Handjet, sans-serif'}}>
                        <span className="text-foreground">DROP</span><span className="text-primary">X</span>
                    </h1>
                   </Link>
              </div>
              <div className="hidden sm:flex items-center gap-2">
                 {navItems.map((item) => (
                    <Link
                        key={item.href}
                        href={item.href}
                        target={item.isExternal ? '_blank' : undefined}
                        rel={item.isExternal ? 'noopener noreferrer' : undefined}
                        className={cn(
                            "text-sm font-medium transition-all duration-300 px-3 py-1.5 rounded-md", 
                            {
                                "text-muted-foreground hover:bg-accent/50 hover:text-foreground": pathname !== item.href && !pathname.startsWith(item.href + '/'),
                                "bg-primary/10 text-primary font-semibold shadow-[0_0_10px_hsl(var(--primary)/0.2)]": pathname === item.href || pathname.startsWith(item.href + '/')
                            }
                        )}
                    >
                      {item.label}
                    </Link>
                ))}
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                  <ThemeToggle />
                  <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="icon" className="overflow-hidden rounded-full border-2 border-primary hover:shadow-[0_0_15px_hsl(var(--primary)/0.8)] transition-shadow">
                          <Avatar>
                          <AvatarImage src={headerUser?.avatarUrl} alt={headerUser?.name} />
                          <AvatarFallback>{headerUser?.name ? headerUser.name.charAt(0).toUpperCase() : 'U'}</AvatarFallback>
                          </Avatar>
                      </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-background/80 backdrop-blur-lg">
                      <DropdownMenuLabel>{headerUser?.name || 'My Account'}</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem>
                          {headerUser?.email}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                         <a href="https://wa.me/8801615923340" target="_blank" rel="noopener noreferrer">Support</a>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={handleLogout}>
                          Logout
                      </DropdownMenuItem>
                      </DropdownMenuContent>
                  </DropdownMenu>
              </div>
          </header>
        </>
  )

}


export default function DropshipperLayout({
  children,
}: {
  children: React.ReactNode;
}) {

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full flex-col bg-background">
          <Suspense fallback={
              <div className="flex items-center justify-center h-16">
                  <Package className="h-5 w-5 text-primary animate-pulse" />
              </div>
          }>
              <HeaderContent />
          </Suspense>
          <main className="flex-1 p-4 sm:px-6 sm:py-0">
              {children}
          </main>
          <footer className="text-center p-4 text-xs text-muted-foreground border-t">
              <p className="font-gebola text-base ml-1">
                  by <span className="text-primary">artronyx.</span>
              </p>
          </footer>
      </div>
    </TooltipProvider>
  );
}

    