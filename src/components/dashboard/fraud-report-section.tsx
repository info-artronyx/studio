
'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { UserRole } from '@/types';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';

interface FraudReport {
    phone: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    overall: {
        totalOrders: number;
        delivered: number;
        cancelled: number;
        successRate: number;
    };
    couriers: {
        [key: string]: {
            orders: number;
            delivered: number;
            cancelled: number;
            cancelRate: number;
        };
    };
    indicator: 'green' | 'yellow' | 'red';
    fetchedAt: string;
    expiresAt: string;
}

export default function FraudReportSection({ userRole }: { userRole: UserRole }) {
    const [phone, setPhone] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [report, setReport] = useState<FraudReport | null>(null);
    const { toast } = useToast();

    if (userRole !== 'Admin' && userRole !== 'Supreme Admin') {
        return (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Fraud Report</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">You do not have permission to access this feature.</p>
                </CardContent>
            </Card>
        );
    }
    
    const handleSearch = async (forceRefresh = false) => {
        if (!phone) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please enter a phone number.' });
            return;
        }
        setIsLoading(true);
        setReport(null);
        try {
            const response = await fetch('/api/fraud-report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, forceRefresh }),
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || 'Failed to fetch report.');
            }
            if (data.data) {
                setReport(data.data);
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        } finally {
            setIsLoading(false);
        }
    };
    
    const getIndicatorInfo = (indicator: 'green' | 'yellow' | 'red') => {
        switch (indicator) {
            case 'green': return { color: 'text-green-500', text: 'Excellent' };
            case 'yellow': return { color: 'text-yellow-500', text: 'Good' };
            case 'red': return { color: 'text-red-500', text: 'Poor' };
            default: return { color: 'text-muted-foreground', text: 'Unknown' };
        }
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Courier Fraud Report</CardTitle>
                <CardDescription>Enter a customer's phone number to check their delivery success history across all courier services.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="flex gap-2">
                    <Input 
                        placeholder="Enter mobile number" 
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    />
                    <Button onClick={() => handleSearch()} disabled={isLoading}>
                        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                        <span className="sr-only sm:not-sr-only sm:ml-2">Search</span>
                    </Button>
                </div>

                {isLoading && (
                    <div className="text-center p-8">
                        <Loader2 className="h-8 w-8 mx-auto animate-spin text-primary" />
                        <p className="mt-2 text-muted-foreground">Checking... Please wait.</p>
                    </div>
                )}
                
                {report && report.status === 'completed' && (
                    <Card className="bg-muted/30">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle>Report for {report.phone}</CardTitle>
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
                                            strokeDasharray={`${report.overall.successRate}, 100`}
                                        />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                        <span className="text-3xl font-bold">{report.overall.successRate.toFixed(1)}%</span>
                                        <span className="text-xs text-muted-foreground">Success Rate</span>
                                    </div>
                                </div>
                                <p className={cn("text-lg font-bold mt-2", getIndicatorInfo(report.indicator).color)}>{getIndicatorInfo(report.indicator).text}</p>
                           </div>
                           <div className="md:col-span-2 space-y-4">
                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div><p className="text-sm text-muted-foreground">Total Parcels</p><p className="text-2xl font-bold">{report.overall.totalOrders}</p></div>
                                    <div><p className="text-sm text-muted-foreground">Delivered</p><p className="text-2xl font-bold text-green-600">{report.overall.delivered}</p></div>
                                    <div><p className="text-sm text-muted-foreground">Cancelled</p><p className="text-2xl font-bold text-red-600">{report.overall.cancelled}</p></div>
                                </div>
                                <div className="max-h-48 overflow-y-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Courier</TableHead>
                                                <TableHead className="text-center">Orders</TableHead>
                                                <TableHead className="text-center">Delivered</TableHead>
                                                <TableHead className="text-center">Cancelled</TableHead>
                                                <TableHead className="text-right">Cancel %</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {Object.entries(report.couriers).map(([name, data]) => (
                                                <TableRow key={name}>
                                                    <TableCell className="font-medium">{name}</TableCell>
                                                    <TableCell className="text-center">{data.orders}</TableCell>
                                                    <TableCell className="text-center text-green-600">{data.delivered}</TableCell>
                                                    <TableCell className="text-center text-red-600">{data.cancelled}</TableCell>
                                                    <TableCell className="text-right">{data.cancelRate.toFixed(1)}%</TableCell>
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

