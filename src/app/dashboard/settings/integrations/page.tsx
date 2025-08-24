
'use client'
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Copy, Info, Save, TestTube, ShoppingCart, Truck, MessageSquare, Banknote, BarChart2, Boxes, Loader2, RefreshCw, Eye, EyeOff, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getIntegration, saveIntegration, testPathaoConnection } from '@/lib/integrations';
import crypto from 'crypto';
import { cn } from '@/lib/utils';


export default function IntegrationsPage() {
    const { toast } = useToast();
    const [loading, setLoading] = useState<{[key: string]: boolean}>({});
    const [showSecrets, setShowSecrets] = useState<{[key: string]: boolean}>({});
    const [pathaoStatus, setPathaoStatus] = useState<{connected: boolean; message: string} | null>(null);

    const [integrations, setIntegrations] = useState({
        woocommerce: {
            enabled: false,
            apiKey: '',
            apiSecret: '',
            storeUrl: '',
            webhookUrl: '',
            webhookProductUrl: '',
            webhookSecret: '',
        },
        pathao: {
            enabled: false,
            clientId: '',
            clientSecret: '',
            shopId: '',
            webhookUrl: '',
            webhookSecret: '',
        },
        steadfast: {
            enabled: false,
            apiKey: '',
            secretKey: '',
            webhookUrl: '',
            webhookAuthToken: ''
        },
        whatsapp: {
            enabled: false,
            vendor: '360dialog',
            apiKey: '',
            accountSid: '',
            authToken: '',
            phoneId: '',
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
            webhookUrl: ''
        },
        bkash: {
            enabled: false,
            appKey: '',
            appSecret: '',
            callbackUrl: ''
        },
        stripe: {
            enabled: false,
            clientId: '',
            clientSecret: '',
            currency: 'USD'
        }
    });

    useEffect(() => {
        const integrationKeys = Object.keys(integrations) as (keyof typeof integrations)[];

        const loadIntegrations = async () => {
            const initialLoadingState = integrationKeys.reduce((acc, key) => ({...acc, [key]: true }), {});
            setLoading(initialLoadingState);

            try {
                const newIntegrationsState = { ...integrations };
                for (const key of integrationKeys) {
                    const data = await getIntegration(key);
                    if (data) {
                        newIntegrationsState[key] = { 
                            ...newIntegrationsState[key],
                            ...data 
                        };
                    }
                }

                if (typeof window !== 'undefined') {
                    const origin = window.location.origin;
                    newIntegrationsState.woocommerce.webhookUrl = `${origin}/api/woocommerce-webhook`;
                    newIntegrationsState.woocommerce.webhookProductUrl = `${origin}/api/woocommerce-products`;
                    newIntegrationsState.pathao.webhookUrl = `${origin}/api/webhooks/pathao/tracking`;
                    newIntegrationsState.steadfast.webhookUrl = `${origin}/api/webhooks/steadfast/tracking`;
                    newIntegrationsState.sslcommerz.webhookUrl = `${origin}/api/webhooks/sslcommerz`;
                    newIntegrationsState.bkash.callbackUrl = `${origin}/api/webhooks/bkash`;
                }

                setIntegrations(newIntegrationsState);

            } catch (error) {
                console.error("Failed to load integration settings", error);
                toast({ variant: 'destructive', title: 'Error', description: 'Could not load integration settings.' });
            } finally {
                const finalLoadingState = integrationKeys.reduce((acc, key) => ({...acc, [key]: false }), {});
                setLoading(finalLoadingState);
            }
        };

        loadIntegrations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [toast]);


    const handleInputChange = (service: keyof typeof integrations, field: string, value: string | boolean | number) => {
        setIntegrations(prev => ({
            ...prev,
            [service]: {
                ...prev[service],
                [field]: value
            }
        }));
    };
    
    const toggleSecretVisibility = (key: string) => {
        setShowSecrets(prev => ({ ...prev, [key]: !prev[key] }));
    };


    const handleSave = async (service: keyof typeof integrations) => {
        setLoading(prev => ({ ...prev, [service]: true }));
        try {
            await saveIntegration(service, integrations[service]);
            toast({
                title: "Settings Saved",
                description: `Your ${service} API settings have been successfully saved.`,
            });
        } catch (error) {
            console.error(`Error saving ${service} settings:`, error);
            toast({ variant: 'destructive', title: 'Save Error', description: `Could not save ${service} settings.` });
        } finally {
            setLoading(prev => ({ ...prev, [service]: false }));
        }
    };
    
    const handleTestAndSavePathao = async () => {
        setLoading(prev => ({ ...prev, pathao: true }));
        setPathaoStatus(null);
        try {
            await saveIntegration('pathao', integrations.pathao);
            toast({
                title: "Settings Saved",
                description: `Your Pathao API settings have been saved. Now testing connection...`,
            });
            const result = await testPathaoConnection(integrations.pathao);
            setPathaoStatus(result);
            if (result.connected) {
                toast({ title: 'Connection Successful', description: result.message });
            } else {
                 toast({ variant: 'destructive', title: 'Connection Failed', description: result.message });
            }
        } catch (error: any) {
            const errorMessage = error.message || 'An unknown error occurred during connection test.';
            setPathaoStatus({connected: false, message: errorMessage});
            toast({ variant: 'destructive', title: 'Connection Error', description: errorMessage });
        } finally {
            setLoading(prev => ({...prev, pathao: false}));
        }
    };

    const copyToClipboard = (text: string, service: string) => {
        if(!text) {
            toast({ variant: 'destructive', title: 'Nothing to Copy', description: 'The field is empty.' });
            return;
        }
        navigator.clipboard.writeText(text);
        toast({
            title: "Copied!",
            description: `${service} has been copied to your clipboard.`,
        });
    }

    const generateRandomToken = (service: keyof typeof integrations, field: string) => {
        const token = crypto.randomBytes(24).toString('hex');
        handleInputChange(service, field, token);
        toast({ title: "Token Generated", description: "A secure token has been generated. Remember to save your settings." });
    };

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
                    <Card>
                        <AccordionItem value="ecommerce" className="border-b-0">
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
                                            <Label htmlFor="wc-key">API Key (Consumer Key)</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="wc-key" type={showSecrets['wc-key'] ? 'text' : 'password'} placeholder="Enter WooCommerce API Key" value={integrations.woocommerce.apiKey} onChange={e => handleInputChange('woocommerce', 'apiKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wc-key')}>{showSecrets['wc-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wc-secret">API Secret (Consumer Secret)</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="wc-secret" type={showSecrets['wc-secret'] ? 'text' : 'password'} placeholder="Enter WooCommerce API Secret" value={integrations.woocommerce.apiSecret} onChange={e => handleInputChange('woocommerce', 'apiSecret', e.target.value)} />
                                                 <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wc-secret')}>{showSecrets['wc-secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="wc-webhook-secret">Webhook Secret</Label>
                                             <div className="flex items-center gap-2">
                                                <Input id="wc-webhook-secret" type={showSecrets['wc-webhook-secret'] ? 'text' : 'password'} placeholder="Generate a strong secret" value={integrations.woocommerce.webhookSecret} onChange={e => handleInputChange('woocommerce', 'webhookSecret', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => generateRandomToken('woocommerce', 'webhookSecret')} title="Generate new secret"><RefreshCw className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="wc-webhook">Order Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="wc-webhook" value={integrations.woocommerce.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookUrl, 'WooCommerce Order Webhook')}><Copy className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="wc-product-webhook">Product Sync Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="wc-product-webhook" value={integrations.woocommerce.webhookProductUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookProductUrl, 'WooCommerce Product Webhook')}><Copy className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('woocommerce')} disabled={loading['woocommerce']}>
                                        {loading['woocommerce'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save WooCommerce
                                    </Button>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Card>

                    {/* Courier Integrations */}
                     <Card>
                        <AccordionItem value="courier" className="border-b-0">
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
                                            <Label htmlFor="pathao-client-id">Client ID</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="pathao-client-id" type={showSecrets['pathao-client-id'] ? 'text' : 'password'} placeholder="Enter Pathao Client ID" value={integrations.pathao.clientId} onChange={(e) => handleInputChange('pathao', 'clientId', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('pathao-client-id')}>{showSecrets['pathao-client-id'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="pathao-client-secret">Client Secret</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="pathao-client-secret" type={showSecrets['pathao-client-secret'] ? 'text' : 'password'} placeholder="Enter Pathao Client Secret" value={integrations.pathao.clientSecret} onChange={(e) => handleInputChange('pathao', 'clientSecret', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('pathao-client-secret')}>{showSecrets['pathao-client-secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="pathao-shopid" className="flex items-center gap-1">
                                                Shop ID (Store ID)
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Info className="h-3 w-3 text-muted-foreground cursor-help" />
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p>Find your Store ID in your Pathao merchant panel.</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </Label>
                                            <Input id="pathao-shopid" placeholder="Enter Pathao Shop ID" value={integrations.pathao.shopId} onChange={(e) => handleInputChange('pathao', 'shopId', e.target.value)} />
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="pathao-webhook">Tracking Webhook URL (Call Back URL)</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="pathao-webhook" value={integrations.pathao.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.pathao.webhookUrl, 'Pathao Webhook URL')}><Copy className="h-4 w-4"/></Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="pathao-webhook-secret">Webhook Secret</Label>
                                             <div className="flex items-center gap-2">
                                                <Input id="pathao-webhook-secret" type={showSecrets['pathao-webhook-secret'] ? 'text' : 'password'} placeholder="Generate a strong secret" value={integrations.pathao.webhookSecret} onChange={e => handleInputChange('pathao', 'webhookSecret', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('pathao-webhook-secret')} title="Show/Hide secret">{showSecrets['pathao-webhook-secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.pathao.webhookSecret, 'Pathao Webhook Secret')} title="Copy secret"><Copy className="h-4 w-4" /></Button>
                                                <Button variant="outline" size="icon" onClick={() => generateRandomToken('pathao', 'webhookSecret')} title="Generate new secret"><RefreshCw className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex flex-col sm:flex-row items-center gap-4">
                                        <Button onClick={handleTestAndSavePathao} disabled={loading['pathao']}>
                                          {loading['pathao'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TestTube className="mr-2 h-4 w-4" />}
                                          Test & Save Pathao
                                        </Button>
                                        {pathaoStatus && (
                                            <div className={cn("flex items-center gap-2 text-sm", pathaoStatus.connected ? "text-green-600" : "text-destructive")}>
                                                {pathaoStatus.connected ? <CheckCircle2 className="h-4 w-4"/> : <AlertTriangle className="h-4 w-4" />}
                                                <span>{pathaoStatus.message}</span>
                                            </div>
                                        )}
                                    </div>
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
                                            <Label htmlFor="steadfast-api-key">API Key</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-api-key" type={showSecrets['steadfast-api-key'] ? 'text' : 'password'} placeholder="Enter Steadfast API Key" value={integrations.steadfast.apiKey} onChange={(e) => handleInputChange('steadfast', 'apiKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('steadfast-api-key')}>{showSecrets['steadfast-api-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="steadfast-secret-key">Secret Key</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-secret-key" type={showSecrets['steadfast-secret-key'] ? 'text' : 'password'} placeholder="Enter Steadfast Secret Key" value={integrations.steadfast.secretKey} onChange={(e) => handleInputChange('steadfast', 'secretKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('steadfast-secret-key')}>{showSecrets['steadfast-secret-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="steadfast-webhook">Tracking Webhook URL (Call Back URL)</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-webhook" value={integrations.steadfast.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.steadfast.webhookUrl, 'Steadfast Webhook URL')}><Copy className="h-4 w-4"/></Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="steadfast-webhook-token">Webhook Auth Token</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-webhook-token" type={showSecrets['steadfast-webhook-token'] ? 'text' : 'password'} placeholder="Generate a token to secure your webhook" value={integrations.steadfast.webhookAuthToken} onChange={(e) => handleInputChange('steadfast', 'webhookAuthToken', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('steadfast-webhook-token')} title="Show/Hide token">{showSecrets['steadfast-webhook-token'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                                <Button variant="outline" size="icon" onClick={() => generateRandomToken('steadfast', 'webhookAuthToken')} title="Generate new token"><RefreshCw className="h-4 w-4" /></Button>
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.steadfast.webhookAuthToken, 'Steadfast Webhook Auth Token')} title="Copy token"><Copy className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                    </div>
                                     <Button onClick={() => handleSave('steadfast')} disabled={loading['steadfast']}>
                                        {loading['steadfast'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save Steadfast
                                    </Button>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Card>
                    
                     {/* Communication Integrations */}
                     <Card>
                        <AccordionItem value="communication" className="border-b-0">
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
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="wa-vendor">Vendor</Label>
                                            <Select value={integrations.whatsapp.vendor} onValueChange={(value) => handleInputChange('whatsapp', 'vendor', value)}>
                                                <SelectTrigger id="wa-vendor"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="360dialog">360dialog</SelectItem>
                                                    <SelectItem value="twilio">Twilio</SelectItem>
                                                    <SelectItem value="meta">Meta (Official)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        {integrations.whatsapp.vendor === 'twilio' ? (
                                            <>
                                                <div className="space-y-2">
                                                    <Label htmlFor="wa-accountSid">Account SID</Label>
                                                     <div className="flex items-center gap-2">
                                                        <Input id="wa-accountSid" type={showSecrets['wa-accountSid'] ? 'text' : 'password'} placeholder="Enter Twilio Account SID" value={integrations.whatsapp.accountSid} onChange={(e) => handleInputChange('whatsapp', 'accountSid', e.target.value)} />
                                                        <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wa-accountSid')}>{showSecrets['wa-accountSid'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="wa-authToken">Auth Token</Label>
                                                     <div className="flex items-center gap-2">
                                                        <Input id="wa-authToken" type={showSecrets['wa-authToken'] ? 'text' : 'password'} placeholder="Enter Twilio Auth Token" value={integrations.whatsapp.authToken} onChange={(e) => handleInputChange('whatsapp', 'authToken', e.target.value)} />
                                                        <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wa-authToken')}>{showSecrets['wa-authToken'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                                    </div>
                                                </div>
                                                 <div className="space-y-2 md:col-span-2">
                                                    <Label htmlFor="wa-phoneid">Twilio Phone Number</Label>
                                                    <Input id="wa-phoneid" placeholder="e.g., whatsapp:+14155238886" value={integrations.whatsapp.phoneId} onChange={(e) => handleInputChange('whatsapp', 'phoneId', e.target.value)} />
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="space-y-2">
                                                    <Label htmlFor="wa-key">API Key</Label>
                                                    <div className="flex items-center gap-2">
                                                        <Input id="wa-key" type={showSecrets['wa-key'] ? 'text' : 'password'} placeholder="Enter WhatsApp API Key" value={integrations.whatsapp.apiKey} onChange={(e) => handleInputChange('whatsapp', 'apiKey', e.target.value)} />
                                                        <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wa-key')}>{showSecrets['wa-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="wa-phoneid">Phone Number ID</Label>
                                                    <Input id="wa-phoneid" placeholder="Enter Phone Number ID" value={integrations.whatsapp.phoneId} onChange={(e) => handleInputChange('whatsapp', 'phoneId', e.target.value)} />
                                                </div>
                                            </>
                                        )}
                                    </div>
                                    <Button onClick={() => handleSave('whatsapp')} disabled={loading['whatsapp']}>
                                      {loading['whatsapp'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                      Save WhatsApp
                                    </Button>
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
                                            <div className="flex items-center gap-2">
                                                <Input id="sms-token" type={showSecrets['sms-token'] ? 'text' : 'password'} placeholder="Enter API Token" value={integrations.sms.token} onChange={(e) => handleInputChange('sms', 'token', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('sms-token')}>{showSecrets['sms-token'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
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
                                    <Button onClick={() => handleSave('sms')} disabled={loading['sms']}>
                                        {loading['sms'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save SMS
                                    </Button>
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
                                            <div className="flex items-center gap-2">
                                                <Input id="email-api-key" type={showSecrets['email-api-key'] ? 'text' : 'password'} placeholder="Enter API Key" value={integrations.email.apiKey} onChange={(e) => handleInputChange('email', 'apiKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('email-api-key')}>{showSecrets['email-api-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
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
                                    <Button onClick={() => handleSave('email')} disabled={loading['email']}>
                                        {loading['email'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save Email
                                    </Button>
                                </div>
                             </AccordionContent>
                        </AccordionItem>
                     </Card>

                    {/* Payment Gateways */}
                    <Card>
                        <AccordionItem value="payment" className="border-b-0">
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
                                            <div className="flex items-center gap-2">
                                                <Input id="ssl-store-password" type={showSecrets['ssl-store-password'] ? 'text' : 'password'} placeholder="Enter Store Password" value={integrations.sslcommerz.storePassword} onChange={(e) => handleInputChange('sslcommerz', 'storePassword', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('ssl-store-password')}>{showSecrets['ssl-store-password'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="ssl-webhook">Payment Webhook URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="ssl-webhook" value={integrations.sslcommerz.webhookUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.sslcommerz.webhookUrl, 'SSLCommerz Webhook URL')}><Copy className="h-4 w-4"/></Button>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Switch id="ssl-sandbox" checked={integrations.sslcommerz.sandbox} onCheckedChange={(checked) => handleInputChange('sslcommerz', 'sandbox', checked)} />
                                        <Label htmlFor="ssl-sandbox">Enable Sandbox/Test Mode</Label>
                                    </div>
                                    <Button onClick={() => handleSave('sslcommerz')} disabled={loading['sslcommerz']}>
                                        {loading['sslcommerz'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save SSLCommerz
                                    </Button>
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
                                            <div className="flex items-center gap-2">
                                                <Input id="bkash-app-key" type={showSecrets['bkash-app-key'] ? 'text' : 'password'} placeholder="Enter App Key" value={integrations.bkash.appKey} onChange={(e) => handleInputChange('bkash', 'appKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('bkash-app-key')}>{showSecrets['bkash-app-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="bkash-app-secret">App Secret</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="bkash-app-secret" type={showSecrets['bkash-app-secret'] ? 'text' : 'password'} placeholder="Enter App Secret" value={integrations.bkash.appSecret} onChange={(e) => handleInputChange('bkash', 'appSecret', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('bkash-app-secret')}>{showSecrets['bkash-app-secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="bkash-callback">Payment Callback URL</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="bkash-callback" value={integrations.bkash.callbackUrl} readOnly className="bg-muted" />
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.bkash.callbackUrl, 'bKash/Nagad Callback URL')}><Copy className="h-4 w-4"/></Button>
                                            </div>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('bkash')} disabled={loading['bkash']}>
                                        {loading['bkash'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save bKash/Nagad
                                    </Button>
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
                                            <div className="flex items-center gap-2">
                                                <Input id="stripe-client-id" type={showSecrets['stripe-client-id'] ? 'text' : 'password'} placeholder="Enter Client ID" value={integrations.stripe.clientId} onChange={(e) => handleInputChange('stripe', 'clientId', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('stripe-client-id')}>{showSecrets['stripe-client-id'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="stripe-secret">Client Secret</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="stripe-secret" type={showSecrets['stripe-secret'] ? 'text' : 'password'} placeholder="Enter Client Secret" value={integrations.stripe.clientSecret} onChange={(e) => handleInputChange('stripe', 'clientSecret', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('stripe-secret')}>{showSecrets['stripe-secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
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
                                    <Button onClick={() => handleSave('stripe')} disabled={loading['stripe']}>
                                        {loading['stripe'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save Stripe/PayPal
                                    </Button>
                                </div>
                             </AccordionContent>
                        </AccordionItem>
                    </Card>
                </Accordion>
            </div>
        </TooltipProvider>
    );
}
