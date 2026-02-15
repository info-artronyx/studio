
'use client';

import React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ShoppingBag, Wallet, Box, TrendingUp, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export default function BottomNav() {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();

    const navItems = [
        { label: 'Orders', icon: ShoppingBag, value: 'orders' },
        { label: 'Expense', icon: Wallet, value: 'expense' },
        { label: 'Add Order', icon: Plus, value: 'add', isCenter: true },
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
            <TooltipProvider delayDuration={0}>
                <nav className="pointer-events-auto flex items-center gap-2 p-2 bg-background/60 backdrop-blur-2xl border border-white/20 dark:border-primary/20 rounded-full shadow-[0_15px_35px_rgba(0,0,0,0.2)]">
                    {navItems.map((item) => {
                        const isActive = currentTab === item.value;
                        
                        if (item.isCenter) {
                            return (
                                <Tooltip key={item.label}>
                                    <TooltipTrigger asChild>
                                        <button
                                            onClick={() => handleNavClick(item)}
                                            className="flex items-center justify-center h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-[0_0_20px_hsl(var(--primary)/0.4)] transform active:scale-95 transition-all mx-1 border-4 border-background"
                                        >
                                            <item.icon className="h-8 w-8" />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="bg-primary text-white border-none mb-4 font-bold">
                                        {item.label}
                                    </TooltipContent>
                                </Tooltip>
                            );
                        }

                        return (
                            <Tooltip key={item.label}>
                                <TooltipTrigger asChild>
                                    <button
                                        onClick={() => handleNavClick(item)}
                                        className={cn(
                                            "flex items-center justify-center h-12 w-12 rounded-full transition-all duration-300",
                                            isActive ? "text-primary bg-primary/10 shadow-inner" : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                                        )}
                                    >
                                        <item.icon className={cn("h-6 w-6", isActive && "scale-110")} />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="bg-slate-900 text-white border-none mb-4 text-[10px] font-bold uppercase tracking-widest">
                                    {item.label}
                                </TooltipContent>
                            </Tooltip>
                        );
                    })}
                </nav>
            </TooltipProvider>
        </div>
    );
}
