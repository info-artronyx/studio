
'use client';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { FraudCheckResult } from '@/types';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';

function calculateIndicator(successRate: number): 'green' | 'yellow' | 'red' | 'neutral' {
    if (successRate >= 90) return 'green';
    if (successRate >= 70) return 'yellow';
    if (successRate > 0) return 'red';
    return 'neutral';
}


export default function FraudReportSection() {
    const [phone, setPhone] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [report, setReport] = useState<FraudCheckResult | null>(null);
    const { toast } = useToast();
    const [tempOrderId, setTempOrderId] = useState(`temp_order_${Date.now()}`);

    useEffect(() => {
        setTempOrderId(`temp_order_${Date.now()}`);
    }, []);

    useEffect(() => {
        if (!tempOrderId) return;
        const unsub = onSnapshot(doc(db, "orders", tempOrderId), (doc) => {
            if (doc.exists()) {
                const data = doc.data();
                if(data.fraudCheck && data.fraudCheck.status === 'completed') {
                    setReport(data.fraudCheck as FraudCheckResult);
                    setIsLoading(false);
                } else if(data.fraudCheck && data.fraudCheck.status === 'failed') {
                    toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch report.' });
                    setIsLoading(false);
                    setReport(null);
                }
            }
        });
        return () => unsub();
    }, [tempOrderId, toast]);

    
    const handleSearch = async (forceRefresh = false) => {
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
                body: JSON.stringify({ orderId: tempOrderId, phone, forceRefresh }),
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to fetch report.');
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
            setIsLoading(false);
        }
    };
    
    const getIndicatorInfo = (indicator?: 'green' | 'yellow' | 'red' | 'neutral') => {
        switch (indicator) {
            case 'green': return { color: 'text-green-500', text: 'Excellent', bg: 'bg-green-500/10' };
            case 'yellow': return { color: 'text-yellow-500', text: 'Good', bg: 'bg-yellow-500/10' };
            case 'red': return { color: 'text-red-500', text: 'Poor', bg: 'bg-red-500/10' };
            default: return { color: 'text-muted-foreground', text: 'N/A', bg: 'bg-muted/30' };
        }
    }
    
    const totalCancelledParcels = useMemo(() => {
        if (!report?.courierDetails) return 0;
        return Object.values(report.courierDetails).reduce((sum, courier) => sum + (courier.total_cancel || 0), 0);
    }, [report]);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Courier Fraud Report</CardTitle>
                <CardDescription>Enter a customer's phone number to check their delivery success history across all courier services.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                 <div className="relative flex w-full max-w-sm flex-col items-center justify-center overflow-hidden rounded-lg border bg-background/80 p-2 shadow-sm">
                    <div className="flex w-full items-center gap-2">
                        <Search className="h-5 w-5 text-muted-foreground ml-2"/>
                        <Input 
                            placeholder="Enter mobile number" 
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                            className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                        />
                        <Button onClick={() => handleSearch()} disabled={isLoading} size="icon" className="flex-shrink-0 rounded-full">
                            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                            <span className="sr-only">Search</span>
                        </Button>
                    </div>
                     <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full bg-[linear-gradient(to_right,transparent,hsl(var(--primary)/0.5),transparent)] animate-border-beam"></div>
                </div>

                {isLoading && (
                    <div className="text-center p-8">
                        <Loader2 className="h-8 w-8 mx-auto animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Checking... Please wait.</p>
                    </div>
                )}
                
                {report && report.status === 'completed' && (
                    <Card className={cn("transition-colors duration-500", getIndicatorInfo(report.indicator).bg)}>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle>Report for {phone}</CardTitle>
                            <Button variant="outline" size="sm" onClick={() => handleSearch(true)} disabled={isLoading}>
                                <RefreshCw className="h-4 w-4 mr-2"/> Re-check
                            </Button>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-6">
                           <div className="md:col-span-1 flex flex-col items-center justify-center text-center">
                                <div className="relative h-32 w-32">
                                     <svg className="h-full w-full" viewBox="0 0 36 36">
                                        <path
                                            className="stroke-current text-muted/30"
                                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                            fill="none"
                                            strokeWidth="3"
                                        />
                                        <path
                                            className={cn("stroke-current", getIndicatorInfo(report.indicator).color)}
                                            strokeLinecap="round"
                                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                            fill="none"
                                            strokeWidth="3"
                                            strokeDasharray={`${report.successRate || 0}, 100`}
                                        />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                        <span className="text-2xl font-bold">{(report.successRate || 0).toFixed(1)}%</span>
                                        <span className="text-xs text-muted-foreground">Success Rate</span>
                                    </div>
                                </div>
                                <p className={cn("text-lg font-bold mt-2", getIndicatorInfo(report.indicator).color)}>{getIndicatorInfo(report.indicator).text}</p>
                           </div>
                           <div className="md:col-span-2 space-y-4">
                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div><p className="text-sm text-muted-foreground">Total Parcels</p><p className="text-2xl font-bold">{report.totalParcelCount}</p></div>
                                    <div><p className="text-sm text-muted-foreground">Delivered</p><p className="text-2xl font-bold text-green-600">{report.successfulParcelCount}</p></div>
                                    <div><p className="text-sm text-muted-foreground">Cancelled</p><p className="text-2xl font-bold text-red-600">{totalCancelledParcels}</p></div>
                                </div>
                                <div className="max-h-48 overflow-y-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Courier</TableHead>
                                                <TableHead className="text-center">Orders</TableHead>
                                                <TableHead className="text-center">Delivered</TableHead>
                                                <TableHead className="text-center">Cancelled</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {report.courierDetails && Object.entries(report.courierDetails).map(([name, data]) => (
                                                <TableRow key={name}>
                                                    <TableCell className="font-medium">{name}</TableCell>
                                                    <TableCell className="text-center">{data.total_parcels || 0}</TableCell>
                                                    <TableCell className="text-center text-green-600">{data.total_delivered || 0}</TableCell>
                                                    <TableCell className="text-center text-red-600">{data.total_cancel || 0}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                           </div>
                        </CardContent>
                    </Card>
                )}
            </CardContent>
        </Card>
    );
}
