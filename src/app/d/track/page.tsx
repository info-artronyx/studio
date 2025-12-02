
'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';

export default function TrackOrderPage() {
    const [trackingId, setTrackingId] = useState('');

    const handleTrack = () => {
        if (trackingId.trim()) {
            const url = `https://steadfast.com.bd/track/${trackingId.trim()}`;
            window.open(url, '_blank');
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-2xl mx-auto">
            <Card>
                <CardHeader>
                    <CardTitle>Track Your Order</CardTitle>
                    <CardDescription>Enter your Steadfast consignment ID to see the live status of your shipment.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex w-full items-center space-x-2">
                        <Input 
                            type="text" 
                            placeholder="e.g., CN-12345678" 
                            value={trackingId}
                            onChange={(e) => setTrackingId(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleTrack()}
                        />
                        <Button onClick={handleTrack}>
                            <Search className="mr-2 h-4 w-4" /> Track
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
