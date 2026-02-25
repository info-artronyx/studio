
'use client';

import React, { useState, useEffect } from 'react';
import { Bell, Truck, Check, Loader2, RefreshCw, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import type { AppNotification } from '@/types';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, limit, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import NotificationModal from './notification-modal';
import { useToast } from '@/hooks/use-toast';

export default function NotificationBell() {
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [selectedNotification, setSelectedNotification] = useState<AppNotification | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        const q = query(
            collection(db, 'notifications'),
            orderBy('createdAt', 'desc'),
            limit(20)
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
    };

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            const response = await fetch('/api/sync-notifications', { method: 'POST' });
            if (response.ok) {
                toast({ title: 'Sync Complete', description: 'Logistics data has been refreshed.' });
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsSyncing(false);
        }
    };

    const getStatusIcon = (status: string) => {
        const s = status.toLowerCase();
        if (s.includes('delivered')) return <div className="h-2 w-2 rounded-full bg-emerald-500" />;
        if (s.includes('cancel') || s.includes('return')) return <div className="h-2 w-2 rounded-full bg-rose-500" />;
        return <div className="h-2 w-2 rounded-full bg-amber-500" />;
    };

    return (
        <>
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" size="icon" className="relative rounded-full border-primary/20 hover:bg-primary/5 transition-all h-10 w-10">
                        <Bell className="h-5 w-5 text-primary" />
                        {unreadCount > 0 && (
                            <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 bg-primary text-[10px] font-black border-2 border-background animate-in zoom-in">
                                {unreadCount}
                            </Badge>
                        )}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[350px] p-0 border-none shadow-2xl bg-card/95 backdrop-blur-xl rounded-[5px] z-[100]" align="end">
                    <div className="p-4 bg-primary text-white flex items-center justify-between rounded-t-[5px]">
                        <h3 className="text-xs font-black uppercase tracking-widest flex items-center gap-2"><Truck className="h-4 w-4" /> Logistics Alerts</h3>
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
                                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground opacity-30">
                                    <Bell className="h-12 w-12 mb-2" />
                                    <p className="text-[10px] font-black uppercase tracking-widest">No Recent Intel</p>
                                </div>
                            ) : (
                                notifications.map((n) => (
                                    <button
                                        key={n.id}
                                        onClick={() => setSelectedNotification(n)}
                                        className={cn(
                                            "flex flex-col gap-1 p-4 text-left border-b border-border/30 hover:bg-muted/50 transition-colors relative",
                                            !n.read && "bg-primary/[0.03]"
                                        )}
                                    >
                                        {!n.read && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                                        <div className="flex justify-between items-center">
                                            <span className="text-[10px] font-black uppercase text-primary/60">Delivery Update</span>
                                            <div className="flex items-center gap-1.5">
                                                {getStatusIcon(n.deliveryStatus)}
                                                <span className="text-[9px] font-bold text-muted-foreground">{n.updatedAt ? format(new Date(n.updatedAt?.seconds * 1000), 'hh:mm a') : 'Now'}</span>
                                            </div>
                                        </div>
                                        <p className="text-xs font-black uppercase tracking-tight text-foreground">{n.customerName}</p>
                                        <div className="flex items-center justify-between mt-1">
                                            <span className="text-[10px] font-bold text-muted-foreground truncate max-w-[180px]">#{n.invoice} — {n.deliveryStatus}</span>
                                            <Badge variant="outline" className="text-[8px] font-black h-4 px-1.5 rounded-[3px] opacity-40">Steadfast</Badge>
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </ScrollArea>
                    <div className="p-3 bg-muted/30 text-center border-t">
                        <Button variant="link" className="text-[10px] font-black uppercase tracking-widest text-primary h-auto p-0 hover:no-underline" asChild>
                            <a href="/dashboard/notifications">View Notification Vault</a>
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
