'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Header from '@/components/dashboard/header';
import type { Order, UserRole, User } from '@/types';
import { collection, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { Skeleton } from '@/components/ui/skeleton';

export default function DropshipperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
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
            } else {
                 userData = { 
                     id: firebaseUser.uid, 
                     email: firebaseUser.email || '', 
                     name: firebaseUser.displayName || 'Unnamed User', 
                     role: 'Viewer',
                };
            }
            
            if (!userData.avatarUrl) {
                userData.avatarUrl = `https://avatar.vercel.sh/${userData.email || firebaseUser.uid}.png`;
            }
            
            if (userData.role !== 'dropshipper') {
                router.push('/dashboard');
                return;
            }

            setUser(userData);
        } else {
            setUser(null);
            router.push('/');
        }
        setLoading(false);
    });

    return () => {
        unsubscribeAuth();
    };
  }, [router]);
  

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
  
  const childrenWithProps = React.Children.map(children, child => {
    if (React.isValidElement(child)) {
        return React.cloneElement(child, { user } as { user: User });
    }
    return child;
  });

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
        <Header orders={[]} navItems={[]} settingsNav={null} user={user} />
        <main className="flex-1 p-4 sm:px-6 sm:py-0">
            {childrenWithProps}
        </main>
    </div>
  );
}
