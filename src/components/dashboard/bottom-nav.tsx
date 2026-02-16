
'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShoppingBag, Wallet, Box, TrendingUp, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function BottomNav() {
    const pathname = usePathname();
    const router = useRouter();

    const navItems = [
        { label: 'Orders', icon: ShoppingBag, href: '/dashboard' },
        { label: 'Expense', icon: Wallet, href: '/dashboard/expenses' },
        { label: 'Add', icon: Plus, isCenter: true },
        { label: 'Stock', icon: Box, href: '/dashboard/supplier-payments' },
        { label: 'Flow', icon: TrendingUp, href: '/dashboard/cashflow' },
    ];

    const handleNavClick = (item: typeof navItems[0]) => {
        if (item.isCenter) {
            if (pathname.includes('/expenses')) {
                router.push('/dashboard/expenses?add-expense=true');
            } else if (pathname.includes('/inventory')) {
                router.push('/dashboard/inventory?add-product=true');
            } else if (pathname.includes('/cashflow')) {
                router.push('/dashboard/cashflow?add-transaction=true');
            } else if (pathname.includes('/supplier-payments')) {
                router.push('/dashboard/supplier-payments?receive-stock=true');
            } else {
                router.push('/dashboard?add-order=true');
            }
            return;
        }
        if (item.href) {
            router.push(item.href);
        }
    };

    return (
        <nav className="fixed bottom-0 left-0 right-0 z-50 h-16 bg-background/95 backdrop-blur-xl border-t flex items-center justify-around px-2 sm:hidden shadow-[0_-5px_25px_rgba(0,0,0,0.1)]">
            {navItems.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href || ''));
                
                if (item.isCenter) {
                    return (
                        <div key={item.label} className="flex-1 flex justify-center h-full items-center">
                            <button
                                onClick={() => handleNavClick(item)}
                                className="flex items-center justify-center h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 active:scale-90 transition-all duration-200"
                            >
                                <item.icon className="h-6 w-6" />
                            </button>
                        </div>
                    );
                }

                return (
                    <button
                        key={item.label}
                        onClick={() => handleNavClick(item)}
                        className={cn(
                            "flex flex-col items-center justify-center gap-1 flex-1 h-full transition-all duration-300 relative",
                            isActive ? "text-primary" : "text-muted-foreground"
                        )}
                    >
                        {isActive && (
                            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1 bg-primary rounded-b-full shadow-[0_0_10px_hsl(var(--primary))]" />
                        )}
                        <item.icon className={cn("h-5 w-5", isActive && "scale-110")} />
                        <span className="text-[10px] font-black uppercase tracking-widest">{item.label}</span>
                    </button>
                );
            })}
        </nav>
    );
}
