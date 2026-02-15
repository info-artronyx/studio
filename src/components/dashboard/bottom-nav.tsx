
'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ShoppingBag, Wallet, Box, TrendingUp, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function BottomNav() {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();

    const navItems = [
        { label: 'Orders', icon: ShoppingBag, value: 'orders' },
        { label: 'Expense', icon: Wallet, value: 'expense' },
        { label: 'Add', icon: Plus, value: 'add', isCenter: true },
        { label: 'Inventory', icon: Box, value: 'inventory' },
        { label: 'Cashflow', icon: TrendingUp, value: 'cashflow' },
    ];

    const currentTab = searchParams.get('tab') || 'orders';

    const handleNavClick = (item: typeof navItems[0]) => {
        if (item.isCenter) {
            const params = new URLSearchParams(window.location.search);
            params.set('add-order', 'true');
            router.push(`${pathname}?${params.toString()}`);
            return;
        }
        
        const params = new URLSearchParams(window.location.search);
        params.set('tab', item.value);
        router.push(`${pathname}?${params.toString()}`);
    };

    return (
        <div className="fixed bottom-6 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none sm:hidden">
            <nav className="pointer-events-auto flex items-center gap-1 p-2 bg-background/80 backdrop-blur-xl border border-primary/20 rounded-full shadow-[0_8px_32px_rgba(0,0,0,0.2)]">
                {navItems.map((item) => {
                    const isActive = currentTab === item.value;
                    
                    if (item.isCenter) {
                        return (
                            <button
                                key={item.label}
                                onClick={() => handleNavClick(item)}
                                className="flex items-center justify-center h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/40 transform active:scale-95 transition-transform mx-2"
                            >
                                <item.icon className="h-8 w-8" />
                            </button>
                        );
                    }

                    return (
                        <button
                            key={item.label}
                            onClick={() => handleNavClick(item)}
                            className={cn(
                                "flex flex-col items-center justify-center h-12 w-14 rounded-full transition-all gap-0.5",
                                isActive ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <item.icon className={cn("h-5 w-5", isActive && "animate-pulse")} />
                            <span className="text-[10px] font-bold uppercase tracking-tighter">{item.label}</span>
                        </button>
                    );
                })}
            </nav>
        </div>
    );
}
