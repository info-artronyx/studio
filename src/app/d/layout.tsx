
'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { User, Reseller } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { ShoppingBag } from 'lucide-react';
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


export default function DropshipperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const impersonatedId = searchParams.get('impersonate');
  const { toast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [reseller, setReseller] = useState<Reseller | null>(null);
  const [loading, setLoading] = useState(true);
  const [originalUser, setOriginalUser] = useState<User | null>(null);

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

                if (impersonatedId && loggedInUser.role === 'admin') {
                    setOriginalUser(loggedInUser);
                    targetUserId = impersonatedId;
                } else if (loggedInUser.role !== 'dropshipper') {
                     toast({ variant: 'destructive', title: 'Access Denied', description: 'You do not have permission to view this page.'});
                    router.push('/dashboard');
                    return;
                } else if (impersonatedId) {
                    router.push('/d');
                    return;
                }
                
                const dropshipperUserRef = doc(db, 'users', targetUserId);
                const dropshipperUserSnap = await getDoc(dropshipperUserRef);

                const dropshipperDataRef = doc(db, 'dropshippers', targetUserId);
                const dropshipperDataSnap = await getDoc(dropshipperDataRef);

                if (dropshipperUserSnap.exists() && dropshipperDataSnap.exists()) {
                    const dropshipperUser = { id: dropshipperUserSnap.id, ...dropshipperUserSnap.data() } as User;
                    const dropshipperData = { id: dropshipperDataSnap.id, ...dropshipperDataSnap.data() } as Reseller;
                     if (!dropshipperUser.avatarUrl) {
                         dropshipperUser.avatarUrl = `https://avatar.vercel.sh/${dropshipperUser.email || dropshipperUser.id}.png`;
                    }
                    setUser(dropshipperUser);
                    setReseller(dropshipperData);
                } else {
                     toast({ variant: 'destructive', title: 'Error', description: 'Could not find dropshipper data.'});
                     router.push(loggedInUser.role === 'admin' ? '/dashboard/drop-wholesale' : '/');
                }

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
                    <Skeleton className="h-4 w-4 rounded-full animate-pulse" />
                    <p className="text-muted-foreground">Authenticating...</p>
                </div>
            </div>
        </div>
    );
  }
  
  const childrenWithProps = React.Children.map(children, child => {
    if (React.isValidElement(child)) {
        return React.cloneElement(child as React.ReactElement<{ user: User, reseller: Reseller }>, { user: user!, reseller: reseller! });
    }
    return child;
  });
  
  const headerUser = impersonatedId && originalUser ? originalUser : user;

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full flex-col bg-background">
          {impersonatedId && originalUser?.role === 'admin' && (
              <div className="bg-yellow-400 text-yellow-900 text-center p-2 text-sm font-semibold">
                  You are viewing as {user?.name}. <Link href="/dashboard/drop-wholesale" className="underline font-bold">Return to Admin View</Link>
              </div>
          )}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-background/80 backdrop-blur-lg px-4 sm:px-6">
              <div className="flex items-center gap-2">
                  <ShoppingBag className="h-6 w-6 text-primary"/>
                  <h1 className="text-2xl font-bold" style={{fontFamily: 'Handjet, sans-serif'}}>
                      <span className="text-foreground">DROP</span><span className="text-primary">TRONYX</span>
                  </h1>
              </div>
              <div className="ml-auto flex items-center gap-2 sm:gap-4">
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
                      <DropdownMenuItem onClick={handleLogout}>
                          Logout
                      </DropdownMenuItem>
                      </DropdownMenuContent>
                  </DropdownMenu>
              </div>
          </header>
          <main className="flex-1 p-4 sm:px-6 sm:py-0">
              {childrenWithProps}
          </main>
           <Tooltip>
              <TooltipTrigger asChild>
                  <a
                      href="https://wa.me/8801615923340"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="fixed bottom-6 right-6 z-50 h-14 w-14 bg-[#25D366] text-white rounded-full flex items-center justify-center shadow-lg transform-gpu transition-transform hover:scale-110"
                  >
                       <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="28"
                          height="28"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                      >
                          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                      </svg>
                  </a>
              </TooltipTrigger>
              <TooltipContent side="left">
                  <p>Contact Support</p>
              </TooltipContent>
          </Tooltip>
          <footer className="text-center p-4 text-xs text-muted-foreground border-t">
              <p className="font-gebola text-base ml-1">
                  by <span className="text-primary">artronyx.</span>
              </p>
          </footer>
      </div>
    </TooltipProvider>
  );
}

