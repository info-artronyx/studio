
'use client';

import React, { useState, useEffect } from 'react';
import { Bell, Truck, Check, Loader2, RefreshCw, X, ShoppingBag, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import type { AppNotification } from '@/types';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, limit, doc, updateDoc, writeBatch, where, getDocs, Timestamp } from 'firebase/firestore';
import { format, subDays } from 'date-fns';
import { cn } from '@/lib/utils';
import NotificationModal from './notification-modal';
import { useToast } from '@/hooks/use-toast';

export default function NotificationBell() {
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [selectedNotification, setSelectedNotification] = useState<AppNotification | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const { toast } = useToast();

    // Prune notifications older than 7 days from Firestore permanently
    useEffect(() => {
        const pruneOldNotifications = async () => {
            try {
                const oneWeekAgo = Timestamp.fromDate(subDays(new Date(), 7));
                const q = query(collection(db, 'notifications'), where('createdAt', '<', oneWeekAgo));
                const snap = await getDocs(q);
                if (!snap.empty) {
                    const batch = writeBatch(db);
                    snap.docs.forEach(d => batch.delete(d.ref));
                    await batch.commit();
                    console.log(`Cleaned up ${snap.size} legacy notifications.`);
                }
            } catch (e) {
                console.error("Auto-Prune failed:", e);
            }
        };
        pruneOldNotifications();
    }, []);

    useEffect(() => {
        const q = query(
            collection(db, 'notifications'),
            orderBy('createdAt', 'desc'),
            limit(30)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppNotification));
            setNotifications(fetched);
            setUnreadCount(fetched.filter(n => !n.read).length);
        });

        return () => unsubscribe();
    }, []);

    const handleMarkAllRead = async () => {
        const batch = writeBatch(db);
        notifications.filter(n => !n.read).forEach(n => {
            batch.update(doc(db, 'notifications', n.id), { read: true });
        });
        await batch.commit();
        toast({ title: 'Acknowledge Complete' });
    };

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            const response = await fetch('/api/sync-notifications', { method: 'POST' });
            const data = await response.json();
            if (response.ok) {
                toast({ title: 'Intelligence Synced', description: `Processed ${data.processed} logistics updates.` });
            }
        } finally {
            setIsSyncing(false);
        }
    };

    return (
        <>
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" size="icon" className="relative rounded-full border-primary/20 hover:bg-primary/5 transition-all h-10 w-10 group active:scale-95">
                        <Bell className="h-5 w-5 text-primary group-hover:animate-bounce" />
                        {unreadCount > 0 && (
                            <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 bg-primary text-[10px] font-black border-2 border-background animate-in zoom-in">
                                {unreadCount}
                            </Badge>
                        )}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[350px] p-0 border-none shadow-2xl bg-card/95 backdrop-blur-xl rounded-[5px] z-[100]" align="end">
                    <div className="p-4 bg-primary text-white flex items-center justify-between rounded-t-[5px]">
                        <div className="flex items-center gap-2">
                            <Truck className="h-4 w-4" />
                            <h3 className="text-xs font-black uppercase tracking-widest">Intelligence Link</h3>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-white/60 hover:text-white hover:bg-white/10" onClick={handleSync} disabled={isSyncing}>
                                <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} />
                            </Button>
                            {unreadCount > 0 && (
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-white/60 hover:text-white hover:bg-white/10" onClick={handleMarkAllRead}>
                                    <Check className="h-3.5 w-3.5" />
                                </Button>
                            )}
                        </div>
                    </div>
                    
                    <ScrollArea className="h-[400px]">
                        <div className="flex flex-col">
                            {notifications.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-24 text-muted-foreground opacity-30">
                                    <Bell className="h-12 w-12 mb-4" />
                                    <p className="text-[10px] font-black uppercase tracking-widest">Quiet Signal</p>
                                </div>
                            ) : (
                                notifications.map((n) => {
                                    const isCourier = n.source === 'steadfast';
                                    const label = isCourier ? 'STEADFAST' : 'DROPX';
                                    return (
                                        <button
                                            key={n.id}
                                            onClick={() => setSelectedNotification(n)}
                                            className={cn(
                                                "flex flex-col gap-1 p-4 text-left border-b border-border/30 hover:bg-muted/50 transition-all relative overflow-hidden group",
                                                !n.read && "bg-primary/[0.03]"
                                            )}
                                        >
                                            {!n.read && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                                            <div className="flex justify-between items-center mb-1">
                                                <Badge variant="outline" className={cn(
                                                    "text-[7px] font-black tracking-[0.2em] h-4 rounded-[2px] border-none px-1.5",
                                                    isCourier ? "bg-blue-500/10 text-blue-600" : "bg-primary/10 text-primary"
                                                )}>
                                                    {label}
                                                </Badge>
                                                <span className="text-[9px] font-bold text-muted-foreground">
                                                    {n.createdAt ? format(new Date(n.createdAt?.seconds * 1000), 'hh:mm a') : 'Now'}
                                                </span>
                                            </div>
                                            <p className="text-xs font-black uppercase tracking-tight text-foreground">{n.customerName}</p>
                                            <div className="flex items-center justify-between mt-1">
                                                <span className="text-[10px] font-bold text-muted-foreground truncate max-w-[200px]">
                                                    {isCourier ? `SF Status: ${n.deliveryStatus}` : `INV: #${n.invoice} — ${n.deliveryStatus}`}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </ScrollArea>
                    <div className="p-3 bg-muted/30 text-center border-t">
                        <Button variant="link" className="text-[10px] font-black uppercase tracking-widest text-primary h-auto p-0 hover:no-underline" asChild>
                            <a href="/dashboard/notifications">Access Full Vault</a>
                        </Button>
                    </div>
                </PopoverContent>
            </Popover>

            <NotificationModal 
                notification={selectedNotification} 
                isOpen={!!selectedNotification} 
                onOpenChange={(open) => !open && setSelectedNotification(null)} 
            />
        </>
    );
}
