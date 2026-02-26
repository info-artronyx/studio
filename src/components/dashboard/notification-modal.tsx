
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { AppNotification, Ticket, User, Reseller } from '@/types';
import { Truck, MapPin, Phone, MessageCircle, Send, X, Loader2, ShoppingBag, Store, User as UserIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { doc, updateDoc, onSnapshot, getDoc, serverTimestamp, addDoc, collection } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { Separator } from '@/components/ui/separator';

type NotificationModalProps = {
    notification: AppNotification | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
};

export default function NotificationModal({ notification, isOpen, onOpenChange }: NotificationModalProps) {
    const [user, setUser] = useState<User | null>(null);
    const [ticket, setTicket] = useState<Ticket | null>(null);
    const [reseller, setReseller] = useState<Reseller | null>(null);
    const [replyText, setReplyText] = useState('');
    const [isSending, setIsSending] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
            if (firebaseUser) {
                const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
                if (userDoc.exists()) {
                    setUser({ id: userDoc.id, ...userDoc.data() } as User);
                }
            }
        });
        return () => unsubscribeAuth();
    }, []);

    useEffect(() => {
        if (notification?.source === 'ticket' && notification.ticketId) {
            const unsub = onSnapshot(doc(db, 'tickets', notification.ticketId), async (docSnap) => {
                if (docSnap.exists()) {
                    const ticketData = { id: docSnap.id, ...docSnap.data() } as Ticket;
                    setTicket(ticketData);
                    
                    // Fetch Reseller Details to get Store Name and Dropshipper ID
                    const resellerSnap = await getDoc(doc(db, 'dropshippers', ticketData.resellerId));
                    if (resellerSnap.exists()) {
                        setReseller({ id: resellerSnap.id, ...resellerSnap.data() } as Reseller);
                    }
                }
            });
            return () => unsub();
        } else {
            setTicket(null);
            setReseller(null);
        }
    }, [notification]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [ticket?.messages]);

    if (!notification) return null;

    const handleMarkAsRead = async () => {
        try {
            await updateDoc(doc(db, 'notifications', notification.id), { read: true });
            onOpenChange(false);
        } catch (e) {
            console.error(e);
        }
    };

    const handleSendReply = async () => {
        if (!replyText.trim() || !ticket || !user) return;
        setIsSending(true);
        try {
            const message = {
                id: Date.now().toString(),
                senderId: user.id,
                senderName: user.name,
                text: replyText,
                createdAt: new Date().toISOString()
            };
            
            await updateDoc(doc(db, 'tickets', ticket.id), {
                messages: [...ticket.messages, message],
                updatedAt: serverTimestamp(),
                status: 'replied'
            });

            setReplyText('');
        } catch (e) {
            console.error(e);
        } finally {
            setIsSending(false);
        }
    };

    const getStatusColor = (status: string) => {
        const s = status.toLowerCase();
        if (s.includes('delivered')) return 'bg-emerald-500 text-white';
        if (s.includes('review') || s.includes('hold') || s.includes('processing') || s.includes('new')) return 'bg-amber-500 text-white';
        if (s.includes('cancel') || s.includes('return')) return 'bg-rose-500 text-white';
        return 'bg-blue-500 text-white';
    };

    const isTicket = notification.source === 'ticket';
    const isOrder = notification.source === 'order';

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className={cn("rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl", (isTicket || isOrder) ? "max-w-xl" : "max-w-sm")}>
                <div className="bg-primary p-6 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-md">
                            {isTicket ? <MessageCircle className="h-6 w-6 text-white" /> : isOrder ? <ShoppingBag className="h-6 w-6 text-white" /> : <Truck className="h-6 w-6 text-white" />}
                        </div>
                        <div>
                            <DialogTitle className="text-xl font-black tracking-tight uppercase">
                                {isTicket ? 'Support Discussion' : isOrder ? 'New Cycle Alert' : 'Logistics Intelligence'}
                            </DialogTitle>
                            <DialogDescription className="text-white/60 text-[10px] font-bold uppercase tracking-widest mt-1">
                                {isTicket ? `Subject: ${ticket?.subject || '...'}` : `Source: ${notification.source.toUpperCase()}`}
                            </DialogDescription>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                </div>

                <div className="p-0">
                    {isTicket ? (
                        <div className="flex flex-col h-[550px]">
                            {/* Dropshipper Store Info Header */}
                            <div className="px-6 py-3 bg-muted/30 border-b border-border/20 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg bg-primary/10 text-primary">
                                        <Store className="h-4 w-4" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-xs font-black uppercase tracking-tight">{reseller?.storeName || ticket?.resellerName}</span>
                                        <span className="text-[9px] font-mono font-bold text-primary opacity-70">ID: {reseller?.dropshipperId || '---'}</span>
                                    </div>
                                </div>
                                <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/20 text-primary/60">{ticket?.status}</Badge>
                            </div>

                            <ScrollArea className="flex-1 p-6">
                                <div className="space-y-6">
                                    {ticket?.messages.map((m, idx) => {
                                        const isMe = m.senderId === user?.id;
                                        return (
                                            <div key={idx} className={cn("flex flex-col gap-1.5 max-w-[85%]", isMe ? "ml-auto items-end" : "mr-auto items-start")}>
                                                <span className="text-[8px] font-black uppercase tracking-widest opacity-40 px-1">{m.senderName}</span>
                                                <div className={cn(
                                                    "p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm",
                                                    isMe ? "bg-primary text-white rounded-tr-none" : "bg-muted/50 text-foreground rounded-tl-none border border-border/50"
                                                )}>
                                                    {m.text}
                                                </div>
                                                <span className="text-[8px] font-black opacity-30 px-1">{m.createdAt ? format(new Date(m.createdAt), 'hh:mm a') : 'Now'}</span>
                                            </div>
                                        );
                                    })}
                                    <div ref={scrollRef} />
                                </div>
                            </ScrollArea>
                            <div className="p-6 bg-muted/30 border-t border-border/20">
                                <div className="flex gap-3">
                                    <Input 
                                        placeholder="Type reply..." 
                                        value={replyText} 
                                        onChange={e => setReplyText(e.target.value)} 
                                        onKeyDown={e => e.key === 'Enter' && handleSendReply()}
                                        className="flex-1 h-12 rounded-[5px] bg-background border-none shadow-inner font-medium text-sm"
                                    />
                                    <Button onClick={handleSendReply} disabled={isSending || !replyText.trim()} className="h-12 w-12 rounded-[5px] shadow-xl shadow-primary/20 bg-primary p-0">
                                        {isSending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="p-6 space-y-6">
                            <section className="space-y-4">
                                <div className="p-4 bg-muted/30 rounded-xl space-y-3 border border-border/50 shadow-inner">
                                    <div className="flex justify-between items-start">
                                        <span className="text-[10px] font-black uppercase opacity-40">Client Intel</span>
                                        <div className="text-right">
                                            <p className="font-black text-sm">{notification.customerName}</p>
                                            <p className="text-[10px] font-mono text-primary flex items-center justify-end gap-1"><Phone className="h-3 w-3" /> {notification.customerPhone}</p>
                                        </div>
                                    </div>
                                    <Separator className="opacity-20" />
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <span className="text-[10px] font-black uppercase opacity-40">Invoice</span>
                                            <p className="text-xs font-bold">#{notification.invoice}</p>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-[10px] font-black uppercase opacity-40">Network ID</span>
                                            <p className="text-xs font-bold truncate">{notification.trackingCode || notification.consignmentId || 'N/A'}</p>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <section className="space-y-3">
                                <div className="p-4 rounded-xl border border-border/50 bg-muted/10 space-y-4">
                                    <div className="flex justify-between items-center">
                                        <span className="text-[10px] font-black uppercase opacity-40">Current Signal</span>
                                        <Badge className={cn("rounded-md border-none text-[10px] font-black uppercase px-3 py-1", getStatusColor(notification.deliveryStatus))}>
                                            {notification.deliveryStatus}
                                        </Badge>
                                    </div>
                                    
                                    {notification.steadfastNote && (
                                        <div className="space-y-1.5">
                                            <span className="text-[10px] font-black uppercase opacity-40 flex items-center gap-1">
                                                <MessageCircle className="h-3 w-3" /> System Memo
                                            </span>
                                            <p className="text-xs font-medium text-foreground bg-white/50 p-3 rounded-lg border border-border/30 italic leading-relaxed">
                                                "{notification.steadfastNote}"
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-4 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="ghost" onClick={() => onOpenChange(false)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Dismiss</Button>
                    <Button onClick={handleMarkAsRead} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20 bg-primary text-white">
                        {notification.read ? 'Acknowledge' : 'Mark as Read'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
