
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Partner, Investor, UserRole } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, addDoc, writeBatch, setDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, ShieldBan } from 'lucide-react';
import Link from 'next/link';

const MOCK_USER_ROLE: UserRole = 'Admin';

export default function InvestorsPage() {
    const [partners, setPartners] = useState<Partner[]>([]);
    const [investors, setInvestors] = useState<Investor[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    const [newInvestor, setNewInvestor] = useState({
        fullName: '', phone: '', nid: '', address: '', email: '', investment: ''
    });
    const [preMoneyValuation, setPreMoneyValuation] = useState(1000000); // Example default

    useEffect(() => {
        if (MOCK_USER_ROLE !== 'Admin') {
            setLoading(false);
            return;
        }
        const unsubPartners = onSnapshot(collection(db, 'partners'), snap => setPartners(snap.docs.map(d => ({id:d.id, ...d.data()} as Partner))));
        const unsubInvestors = onSnapshot(collection(db, 'investors'), snap => {
            setInvestors(snap.docs.map(d => ({id:d.id, ...d.data()} as Investor)));
            setLoading(false);
        });
        return () => {
            unsubPartners();
            unsubInvestors();
        };
    }, []);

    const totalPartnerEquity = useMemo(() => partners.reduce((sum, p) => sum + p.equity, 0), [partners]);

    const handleAddInvestor = async () => {
        const investment = parseFloat(newInvestor.investment);
        if (!newInvestor.fullName || isNaN(investment)) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill in all required fields.'});
            return;
        }

        const postMoneyValuation = preMoneyValuation + investment;
        const investorEquity = (investment / postMoneyValuation) * 100;
        
        if ((totalPartnerEquity + investorEquity) > 100) {
            toast({
                variant: 'destructive',
                title: 'Equity Error',
                description: `Adding this investor would cause total equity to exceed 100%. Please adjust partner equity first.`
            });
            return;
        }

        const investorData: Omit<Investor, 'id'> = {
            ...newInvestor,
            investment,
            equityGranted: investorEquity,
            investmentDate: new Date().toISOString(),
        };

        const batch = writeBatch(db);
        
        // Add new investor
        const investorRef = doc(collection(db, 'investors'));
        batch.set(investorRef, investorData);

        // Dilute existing partners' equity
        const dilutionFactor = 1 - (investorEquity / 100);
        partners.forEach(partner => {
            const partnerRef = doc(db, 'partners', partner.id);
            batch.update(partnerRef, { equity: partner.equity * dilutionFactor });
        });

        await batch.commit();

        toast({ title: 'Success', description: `Investor added with ${investorEquity.toFixed(2)}% equity. Partners' equity has been diluted.`});
        setNewInvestor({ fullName: '', phone: '', nid: '', address: '', email: '', investment: '' });
    };

    if (MOCK_USER_ROLE !== 'Admin') {
        return (
            <div className="p-4 sm:p-8 pt-6 space-y-6 flex flex-col items-center justify-center h-[calc(100vh-200px)]">
                <Card className="max-w-md w-full text-center p-8">
                     <CardHeader>
                        <CardTitle className="flex items-center justify-center gap-2"><ShieldBan className="h-8 w-8 text-destructive" />Access Denied</CardTitle>
                        <CardDescription>You do not have permission to view this page. Please contact the administrator if you believe this is an error.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button asChild>
                           <Link href="/dashboard">Return to Dashboard</Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <h2 className="text-2xl font-bold tracking-tight">Investors Hub</h2>
            
            <Card>
                <CardHeader>
                    <CardTitle>Add New Investor</CardTitle>
                    <CardDescription>Record a new investment and automatically calculate equity based on valuation.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <Input placeholder="Full Name*" value={newInvestor.fullName} onChange={e => setNewInvestor({...newInvestor, fullName: e.target.value})} />
                        <Input placeholder="Phone Number" value={newInvestor.phone} onChange={e => setNewInvestor({...newInvestor, phone: e.target.value})} />
                        <Input placeholder="NID Number" value={newInvestor.nid} onChange={e => setNewInvestor({...newInvestor, nid: e.target.value})} />
                        <Input placeholder="Email Address" value={newInvestor.email} onChange={e => setNewInvestor({...newInvestor, email: e.target.value})} />
                        <Input placeholder="Address" className="md:col-span-2" value={newInvestor.address} onChange={e => setNewInvestor({...newInvestor, address: e.target.value})} />
                        
                        <div className='space-y-1.5'>
                            <label className="text-sm font-medium">Pre-Money Valuation (BDT)</label>
                            <Input type="number" value={preMoneyValuation} onChange={e => setPreMoneyValuation(parseFloat(e.target.value) || 0)} />
                        </div>
                        <div className='space-y-1.5'>
                            <label className="text-sm font-medium">Investment Amount (BDT)*</label>
                            <Input type="number" placeholder="Investment Amount (BDT)*" value={newInvestor.investment} onChange={e => setNewInvestor({...newInvestor, investment: e.target.value})} />
                        </div>
                    </div>
                    <Button onClick={handleAddInvestor} disabled={loading}><PlusCircle className="mr-2 h-4 w-4" /> Add Investor</Button>
                </CardContent>
            </Card>
            
            <Card>
                <CardHeader>
                    <CardTitle>Investor Summary</CardTitle>
                    <CardDescription>Overview of all investors and their holdings.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Investment Date</TableHead>
                                <TableHead className="text-right">Investment</TableHead>
                                <TableHead className="text-right">Equity Granted</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {investors.map(investor => (
                                <TableRow key={investor.id}>
                                    <TableCell className="font-medium">{investor.fullName}</TableCell>
                                    <TableCell>{new Date(investor.investmentDate).toLocaleDateString()}</TableCell>
                                    <TableCell className="text-right">BDT {investor.investment.toLocaleString()}</TableCell>
                                    <TableCell className="text-right">{investor.equityGranted.toFixed(2)}%</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

        </div>
    );
}
