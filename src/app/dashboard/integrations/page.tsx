
'use client'
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { PlugZap, Link, KeyRound, Save } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Switch } from '@/components/ui/switch';

export default function IntegrationsPage() {
    const { toast } = useToast();
    // In a real app, these values would be fetched from and saved to a secure backend/database.
    const [pathaoApiKey, setPathaoApiKey] = useState('');
    const [pathaoApiSecret, setPathaoApiSecret] = useState('');
    const [steadfastApiKey, setSteadfastApiKey] = useState('');
    const [steadfastApiSecret, setSteadfastApiSecret] = useState('');
    const [whatsAppProvider, setWhatsAppProvider] = useState<'twilio' | '360dialog'>('twilio');
    const [whatsAppApiKey, setWhatsAppApiKey] = useState('');
    const [whatsAppApiSecret, setWhatsAppApiSecret] = useState('');
    const [whatsAppNumber, setWhatsAppNumber] = useState('');

    const handleSave = (service: string) => {
        // Logic to save credentials securely would go here.
        console.log(`Saving credentials for ${service}`);
        toast({
            title: "Settings Saved",
            description: `Your ${service} API settings have been saved.`,
        });
    };

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <div className="flex items-center gap-4">
                <PlugZap className="h-8 w-8" />
                <h2 className="text-3xl font-bold tracking-tight">API & Integrations</h2>
            </div>
            <p className="text-muted-foreground">
                Connect your courier services, e-commerce platforms, and messaging APIs to automate your workflow.
            </p>

            <Separator />

            <Card>
                <CardHeader>
                    <CardTitle>Courier Services</CardTitle>
                    <CardDescription>
                        Manage API integrations for Pathao and Steadfast to enable real-time order tracking.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-8">
                    {/* Pathao Settings */}
                    <div className="space-y-4 p-4 border rounded-lg">
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                           Pathao Courier
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="pathao-key">API Key</Label>
                                <Input id="pathao-key" type="password" placeholder="Enter Pathao API Key" value={pathaoApiKey} onChange={e => setPathaoApiKey(e.target.value)} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="pathao-secret">API Secret</Label>
                                <Input id="pathao-secret" type="password" placeholder="Enter Pathao API Secret" value={pathaoApiSecret} onChange={e => setPathaoApiSecret(e.target.value)} />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="pathao-webhook">Webhook URL</Label>
                                <div className="flex items-center gap-2">
                                    <Input id="pathao-webhook" value="https://your-domain.com/api/webhooks/pathao" readOnly className="bg-muted" />
                                    <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText('https://your-domain.com/api/webhooks/pathao')}>Copy</Button>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Copy this URL and paste it into your Pathao dashboard webhook settings.
                                </p>
                            </div>
                        </div>
                        <Button onClick={() => handleSave('Pathao')}><Save className="mr-2 h-4 w-4" /> Save Pathao Settings</Button>
                    </div>

                    {/* Steadfast Settings */}
                    <div className="space-y-4 p-4 border rounded-lg">
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                            Steadfast Courier
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="steadfast-key">API Key</Label>
                                <Input id="steadfast-key" type="password" placeholder="Enter Steadfast API Key" value={steadfastApiKey} onChange={e => setSteadfastApiKey(e.target.value)} />
                            </div>
                             <div className="space-y-2">
                                <Label htmlFor="steadfast-secret">API Secret</Label>
                                <Input id="steadfast-secret" type="password" placeholder="Enter Steadfast API Secret" value={steadfastApiSecret} onChange={e => setSteadfastApiSecret(e.target.value)} />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="steadfast-webhook">Webhook URL</Label>
                                <div className="flex items-center gap-2">
                                    <Input id="steadfast-webhook" value="https://your-domain.com/api/webhooks/steadfast" readOnly className="bg-muted" />
                                    <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText('https://your-domain.com/api/webhooks/steadfast')}>Copy</Button>
                                </div>
                                 <p className="text-xs text-muted-foreground">
                                    Copy this URL and paste it into your Steadfast dashboard webhook settings.
                                </p>
                            </div>
                        </div>
                        <Button onClick={() => handleSave('Steadfast')}><Save className="mr-2 h-4 w-4" /> Save Steadfast Settings</Button>
                    </div>
                </CardContent>
            </Card>

             <Card>
                <CardHeader>
                    <CardTitle>WhatsApp Business API</CardTitle>
                    <CardDescription>
                        Configure your WhatsApp provider to send automated order updates.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="flex items-center space-x-2">
                        <Label>Twilio</Label>
                        <Switch checked={whatsAppProvider === 'twilio'} onCheckedChange={() => setWhatsAppProvider('twilio')} />
                        <Label>360dialog</Label>
                        <Switch checked={whatsAppProvider === '360dialog'} onCheckedChange={() => setWhatsAppProvider('360dialog')} />
                    </div>
                    
                    <div className="space-y-4 p-4 border rounded-lg">
                         <h3 className="text-lg font-semibold flex items-center gap-2">
                            {whatsAppProvider === 'twilio' ? 'Twilio Settings' : '360dialog Settings'}
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <div className="space-y-2">
                                <Label htmlFor="whatsapp-key">API Key / Account SID</Label>
                                <Input id="whatsapp-key" type="password" placeholder="Enter API Key" value={whatsAppApiKey} onChange={e => setWhatsAppApiKey(e.target.value)} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="whatsapp-secret">API Secret / Auth Token</Label>
                                <Input id="whatsapp-secret" type="password" placeholder="Enter API Secret" value={whatsAppApiSecret} onChange={e => setWhatsAppApiSecret(e.target.value)} />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="whatsapp-number">WhatsApp Sender Number</Label>
                                <Input id="whatsapp-number" placeholder="e.g., whatsapp:+14155238886" value={whatsAppNumber} onChange={e => setWhatsAppNumber(e.target.value)} />
                            </div>
                        </div>
                        <Button onClick={() => handleSave('WhatsApp')}><Save className="mr-2 h-4 w-4" /> Save WhatsApp Settings</Button>
                    </div>

                </CardContent>
            </Card>

        </div>
    );
}
