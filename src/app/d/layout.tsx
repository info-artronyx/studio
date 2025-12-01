'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Header from '@/components/dashboard/header';
import type { User } from '@/types';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';

export default function DropshipperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const impersonatedId = searchParams.get('impersonate');

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [originalUser, setOriginalUser] = useState<User | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
            const userDocRef = doc(db, "users", firebaseUser.uid);
            const userDocSnap = await getDoc(userDocRef);

            if (userDocSnap.exists()) {
                const adminUser = { id: userDocSnap.id, ...userDocSnap.data() } as User;
                setOriginalUser(adminUser);

                if (impersonatedId && adminUser.role === 'admin') {
                    // Admin is impersonating a dropshipper
                    const dropshipperDocRef = doc(db, "users", impersonatedId);
                    const dropshipperDocSnap = await getDoc(dropshipperDocRef);
                    if (dropshipperDocSnap.exists()) {
                        const dropshipperUser = { id: dropshipperDocSnap.id, ...dropshipperDocSnap.data() } as User;
                        if (!dropshipperUser.avatarUrl) {
                             dropshipperUser.avatarUrl = `https://avatar.vercel.sh/${dropshipperUser.email || dropshipperUser.id}.png`;
                        }
                        setUser(dropshipperUser);
                    } else {
                        // Dropshipper not found, redirect admin
                        router.push('/dashboard/drop-wholesale');
                    }
                } else if (adminUser.role === 'dropshipper') {
                    // Normal dropshipper login
                    if (!adminUser.avatarUrl) {
                        adminUser.avatarUrl = `https://avatar.vercel.sh/${adminUser.email || firebaseUser.uid}.png`;
                    }
                    setUser(adminUser);
                } else {
                    // Admin trying to access /d without impersonating
                    router.push('/dashboard');
                }
            } else {
                // User document doesn't exist, redirect to login
                 router.push('/');
            }
        } else {
            // No firebase user, redirect to login
            router.push('/');
        }
        setLoading(false);
    });

    return () => unsubscribeAuth();
  }, [router, impersonatedId]);
  

  if (loading || !user) {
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
        // Pass user to child components
        return React.cloneElement(child, { user: user } as { user: User });
    }
    return child;
  });
  
  const headerUser = impersonatedId && originalUser ? originalUser : user;

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
         {impersonatedId && originalUser?.role === 'admin' && (
            <div className="bg-yellow-400 text-yellow-900 text-center p-2 text-sm font-semibold">
                You are viewing as {user.name}. <Link href="/dashboard/drop-wholesale" className="underline font-bold">Return to Admin View</Link>
            </div>
        )}
        <Header orders={[]} navItems={[]} settingsNav={null} user={headerUser} />
        <main className="flex-1 p-4 sm:px-6 sm:py-0">
            {childrenWithProps}
        </main>
    </div>
  );
}
