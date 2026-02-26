'use client';

import React, { useState, useEffect, useRef } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, query, where, orderBy, doc, addDoc, serverTimestamp, updateDoc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import type { Ticket, User } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { MessageCircle, Send, PlusCircle, Loader2, User as UserIcon, Bot, X, Search, Hash } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export default function SupportPage() {
    const [user, setUser] = useState<User | null>(null);
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
    const [loading, setLoading] = useState(true);
    const [newMessage, setNewMessage] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [newTicketSubject, setNewSubject] = useState('');
    const [isSending, setIsSending] = useState(false);
    const { toast } = useToast();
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
        if (!user?.id) return;

        const q = query(
            collection(db, 'tickets'),
            where('resellerId', '==', user.id),
            orderBy('updatedAt', 'desc')
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            setTickets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Ticket)));
            setLoading(false);
        });

        return () => unsubscribe();
    }, [user?.id]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [selectedTicket?.messages]);

    const handleCreateTicket = async () => {
        if (!newTicketSubject.trim() || !user) return;
        setIsSending(true);
        try {
            const ticketData: Omit<Ticket, 'id'> = {
                subject: newTicketSubject,
                resellerId: user.id,
                resellerName: user.name,
                status: 'open',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                messages: [{
                    id: Date.now().toString(),
                    senderId: user.id,
                    senderName: user.name,
                    text: `Assistance requested for: ${newTicketSubject}`,
                    createdAt: new Date().toISOString()
                }]
            };
            const ticketRef = await addDoc(collection(db, 'tickets'), ticketData);
            
            // Notification for Admin
            await addDoc(collection(db, 'notifications'), {
                notificationId: `ticket_${ticketRef.id}`,
                source: 'ticket',
                ticketId: ticketRef.id,
                invoice: 'SUPPORT',
                customerName: user.name,
                customerPhone: user.phone || '',
                deliveryStatus: 'New Ticket',
                steadfastNote: `New support ticket from ${user.name}: ${newTicketSubject}`,
                read: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                metadata: {
                    senderName: user.name,
                    messageText: newTicketSubject
                }
            });

            setIsCreating(false);
            setNewSubject('');
            toast({ title: 'Protocol Initiated', description: 'Support will respond within 4-6 hours.' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not open ticket.' });
        } finally {
            setIsSending(false);
        }
    };

    const handleSendMessage = async () => {
        if (!newMessage.trim() || !selectedTicket || !user) return;
        setIsSending(true);
        try {
            const message = {
                id: Date.now().toString(),
                senderId: user.id,
                senderName: user.name,
                text: newMessage,
                createdAt: new Date().toISOString()
            };
            
            const ticketRef = doc(db, 'tickets', selectedTicket.id);
            await updateDoc(ticketRef, {
                messages: [...selectedTicket.messages, message],
                updatedAt: serverTimestamp(),
                status: 'open'
            });

            // Notification for Admin
            await addDoc(collection(db, 'notifications'), {
                notificationId: `msg_${Date.now()}`,
                source: 'ticket',
                ticketId: selectedTicket.id,
                invoice: 'SUPPORT',
                customerName: user.name,
                customerPhone: user.phone || '',
                deliveryStatus: 'New Message',
                steadfastNote: `${user.name} sent a message in support ticket.`,
                read: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                metadata: {
                    senderName: user.name,
                    messageText: newMessage
                }
            });

            setNewMessage('');
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error', description: 'Message failed to send.' });
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50 min-h-[calc(100vh-64px)]">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-primary">Support Hub</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Authorized assistance channel</p>
                </div>
                <Button onClick={() => setIsCreating(true)} className="rounded-[5px] shadow-xl shadow-primary/20 h-11 px-6 font-black uppercase tracking-widest text-[10px]">
                    <PlusCircle className="mr-2 h-4 w-4" /> Open New Ticket
                </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <Card className="lg:col-span-4 border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                    <CardHeader className="border-b border-border/20 p-6">
                        <CardTitle className="text-lg font-black uppercase tracking-tight">Active Logs</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase opacity-50">Current and resolved discussions</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <ScrollArea className="h-[500px]">
                            {loading ? (
                                <div className="p-12 text-center opacity-20 uppercase font-black tracking-widest text-[10px] animate-pulse">Syncing encrypted logs...</div>
                            ) : tickets.length === 0 ? (
                                <div className="p-12 text-center text-muted-foreground italic text-xs uppercase tracking-widest opacity-40 font-black">Zero signals detected.</div>
                            ) : (
                                tickets.map(t => (
                                    <button
                                        key={t.id}
                                        onClick={() => setSelectedTicket(t)}
                                        className={cn(
                                            "w-full p-6 text-left border-b border-border/20 transition-all group flex flex-col gap-2 relative overflow-hidden",
                                            selectedTicket?.id === t.id ? "bg-primary/5" : "hover:bg-muted/30"
                                        )}
                                    >
                                        {selectedTicket?.id === t.id && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                                        <div className="flex justify-between items-center">
                                            <Badge variant="outline" className={cn("text-[8px] font-black uppercase rounded-[3px] border-none px-2 py-0.5", 
                                                t.status === 'open' ? 'bg-amber-500/10 text-amber-600' : 'bg-emerald-500/10 text-emerald-600'
                                            )}>
                                                {t.status}
                                            </Badge>
                                            <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-40">
                                                {t.updatedAt?.seconds ? format(new Date(t.updatedAt.seconds * 1000), 'dd MMM') : 'Now'}
                                            </span>
                                        </div>
                                        <p className="font-black text-sm tracking-tight uppercase group-hover:text-primary transition-colors truncate">{t.subject}</p>
                                        <p className="text-[10px] text-muted-foreground line-clamp-1 opacity-60 italic leading-relaxed">"{t.messages[t.messages.length - 1]?.text}"</p>
                                    </button>
                                ))
                            )}
                        </ScrollArea>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-8 border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden flex flex-col">
                    {selectedTicket ? (
                        <>
                            <CardHeader className="bg-primary p-6 text-white flex flex-row items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="p-3 rounded-xl bg-white/20 backdrop-blur-md">
                                        <MessageCircle className="h-6 w-6" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-xl font-black uppercase tracking-tighter">{selectedTicket.subject}</CardTitle>
                                        <CardDescription className="text-white/60 text-[10px] font-bold uppercase tracking-widest">ID: #{selectedTicket.id.slice(-6).toUpperCase()}</CardDescription>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon" onClick={() => setSelectedTicket(null)} className="text-white/60 hover:text-white rounded-full">
                                    <X className="h-5 w-5" />
                                </Button>
                            </CardHeader>
                            <CardContent className="flex-1 p-0 flex flex-col h-[500px]">
                                <ScrollArea className="flex-1 p-6">
                                    <div className="space-y-6">
                                        {selectedTicket.messages.map((m, idx) => {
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
                                                    <span className="text-[8px] font-black uppercase tracking-widest opacity-30 px-1">
                                                        {m.createdAt ? format(new Date(m.createdAt), 'hh:mm a') : 'Now'}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                        <div ref={scrollRef} />
                                    </div>
                                </ScrollArea>
                                <div className="p-6 bg-muted/30 border-t border-border/20">
                                    <div className="flex gap-3">
                                        <Input 
                                            placeholder="Compose message..." 
                                            value={newMessage} 
                                            onChange={e => setNewMessage(e.target.value)} 
                                            onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
                                            className="flex-1 h-12 rounded-[5px] bg-background border-none shadow-inner font-medium text-sm"
                                        />
                                        <Button onClick={handleSendMessage} disabled={isSending || !newMessage.trim()} className="h-12 w-12 rounded-[5px] shadow-xl shadow-primary/20 bg-primary p-0">
                                            {isSending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                                        </Button>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center py-32 text-muted-foreground opacity-30">
                                <div className="p-6 rounded-full bg-muted/20 mb-4 animate-in zoom-in duration-500">
                                    <MessageCircle className="h-20 w-20" />
                                </div>
                                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Select a discussion to begin assistance</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Dialog open={isCreating} onOpenChange={setIsCreating}>
                <DialogContent className="max-w-md rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl">
                    <div className="bg-primary p-6 text-white">
                        <DialogTitle className="text-2xl font-black tracking-tight uppercase">New Request</DialogTitle>
                        <DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest mt-1">Authorized Support Opening Protocol</DialogDescription>
                    </div>
                    <div className="p-8 space-y-6">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase opacity-40 ml-1">Assistance Subject*</Label>
                            <Input 
                                placeholder="e.g., Payout Status, Inventory Sourcing" 
                                value={newTicketSubject} 
                                onChange={e => setNewSubject(e.target.value)}
                                className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-sm uppercase"
                            />
                        </div>
                        <div className="p-4 rounded-[5px] bg-primary/5 border border-primary/20 flex items-center gap-3">
                            <Bot className="h-5 w-5 text-primary" />
                            <p className="text-[10px] font-bold uppercase text-primary/60 tracking-widest leading-relaxed">Support staff typically responds within 4-6 business hours.</p>
                        </div>
                    </div>
                    <DialogFooter className="p-6 bg-muted/30 border-t flex flex-row gap-3">
                        <Button variant="ghost" onClick={() => setIsCreating(false)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Abort</Button>
                        <Button onClick={handleCreateTicket} disabled={isSending || !newTicketSubject.trim()} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20 bg-primary text-white">
                            {isSending ? <Loader2 className="animate-spin h-4 w-4" /> : 'Authorize Protocol'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}