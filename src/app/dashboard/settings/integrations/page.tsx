
'use client'
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Copy, Info, Save, TestTube, ShoppingCart, Truck, MessageSquare, Banknote, BarChart2, Boxes } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';


export default function IntegrationsPage() {
    const { toast } = useToast();

    // Mock state for demonstration. In a real app, this would come from a secure data store.
    const [integrations, setIntegrations] = useState({
        woocommerce: {
            enabled: true,
            apiKey: 'ck_xxxxxxxxxxxxxx',
            apiSecret: 'cs_xxxxxxxxxxxxxx',
            storeUrl: 'https://artronyx.com',
            webhookUrl: 'https://your-app.com/api/webhooks/woocommerce/orders'
        },
        pathao: {
            enabled: false,
            apiKey: '',
            shopId: '',
            pickupLocationId: '',
            webhookUrl: 'https://your-app.com/api/webhooks/pathao/tracking'
        },
        steadfast: {
            enabled: true,
            clientId: 'xxxxxxxxxx',
            clientSecret: 'xxxxxxxxxx',
            webhookUrl: 'https://your-app.com/api/webhooks/steadfast/tracking'
        },
        whatsapp: {
            enabled: true,
            vendor: '360dialog',
            apiKey: 'waba_xxxxxxxxxxxxx',
            phoneId: '10000xxxxxxxxx',
        }
    });

    const handleInputChange = (service: keyof typeof integrations, field: string, value: string | boolean) => {
        setIntegrations(prev => ({
            ...prev,
            [service]: {
                ...prev[service],
                [field]: value
            }
        }));
    };


    const handleSave = (service: string) => {
        // Logic to save credentials securely would go here.
        console.log(`Saving credentials for ${service}`);
        toast({
            title: "Settings Saved",
            description: `Your ${service} API settings have been successfully saved.`,
        });
    };

    const copyToClipboard = (text: string, service: string) => {
        navigator.clipboard.writeText(text);
        toast({
            title: "Copied!",
            description: `${service} webhook URL has been copied to your clipboard.`,
        });
    }

    return (
        <TooltipProvider>
            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Integrations & APIs</CardTitle>
                        <CardDescription>
                            Manage and configure your third-party service integrations. Click on a category to expand it.
                        </CardDescription>
                    </CardHeader>
                </Card>

                <Accordion type="multiple" defaultValue={['ecommerce']} className="w-full space-y-4">
                    
                    {/* E-commerce Integrations */}
                    <AccordionItem value="ecommerce" className="border-b-0">
                        <Card>
                            <AccordionTrigger className="w-full p-6 [&[data-state=open]]:border-b">
                                <div className="flex items-center gap-3">
                                    <ShoppingCart className="h-5 w-5" />
                                    <div className="text-left">
                                        <h3 className="font-semibold">E-commerce</h3>
                                        <p className="text-sm text-muted-foreground font-normal">Connect to platforms like WooCommerce.</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-6">
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">WooCommerce</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="wc-enabled" className="text-sm">Enable</Label>
                                            <Switch id="wc-enabled" checked={integrations.woocommerce.enabled} onCheckedChange={(checked) => handleInputChange('woocommerce', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="wc-url">Store URL</Label>
                                            <Input id="wc-url" placeholder="https://yourstore.com" value={integrations.woocommerce.storeUrl} onChange={e => handleInputChange('woocommerce', 'storeUrl', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wc-key">API Key</Label>
                                            <Input id="wc-key" type="password" placeholder="Enter WooCommerce API Key" value={integrations.woocommerce.apiKey} onChange={e => handleInputChange('woocommerce', 'apiKey', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wc-secret">API Secret</Label>
                                            <Input id="wc-secret" type="password" placeholder="Enter WooCommerce API Secret" value={integrations.woocommerce.apiSecret} onChange={e => handleInputChange('woocommerce', 'apiSecret', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wc-webhook">Order Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="wc-webhook" value={integrations.woocommerce.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="sm" onClick={() => copyToClipboard(integrations.woocommerce.webhookUrl, 'WooCommerce')}>Copy</Button>
                                            </div>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('WooCommerce')}><Save className="mr-2 h-4 w-4" /> Save WooCommerce</Button>
                                </div>
                            </AccordionContent>
                        </Card>
                    </AccordionItem>

                    {/* Courier Integrations */}
                    <AccordionItem value="courier" className="border-b-0">
                         <Card>
                            <AccordionTrigger className="w-full p-6 [&[data-state=open]]:border-b">
                                <div className="flex items-center gap-3">
                                    <Truck className="h-5 w-5" />
                                    <div className="text-left">
                                        <h3 className="font-semibold">Courier Services</h3>
                                        <p className="text-sm text-muted-foreground font-normal">Integrate with Pathao and Steadfast for tracking.</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-6 space-y-6">
                                {/* Pathao */}
                                <div className="space-y-4 p-4 border rounded-lg">
                                     <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">Pathao Courier</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="pathao-enabled" className="text-sm">Enable</Label>
                                            <Switch id="pathao-enabled" checked={integrations.pathao.enabled} onCheckedChange={(checked) => handleInputChange('pathao', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="pathao-key">API Key</Label>
                                            <Input id="pathao-key" type="password" placeholder="Enter Pathao API Key" value={integrations.pathao.apiKey} onChange={(e) => handleInputChange('pathao', 'apiKey', e.target.value)} />
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="pathao-shopid">Shop ID</Label>
                                            <Input id="pathao-shopid" placeholder="Enter Pathao Shop ID" value={integrations.pathao.shopId} onChange={(e) => handleInputChange('pathao', 'shopId', e.target.value)} />
                                        </div>
                                         <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="pathao-webhook">Tracking Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="pathao-webhook" value={integrations.pathao.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="sm" onClick={() => copyToClipboard(integrations.pathao.webhookUrl, 'Pathao')}>Copy</Button>
                                            </div>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('Pathao')}><Save className="mr-2 h-4 w-4" /> Save Pathao</Button>
                                </div>
                                {/* Steadfast */}
                                <div className="space-y-4 p-4 border rounded-lg">
                                     <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">Steadfast Courier</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="steadfast-enabled" className="text-sm">Enable</Label>
                                            <Switch id="steadfast-enabled" checked={integrations.steadfast.enabled} onCheckedChange={(checked) => handleInputChange('steadfast', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="steadfast-clientid">Client ID</Label>
                                            <Input id="steadfast-clientid" type="password" placeholder="Enter Steadfast Client ID" value={integrations.steadfast.clientId} onChange={(e) => handleInputChange('steadfast', 'clientId', e.target.value)} />
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="steadfast-secret">Client Secret</Label>
                                            <Input id="steadfast-secret" type="password" placeholder="Enter Steadfast Client Secret" value={integrations.steadfast.clientSecret} onChange={(e) => handleInputChange('steadfast', 'clientSecret', e.target.value)} />
                                        </div>
                                         <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="steadfast-webhook">Tracking Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-webhook" value={integrations.steadfast.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="sm" onClick={() => copyToClipboard(integrations.steadfast.webhookUrl, 'Steadfast')}>Copy</Button>
                                            </div>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('Steadfast')}><Save className="mr-2 h-4 w-4" /> Save Steadfast</Button>
                                </div>
                            </AccordionContent>
                        </Card>
                    </AccordionItem>
                    
                     {/* Communication Integrations */}
                    <AccordionItem value="communication" className="border-b-0">
                         <Card>
                            <AccordionTrigger className="w-full p-6 [&[data-state=open]]:border-b">
                                <div className="flex items-center gap-3">
                                    <MessageSquare className="h-5 w-5" />
                                    <div className="text-left">
                                        <h3 className="font-semibold">Communication</h3>
                                        <p className="text-sm text-muted-foreground font-normal">Configure WhatsApp, SMS, and Email services.</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                             <AccordionContent className="p-6">
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">WhatsApp Business API</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="wa-enabled" className="text-sm">Enable Auto-Updates</Label>
                                            <Switch id="wa-enabled" checked={integrations.whatsapp.enabled} onCheckedChange={(checked) => handleInputChange('whatsapp', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="wa-vendor">Vendor</Label>
                                            <Select value={integrations.whatsapp.vendor} onValueChange={(value) => handleInputChange('whatsapp', 'vendor', value)}>
                                                <SelectTrigger><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="360dialog">360dialog</SelectItem>
                                                    <SelectItem value="twilio">Twilio</SelectItem>
                                                    <SelectItem value="meta">Meta</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wa-key">API Key</Label>
                                            <Input id="wa-key" type="password" placeholder="Enter WhatsApp API Key" value={integrations.whatsapp.apiKey} onChange={(e) => handleInputChange('whatsapp', 'apiKey', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wa-phoneid">Phone Number ID</Label>
                                            <Input id="wa-phoneid" placeholder="Enter Phone Number ID" value={integrations.whatsapp.phoneId} onChange={(e) => handleInputChange('whatsapp', 'phoneId', e.target.value)} />
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('WhatsApp')}><Save className="mr-2 h-4 w-4" /> Save WhatsApp</Button>
                                </div>
                             </AccordionContent>
                         </Card>
                    </AccordionItem>
                </Accordion>
            </div>
        </TooltipProvider>
    );
}
