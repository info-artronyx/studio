
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, ShieldAlert, Loader2, RefreshCw, Truck, MapPin } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { FraudCheckResult } from '@/types';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';


export default function TrackOrderPage() {
    const [trackingId, setTrackingId] = useState('');
    const [phone, setPhone] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [report, setReport] = useState<FraudCheckResult | null>(null);
    const { toast } = useToast();


    const handleTrack = () => {
        if (trackingId.trim()) {
            const url = `https://steadfast.com.bd/track/${trackingId.trim()}`;
            window.open(url, '_blank');
        }
    };
    
    const handleFraudCheck = async (forceRefresh = false) => {
        if (!phone) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please enter a phone number.' });
            return;
        }
        setIsLoading(true);
        setReport(null); 

        try {
            const response = await fetch('/api/check-fraud', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: `dropship_check_${Date.now()}`, phone, forceRefresh }),
            });
            const data: FraudCheckResult = await response.json();

            if (!response.ok) {
                throw new Error((data as any).error || 'Failed to fetch report.');
            }
             setReport(data);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        } finally {
            setIsLoading(false);
        }
    };

    const getIndicatorInfo = (indicator?: 'green' | 'yellow' | 'red' | 'neutral') => {
        switch (indicator) {
            case 'green': return { color: 'text-green-500', text: 'Excellent Reliability', bg: 'bg-green-500/10' };
            case 'yellow': return { color: 'text-yellow-500', text: 'Moderate Risk', bg: 'bg-yellow-500/10' };
            case 'red': return { color: 'text-red-500', text: 'High Risk Alert', bg: 'bg-red-500/10' };
            default: return { color: 'text-muted-foreground', text: 'N/A', bg: 'bg-muted/30' };
        }
    }

     const totalCancelledParcels = useMemo(() => {
        if (!report?.courierDetails) return 0;
        return Object.values(report.courierDetails).reduce((sum, courier) => sum + (courier.total_cancel || 0), 0);
    }, [report]);

    return (
        <div className="p-4 sm:p-8 space-y-8 max-w-5xl mx-auto font-sans">
            <div className="space-y-1 mb-8">
                <h1 className="text-3xl font-black uppercase tracking-tighter">Tracking & Security</h1>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">Monitor shipments and verify customer reliability</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2rem] overflow-hidden">
                    <CardHeader className="p-8">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="p-3 rounded-2xl bg-primary/10">
                                <Truck className="h-6 w-6 text-primary" />
                            </div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Steadfast Tracker</CardTitle>
                        </div>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Real-time logistics monitoring</CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 pt-0 space-y-6">
                        <div className="relative group">
                            <Input 
                                type="text" 
                                placeholder="Consignment ID (e.g., CN-12345678)" 
                                value={trackingId}
                                onChange={(e) => setTrackingId(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleTrack()}
                                className="h-14 pl-12 rounded-2xl bg-background/50 border-none shadow-inner text-sm font-bold"
                            />
                            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                        </div>
                        <Button onClick={handleTrack} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-primary/20">
                            <Search className="mr-2 h-5 w-5" /> Locate Parcel
                        </Button>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-2xl bg-card/50 backdrop-blur-xl rounded-[2rem] overflow-hidden border-2 border-primary/10">
                    <CardHeader className="p-8">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="p-3 rounded-2xl bg-emerald-500/10">
                                <ShieldAlert className="h-6 w-6 text-emerald-600" />
                            </div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">DROPX Fraud Shield</CardTitle>
                        </div>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-50">Verify delivery success history</CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 pt-0 space-y-6">
                        <div className="relative">
                            <Input 
                                placeholder="Customer Mobile Number" 
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleFraudCheck()}
                                className="h-14 pl-12 rounded-2xl bg-background/50 border-none shadow-inner text-sm font-bold"
                            />
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-40" />
                        </div>
                        <Button onClick={() => handleFraudCheck()} disabled={isLoading} className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest shadow-xl shadow-emerald-500/20">
                            {isLoading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Search className="mr-2 h-5 w-5" />}
                            Run Background Check
                        </Button>
                    </CardContent>
                </Card>
            </div>

            {report && report.status === 'completed' && (
                <Card className={cn("border-none shadow-2xl rounded-[2.5rem] overflow-hidden transition-all duration-700 animate-in slide-in-from-bottom-10", getIndicatorInfo(report.indicator).bg)}>
                    <CardHeader className="p-8 flex flex-row items-center justify-between border-b border-black/5">
                        <div className="space-y-1">
                            <CardTitle className="text-2xl font-black tracking-tighter uppercase">Intelligence Report: {phone}</CardTitle>
                            <Badge className={cn("rounded-lg border-none text-[10px] font-black uppercase tracking-widest px-3 py-1", getIndicatorInfo(report.indicator).color.replace('text-', 'bg-').split(' ')[0], "text-white")}>
                                {getIndicatorInfo(report.indicator).text}
                            </Badge>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => handleFraudCheck(true)} disabled={isLoading} className="h-10 rounded-xl bg-white/20 border-none backdrop-blur-md font-black uppercase tracking-widest text-[9px]">
                            <RefreshCw className="h-3.5 w-3.5 mr-2"/> Refresh Intel
                        </Button>
                    </CardHeader>
                    <CardContent className="p-8 grid grid-cols-1 lg:grid-cols-3 gap-12">
                        <div className="flex flex-col items-center justify-center text-center space-y-4">
                            <div className="relative h-48 w-48">
                                <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                                    <circle cx="18" cy="18" r="16" fill="none" className="stroke-muted/20" strokeWidth="3" />
                                    <circle 
                                        cx="18" cy="18" r="16" fill="none" 
                                        className={cn("stroke-current transition-all duration-1000", getIndicatorInfo(report.indicator).color)} 
                                        strokeWidth="3" 
                                        strokeDasharray={`${report.successRate || 0}, 100`} 
                                        strokeLinecap="round"
                                    />
                                </svg>
                                <div className="absolute inset-0 flex flex-col items-center justify-center">
                                    <span className="text-5xl font-black tracking-tighter">{(report.successRate || 0).toFixed(0)}%</span>
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-40">Success</span>
                                </div>
                            </div>
                        </div>
                        <div className="lg:col-span-2 space-y-8">
                            <div className="grid grid-cols-3 gap-6">
                                <div className="p-6 rounded-3xl bg-white/40 shadow-sm text-center">
                                    <p className="text-[10px] font-black uppercase opacity-40 tracking-widest mb-1">Lifetime</p>
                                    <p className="text-3xl font-black tracking-tighter">{report.totalParcelCount}</p>
                                    <p className="text-[9px] font-bold uppercase opacity-60">Total Parcels</p>
                                </div>
                                <div className="p-6 rounded-3xl bg-emerald-500/10 shadow-sm text-center">
                                    <p className="text-[10px] font-black uppercase text-emerald-600 tracking-widest mb-1">Delivered</p>
                                    <p className="text-3xl font-black tracking-tighter text-emerald-600">{report.successfulParcelCount}</p>
                                    <p className="text-[9px] font-bold uppercase opacity-60">Received</p>
                                </div>
                                <div className="p-6 rounded-3xl bg-rose-500/10 shadow-sm text-center">
                                    <p className="text-[10px] font-black uppercase text-rose-600 tracking-widest mb-1">Returned</p>
                                    <p className="text-3xl font-black tracking-tighter text-rose-600">{totalCancelledParcels}</p>
                                    <p className="text-[9px] font-bold uppercase opacity-60">Cancelled</p>
                                </div>
                            </div>
                            <div className="rounded-[2rem] overflow-hidden border border-black/5 bg-white/30">
                                <Table>
                                    <TableHeader className="bg-black/5">
                                        <TableRow className="border-none">
                                            <TableHead className="text-[10px] font-black uppercase tracking-widest py-4">Network</TableHead>
                                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest">Total</TableHead>
                                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-emerald-600">DLV</TableHead>
                                            <TableHead className="text-center text-[10px] font-black uppercase tracking-widest text-rose-600">RTN</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {report.courierDetails && Object.entries(report.courierDetails).map(([name, data]) => (
                                            <TableRow key={name} className="border-black/5 last:border-none">
                                                <TableCell className="font-bold text-xs py-4">{name}</TableCell>
                                                <TableCell className="text-center font-black">{data.total_parcels || 0}</TableCell>
                                                <TableCell className="text-center font-black text-emerald-600">{data.total_delivered || 0}</TableCell>
                                                <TableCell className="text-center font-black text-rose-600">{data.total_cancel || 0}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
