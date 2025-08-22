
'use client';

import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Save, Bell, Smartphone, Mail, AlertTriangle } from 'lucide-react';
import type { NotificationSettings, UserRole } from '@/types';
import { db } from '@/lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const SETTINGS_DOC_ID = 'notificationSettings';

// This would come from your authentication context in a real app
const MOCK_USER_ROLE: UserRole = 'Admin'; 

export default function NotificationSettingsPage() {
    const [settings, setSettings] = useState<NotificationSettings>({
        newOrder: { email: false, push: true, whatsapp: false },
        statusUpdate: {
            Confirmed: { email: false, push: true, whatsapp: true },
            Processing: { email: false, push: true, whatsapp: true },
            RiderAssigned: { email: false, push: true, whatsapp: true },
            Delivered: { email: true, push: true, whatsapp: true },
            Cancelled: { email: true, push: true, whatsapp: true },
            Returned: { email: true, push: true, whatsapp: true },
        },
    });
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    useEffect(() => {
        const fetchSettings = async () => {
            if (MOCK_USER_ROLE !== 'Admin' && MOCK_USER_ROLE !== 'Supreme Admin') {
                setLoading(false);
                return;
            }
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
      type: 'email' | 'push' | 'whatsapp', 
      value: boolean
    ) => {
        setSettings(prev => {
            const newSettings = { ...prev };
            if (event in newSettings.statusUpdate) {
                // It's a status update event
                const statusEvent = event as keyof NotificationSettings['statusUpdate'];
                (newSettings.statusUpdate[statusEvent] as any)[type] = value;
            } else if (event === 'newOrder') {
                // It's a new order event
                (newSettings.newOrder as any)[type] = value;
            }
            return newSettings;
        });
    };

    const handleSaveSettings = async () => {
        setLoading(true);
        try {
            const docRef = doc(db, 'app-settings', SETTINGS_DOC_ID);
            await setDoc(docRef, settings, { merge: true });
            toast({
                title: 'Settings Saved',
                description: 'Your notification preferences have been updated.',
            });
        } catch (error) {
            console.error('Error saving notification settings:', error);
            toast({
                variant: 'destructive',
                title: 'Save Error',
                description: 'Could not save notification settings.',
            });
        } finally {
            setLoading(false);
        }
    };

    if (MOCK_USER_ROLE !== 'Admin' && MOCK_USER_ROLE !== 'Supreme Admin') {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Access Denied</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-4">
                        <AlertTriangle className="h-8 w-8 text-destructive" />
                        <p>You do not have permission to view or edit these settings.</p>
                    </div>
                </CardContent>
            </Card>
        );
    }
    
    const renderToggles = (eventKey: keyof NotificationSettings | keyof NotificationSettings['statusUpdate'], label: string) => {
        const eventSettings = eventKey in settings.statusUpdate 
            ? settings.statusUpdate[eventKey as keyof typeof settings.statusUpdate]
            : settings.newOrder;

        return (
            <div key={eventKey} className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                    <Label className="text-base">{label}</Label>
                    <p className="text-sm text-muted-foreground">
                        Control notifications for this event.
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2" title="Email Notification">
                        <Mail className="h-5 w-5 text-muted-foreground" />
                        <Switch
                            checked={eventSettings.email}
                            onCheckedChange={(value) => handleToggle(eventKey, 'email', value)}
                        />
                    </div>
                    <div className="flex items-center gap-2" title="Push Notification">
                        <Bell className="h-5 w-5 text-muted-foreground" />
                        <Switch
                            checked={eventSettings.push}
                            onCheckedChange={(value) => handleToggle(eventKey, 'push', value)}
                        />
                    </div>
                    <div className="flex items-center gap-2" title="WhatsApp Notification">
                        <Smartphone className="h-5 w-5 text-muted-foreground" />
                        <Switch
                            checked={eventSettings.whatsapp}
                            onCheckedChange={(value) => handleToggle(eventKey, 'whatsapp', value)}
                        />
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Notification Settings</CardTitle>
                    <CardDescription>
                        Manage when and how you receive notifications for important events.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {renderToggles('newOrder', 'New Order Received')}
                    {Object.entries(settings.statusUpdate).map(([key, _]) => 
                        renderToggles(key as keyof typeof settings.statusUpdate, `Order Status: ${key}`)
                    )}
                </CardContent>
            </Card>
             <Button onClick={handleSaveSettings} disabled={loading}>
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Save Changes
            </Button>
        </div>
    );
}
