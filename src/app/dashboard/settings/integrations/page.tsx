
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
        },
        sms: {
            enabled: false,
            apiUrl: '',
            token: '',
            senderId: '',
            enableOtp: true,
            enableOrderUpdates: true,
        },
        email: {
            enabled: false,
            provider: 'sendgrid',
            apiKey: '',
            senderEmail: '',
            enableInvoice: true,
        },
        sslcommerz: {
            enabled: false,
            storeId: '',
            storePassword: '',
            sandbox: true,
            webhookUrl: 'https://your-app.com/api/webhooks/sslcommerz'
        },
        bkash: {
            enabled: false,
            appKey: '',
            appSecret: '',
            callbackUrl: 'https://your-app.com/api/webhooks/bkash'
        },
        stripe: {
            enabled: false,
            clientId: '',
            clientSecret: '',
            currency: 'USD'
        }
    });

    const handleInputChange = (service: keyof typeof integrations, field: string, value: string | boolean | number) => {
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
                             <AccordionContent className="p-6 space-y-6">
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
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">SMS Gateway</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="sms-enabled" className="text-sm">Enable</Label>
                                            <Switch id="sms-enabled" checked={integrations.sms.enabled} onCheckedChange={(checked) => handleInputChange('sms', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="sms-api-url">API URL</Label>
                                            <Input id="sms-api-url" placeholder="https://api.smsgateway.com/send" value={integrations.sms.apiUrl} onChange={(e) => handleInputChange('sms', 'apiUrl', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="sms-token">Token</Label>
                                            <Input id="sms-token" type="password" placeholder="Enter API Token" value={integrations.sms.token} onChange={(e) => handleInputChange('sms', 'token', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="sms-sender-id">Sender ID</Label>
                                            <Input id="sms-sender-id" placeholder="e.g., ARTRONYX" value={integrations.sms.senderId} onChange={(e) => handleInputChange('sms', 'senderId', e.target.value)} />
                                        </div>
                                    </div>
                                    <div className="flex items-center space-x-4">
                                        <div className="flex items-center gap-2">
                                            <Switch id="sms-otp" checked={integrations.sms.enableOtp} onCheckedChange={(checked) => handleInputChange('sms', 'enableOtp', checked)} />
                                            <Label htmlFor="sms-otp">Enable OTP</Label>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Switch id="sms-order-updates" checked={integrations.sms.enableOrderUpdates} onCheckedChange={(checked) => handleInputChange('sms', 'enableOrderUpdates', checked)} />
                                            <Label htmlFor="sms-order-updates">Enable Order Updates</Label>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('SMS Gateway')}><Save className="mr-2 h-4 w-4" /> Save SMS</Button>
                                </div>
                                 <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">Email API</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="email-enabled" className="text-sm">Enable</Label>
                                            <Switch id="email-enabled" checked={integrations.email.enabled} onCheckedChange={(checked) => handleInputChange('email', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="email-provider">Provider</Label>
                                            <Select value={integrations.email.provider} onValueChange={(value) => handleInputChange('email', 'provider', value)}>
                                                <SelectTrigger><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="sendgrid">SendGrid</SelectItem>
                                                    <SelectItem value="mailgun">Mailgun</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="email-api-key">API Key</Label>
                                            <Input id="email-api-key" type="password" placeholder="Enter API Key" value={integrations.email.apiKey} onChange={(e) => handleInputChange('email', 'apiKey', e.target.value)} />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="email-sender">Default Sender Email</Label>
                                            <Input id="email-sender" placeholder="noreply@artronyx.com" value={integrations.email.senderEmail} onChange={(e) => handleInputChange('email', 'senderEmail', e.target.value)} />
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Switch id="email-invoice" checked={integrations.email.enableInvoice} onCheckedChange={(checked) => handleInputChange('email', 'enableInvoice', checked)} />
                                        <Label htmlFor="email-invoice">Send Invoice Email on 'Delivered' status</Label>
                                    </div>
                                    <Button onClick={() => handleSave('Email')}><Save className="mr-2 h-4 w-4" /> Save Email</Button>
                                </div>
                             </AccordionContent>
                         </Card>
                    </AccordionItem>

                    {/* Payment Gateways */}
                     <AccordionItem value="payment" className="border-b-0">
                         <Card>
                            <AccordionTrigger className="w-full p-6 [&[data-state=open]]:border-b">
                                <div className="flex items-center gap-3">
                                    <Banknote className="h-5 w-5" />
                                    <div className="text-left">
                                        <h3 className="font-semibold">Payment Gateways</h3>
                                        <p className="text-sm text-muted-foreground font-normal">Connect to SSLCommerz, bKash, and more.</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                             <AccordionContent className="p-6 space-y-6">
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">SSLCommerz / ShurjoPay</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="ssl-enabled" className="text-sm">Enable</Label>
                                            <Switch id="ssl-enabled" checked={integrations.sslcommerz.enabled} onCheckedChange={(checked) => handleInputChange('sslcommerz', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="ssl-store-id">Store ID</Label>
                                            <Input id="ssl-store-id" placeholder="Enter Store ID" value={integrations.sslcommerz.storeId} onChange={(e) => handleInputChange('sslcommerz', 'storeId', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="ssl-store-password">Store Password</Label>
                                            <Input id="ssl-store-password" type="password" placeholder="Enter Store Password" value={integrations.sslcommerz.storePassword} onChange={(e) => handleInputChange('sslcommerz', 'storePassword', e.target.value)} />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="ssl-webhook">Payment Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="ssl-webhook" value={integrations.sslcommerz.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="sm" onClick={() => copyToClipboard(integrations.sslcommerz.webhookUrl, 'SSLCommerz')}>Copy</Button>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Switch id="ssl-sandbox" checked={integrations.sslcommerz.sandbox} onCheckedChange={(checked) => handleInputChange('sslcommerz', 'sandbox', checked)} />
                                        <Label htmlFor="ssl-sandbox">Enable Sandbox/Test Mode</Label>
                                    </div>
                                    <Button onClick={() => handleSave('SSLCommerz')}><Save className="mr-2 h-4 w-4" /> Save SSLCommerz</Button>
                                </div>
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">bKash / Nagad API</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="bkash-enabled" className="text-sm">Enable</Label>
                                            <Switch id="bkash-enabled" checked={integrations.bkash.enabled} onCheckedChange={(checked) => handleInputChange('bkash', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="bkash-app-key">App Key</Label>
                                            <Input id="bkash-app-key" type="password" placeholder="Enter App Key" value={integrations.bkash.appKey} onChange={(e) => handleInputChange('bkash', 'appKey', e.target.value)} />
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="bkash-app-secret">App Secret</Label>
                                            <Input id="bkash-app-secret" type="password" placeholder="Enter App Secret" value={integrations.bkash.appSecret} onChange={(e) => handleInputChange('bkash', 'appSecret', e.target.value)} />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="bkash-callback">Payment Callback URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="bkash-callback" value={integrations.bkash.callbackUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="sm" onClick={() => copyToClipboard(integrations.bkash.callbackUrl, 'bKash/Nagad')}>Copy</Button>
                                            </div>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('bKash/Nagad')}><Save className="mr-2 h-4 w-4" /> Save bKash/Nagad</Button>
                                </div>
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">Stripe / PayPal</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="stripe-enabled" className="text-sm">Enable</Label>
                                            <Switch id="stripe-enabled" checked={integrations.stripe.enabled} onCheckedChange={(checked) => handleInputChange('stripe', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="stripe-client-id">Client ID / Public Key</Label>
                                            <Input id="stripe-client-id" placeholder="Enter Client ID" value={integrations.stripe.clientId} onChange={(e) => handleInputChange('stripe', 'clientId', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="stripe-secret">Client Secret</Label>
                                            <Input id="stripe-secret" type="password" placeholder="Enter Client Secret" value={integrations.stripe.clientSecret} onChange={(e) => handleInputChange('stripe', 'clientSecret', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="stripe-currency">Currency</Label>
                                            <Select value={integrations.stripe.currency} onValueChange={(value) => handleInputChange('stripe', 'currency', value)}>
                                                <SelectTrigger><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="USD">USD</SelectItem>
                                                    <SelectItem value="EUR">EUR</SelectItem>
                                                    <SelectItem value="GBP">GBP</SelectItem>
                                                    <SelectItem value="BDT">BDT</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('Stripe/PayPal')}><Save className="mr-2 h-4 w-4" /> Save Stripe/PayPal</Button>
                                </div>
                             </AccordionContent>
                         </Card>
                    </AccordionItem>

                </Accordion>
            </div>
        </TooltipProvider>
    );
