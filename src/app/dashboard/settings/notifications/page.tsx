
'use client';

import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Save, Bell, Mail, Activity, AlertCircle } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import type { NotificationSettings } from '@/types';
import { db } from '@/lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

const SETTINGS_DOC_ID = 'notificationSettings';

export default function NotificationSettingsPage() {
    const [settings, setSettings] = useState<NotificationSettings>({
        newOrder: { email: false, push: true },
        statusUpdate: {
            Processing: { email: false, push: true },
            Booked: { email: false, push: true },
            SentToCourier: { email: false, push: true },
            Delivered: { email: true, push: true },
            Cancelled: { email: true, push: true },
            Returned: { email: true, push: true },
        },
    });
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const { toast } = useToast();

    useEffect(() => {
        const fetchSettings = async () => {
            const docRef = doc(db, 'app-settings', SETTINGS_DOC_ID);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                setSettings(prev => ({...prev, ...docSnap.data()}));
            }
            setLoading(false);
        };
        fetchSettings();
    }, []);

    const handleToggle = (
      event: keyof NotificationSettings | keyof NotificationSettings['statusUpdate'], 
      type: 'email' | 'push', 
      value: boolean
    ) => {
        setSettings(prev => {
            const newSettings = { ...prev };
            if (event in newSettings.statusUpdate) {
                const statusEvent = event as keyof NotificationSettings['statusUpdate'];
                (newSettings.statusUpdate[statusEvent] as any)[type] = value;
            } else if (event === 'newOrder') {
                (newSettings.newOrder as any)[type] = value;
            }
            return newSettings;
        });
    };

    const handleSaveSettings = async () => {
        setIsSaving(true);
        try {
            const docRef = doc(db, 'app-settings', SETTINGS_DOC_ID);
            await setDoc(docRef, settings, { merge: true });
            toast({
                title: 'Settings Committed',
                description: 'Notification relay protocols updated.',
            });
        } catch (error) {
            console.error('Error saving notification settings:', error);
            toast({
                variant: 'destructive',
                title: 'Commit Failed',
            });
        } finally {
            setIsSaving(false);
        }
    };

    const renderToggles = (eventKey: keyof NotificationSettings | keyof NotificationSettings['statusUpdate'], label: string) => {
        const eventSettings = eventKey in settings.statusUpdate 
            ? settings.statusUpdate[eventKey as keyof typeof settings.statusUpdate]
            : settings.newOrder;

        return (
            <div key={eventKey} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/50 group hover:border-primary/20 transition-all gap-4">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <Label className="text-sm font-black uppercase tracking-tight">{label}</Label>
                        {eventKey === 'newOrder' && <Badge className="bg-primary/10 text-primary border-none text-[8px] font-black uppercase rounded-[2px] h-4">Priority</Badge>}
                    </div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                        Relay signals for this system event.
                    </p>
                </div>
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-3" title="Email Notification">
                        <div className="p-2 rounded-lg bg-background border border-border/50 group-hover:bg-primary/5 group-hover:text-primary transition-colors">
                            <Mail className="h-4 w-4 opacity-40" />
                        </div>
                        <Switch
                            checked={eventSettings.email}
                            onCheckedChange={(value) => handleToggle(eventKey, 'email', value)}
                        />
                    </div>
                    <div className="flex items-center gap-3" title="Push Notification">
                        <div className="p-2 rounded-lg bg-background border border-border/50 group-hover:bg-primary/5 group-hover:text-primary transition-colors">
                            <Bell className="h-4 w-4 opacity-40" />
                        </div>
                        <Switch
                            checked={eventSettings.push}
                            onCheckedChange={(value) => handleToggle(eventKey, 'push', value)}
                        />
                    </div>
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-pulse">
                <div className="h-48 bg-muted rounded-[5px]" />
                <div className="h-96 bg-muted rounded-[5px]" />
            </div>
        )
    }

    return (
        <div className="space-y-8">
            <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                <CardHeader className="p-6 md:p-8">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary">
                            <Activity className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Signal Relay</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Control system node notification protocols.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 pt-0 space-y-6">
                    <div className="grid grid-cols-1 gap-4">
                        {renderToggles('newOrder', 'Node Receipt (New Order)')}
                        <Separator className="my-4 opacity-50" />
                        <div className="flex items-center gap-2 mb-2">
                            <AlertCircle className="h-3.5 w-3.5 opacity-40" />
                            <h4 className="text-[10px] font-black uppercase tracking-widest opacity-40">Status Lifecycle Relays</h4>
                        </div>
                        {Object.entries(settings.statusUpdate).map(([key, _]) => 
                            renderToggles(key as keyof typeof settings.statusUpdate, `Order Logic: ${key}`)
                        )}
                    </div>
                    
                    <div className="pt-6 border-t border-border/50">
                        <Button onClick={handleSaveSettings} disabled={isSaving} className="w-full md:w-auto h-12 rounded-[5px] font-black uppercase text-[10px] px-8 shadow-xl shadow-primary/20">
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Commit Signals
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
