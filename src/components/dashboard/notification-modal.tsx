
'use client';

import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { AppNotification } from '@/types';
import { Truck, MapPin, Phone, Hash, ExternalLink, CheckCircle2, AlertCircle, Clock, X, MessageSquare, Link2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

type NotificationModalProps = {
    notification: AppNotification | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
};

export default function NotificationModal({ notification, isOpen, onOpenChange }: NotificationModalProps) {
    const { toast } = useToast();

    if (!notification) return null;

    const handleMarkAsRead = async () => {
        try {
            await updateDoc(doc(db, 'notifications', notification.id), { read: true });
            onOpenChange(false);
        } catch (e) {
            console.error(e);
        }
    };

    const getStatusColor = (status: string) => {
        const s = status.toLowerCase();
        if (s.includes('delivered')) return 'bg-emerald-500 text-white';
        if (s.includes('review') || s.includes('hold') || s.includes('processing')) return 'bg-amber-500 text-white';
        if (s.includes('cancel') || s.includes('return')) return 'bg-rose-500 text-white';
        return 'bg-blue-500 text-white';
    };

    const trackingUrl = notification.trackingCode 
        ? `https://steadfast.com.bd/t/${notification.trackingCode}`
        : null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-sm w-[95vw] rounded-[5px] border-none shadow-2xl p-0 overflow-hidden bg-card/95 backdrop-blur-2xl">
                <div className="bg-primary p-6 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-md">
                            <Truck className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <DialogTitle className="text-xl font-black tracking-tight uppercase">Delivery Update</DialogTitle>
                            <DialogDescription className="text-white/60 text-[10px] font-bold uppercase tracking-widest mt-1">Steadfast Logistics Sync</DialogDescription>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} className="text-white/60 hover:text-white rounded-full"><X className="h-5 w-5"/></Button>
                </div>

                <div className="p-6 space-y-6">
                    <section className="space-y-4">
                        <div className="p-4 bg-muted/30 rounded-xl space-y-3 border border-border/50 shadow-inner">
                            <div className="flex justify-between items-start">
                                <span className="text-[10px] font-black uppercase opacity-40">Customer</span>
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
                                    <span className="text-[10px] font-black uppercase opacity-40">Consignment</span>
                                    <p className="text-xs font-bold">{notification.consignmentId || 'N/A'}</p>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2">
                            <Badge className="bg-primary/10 text-primary border-none uppercase text-[9px] font-black">Current Intel</Badge>
                        </div>
                        <div className="p-4 rounded-xl border border-border/50 bg-muted/10 space-y-4">
                            <div className="flex justify-between items-center">
                                <span className="text-[10px] font-black uppercase opacity-40">Live Status</span>
                                <Badge className={cn("rounded-md border-none text-[10px] font-black uppercase px-3 py-1", getStatusColor(notification.deliveryStatus))}>
                                    {notification.deliveryStatus}
                                </Badge>
                            </div>
                            
                            {notification.steadfastNote && (
                                <div className="space-y-1.5">
                                    <span className="text-[10px] font-black uppercase opacity-40 flex items-center gap-1"><MessageSquare className="h-3 w-3" /> Steadfast Message</span>
                                    <p className="text-xs font-medium text-foreground bg-white/50 p-3 rounded-lg border border-border/30 italic">"{notification.steadfastNote}"</p>
                                </div>
                            )}

                            <div className="flex justify-between items-center pt-2">
                                <span className="text-[10px] font-black uppercase opacity-40 flex items-center gap-1"><Clock className="h-3 w-3" /> Updated</span>
                                <span className="text-[10px] font-bold text-muted-foreground">{notification.updatedAt ? format(new Date(notification.updatedAt?.seconds * 1000), 'dd MMM, hh:mm a') : 'Just now'}</span>
                            </div>
                        </div>
                    </section>

                    {trackingUrl && (
                        <Button variant="outline" className="w-full h-11 rounded-[5px] font-black uppercase text-[10px] tracking-widest gap-2" onClick={() => window.open(trackingUrl, '_blank')}>
                            <Link2 className="h-4 w-4" /> Track on Steadfast
                        </Button>
                    )}
                </div>

                <DialogFooter className="p-4 bg-muted/30 border-t flex flex-row gap-3">
                    <Button variant="ghost" onClick={() => onOpenChange(false)} className="flex-1 rounded-[5px] uppercase text-[10px] font-black h-12">Close</Button>
                    <Button onClick={handleMarkAsRead} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20 bg-primary text-white">
                        {notification.read ? 'Acknowledge' : 'Mark as Read'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const Separator = ({ className }: { className?: string }) => <div className={cn("h-px w-full bg-border", className)} />;
