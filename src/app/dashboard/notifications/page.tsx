'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Truck, Search, Bell, Check, Trash2, Eye, RefreshCw, Loader2, Clock } from 'lucide-react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import type { AppNotification } from '@/types';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import NotificationModal from '@/components/dashboard/notification-modal';
import { useToast } from '@/hooks/use-toast';

export default function NotificationsPage() {
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedNotification, setSelectedNotification] = useState<AppNotification | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setNotifications(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppNotification)));
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            const response = await fetch('/api/sync-notifications', { method: 'POST' });
            if (response.ok) {
                toast({ title: 'Sync Triggered', description: 'Checking for Steadfast updates...' });
            }
        } finally {
            setIsSyncing(false);
        }
    };

    const handleDelete = async (id: string) => {
        await deleteDoc(doc(db, 'notifications', id));
        toast({ variant: 'destructive', title: 'Deleted' });
    };

    const filtered = notifications.filter(n => 
        n.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.invoice.includes(searchQuery) ||
        n.deliveryStatus.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getStatusColor = (status: string) => {
        const s = status.toLowerCase();
        if (s.includes('delivered')) return 'bg-emerald-500/10 text-emerald-600 border-emerald-200';
        if (s.includes('review') || s.includes('hold')) return 'bg-amber-500/10 text-amber-600 border-amber-200';
        if (s.includes('cancel') || s.includes('return')) return 'bg-rose-500/10 text-rose-600 border-rose-200';
        return 'bg-blue-500/10 text-blue-600 border-blue-200';
    };

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-8 bg-background/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-primary">Notification Vault</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Audit trail of logistics intelligence</p>
                </div>
                <Button onClick={handleSync} disabled={isSyncing} className="rounded-[5px] shadow-lg shadow-primary/20 h-11 px-6 font-black uppercase tracking-widest text-[10px]">
                    {isSyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} Refresh Intel
                </Button>
            </div>

            <Card className="rounded-[5px] border-none shadow-2xl bg-card/50 backdrop-blur-xl overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between pb-6">
                    <div className="space-y-1">
                        <CardTitle className="text-xl font-black uppercase tracking-tight">System Alerts</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Logistics & Consignment Sync</CardDescription>
                    </div>
                    <div className="relative w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-40" />
                        <Input 
                            placeholder="Trace alerts..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="h-10 pl-10 rounded-[5px] bg-background/50 border-none shadow-inner text-xs font-bold" 
                        />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                    <TableHead className="text-[9px] font-black uppercase text-white/60 py-4 pl-8">Timestamp</TableHead>
                                    <TableHead className="text-[9px] font-black uppercase text-white/60">Source</TableHead>
                                    <TableHead className="text-[9px] font-black uppercase text-white/60">Intelligence</TableHead>
                                    <TableHead className="text-[9px] font-black uppercase text-white/60">Client</TableHead>
                                    <TableHead className="text-[9px] font-black uppercase text-white/60">Status</TableHead>
                                    <TableHead className="text-right pr-8 text-[9px] font-black uppercase text-white/60">Control</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow><TableCell colSpan={6} className="py-20 text-center opacity-20 uppercase font-black tracking-widest text-xs">Syncing Cloud Intelligence...</TableCell></TableRow>
                                ) : filtered.length === 0 ? (
                                    <TableRow><TableCell colSpan={6} className="py-20 text-center opacity-20 uppercase font-black tracking-widest text-xs">No Records Found</TableCell></TableRow>
                                ) : (
                                    filtered.map((n) => (
                                        <TableRow key={n.id} className={cn("group border-b border-border/20 hover:bg-muted/40 transition-colors", !n.read && "bg-primary/[0.02]")}>
                                            <TableCell className="py-4 pl-8">
                                                <div className="flex items-center gap-2">
                                                    {!n.read && <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />}
                                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">{n.createdAt ? format(new Date(n.createdAt?.seconds * 1000), 'dd MMM, hh:mm a') : 'Now'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell><Badge variant="outline" className="text-[8px] font-black uppercase rounded-[3px] border-primary/20 text-primary/60">{n.source}</Badge></TableCell>
                                            <TableCell>
                                                <div className="flex flex-col">
                                                    <span className="text-[11px] font-black uppercase">#{n.invoice}</span>
                                                    <span className="text-[9px] font-mono text-muted-foreground opacity-60">ID: {n.consignmentId || '---'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="font-bold text-xs uppercase tracking-tight">{n.customerName}</TableCell>
                                            <TableCell>
                                                <Badge className={cn("rounded-md border text-[9px] font-black uppercase tracking-widest px-2 py-0.5 shadow-none", getStatusColor(n.deliveryStatus))}>
                                                    {n.deliveryStatus}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right pr-8">
                                                <div className="flex justify-end gap-2">
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 text-primary" onClick={() => setSelectedNotification(n)}><Eye className="h-4 w-4" /></Button>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-rose-100 text-rose-600" onClick={() => handleDelete(n.id)}><Trash2 className="h-4 w-4" /></Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <NotificationModal 
                notification={selectedNotification} 
                isOpen={!!selectedNotification} 
                onOpenChange={(open) => !open && setSelectedNotification(null)} 
            />
        </div>
    );
}
