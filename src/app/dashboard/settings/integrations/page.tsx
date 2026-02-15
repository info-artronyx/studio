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
import { Copy, Info, Save, TestTube, ShoppingCart, Truck, MessageSquare, Banknote, BarChart2, Boxes, Loader2, RefreshCw, Eye, EyeOff, CheckCircle2, AlertTriangle, ShieldCheck, Smartphone, Settings2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getIntegration, saveIntegration } from '@/lib/integrations';
import crypto from 'crypto';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';

const STATUS_OPTIONS = ['Processing', 'Confirmed', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'];

export default function IntegrationsPage() {
    const { toast } = useToast();
    const [loading, setLoading] = useState<{[key: string]: boolean}>({});
    const [showSecrets, setShowSecrets] = useState<{[key: string]: boolean}>({});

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
        steadfast: {
            enabled: false,
            apiKey: '',
            secretKey: '',
            webhookUrl: '',
            webhookAuthToken: ''
        },
        'steadfast-reseller': {
            enabled: false,
            apiKey: '',
            secretKey: '',
        },
        whatsapp: {
            enabled: false,
            vendor: '360dialog',
            apiKey: '',
            accountSid: '',
            authToken: '',
            phoneId: '',
            brandName: 'ARTRONYX',
            template: 'Hello {{name}},\nYour order #{{order_id}} containing {{product_list}} is now {{status}}.\n\nTrack your order here: {{tracking_link}}\n\nThank you for shopping with {{brand}}.\nPlease keep an unboxing video for any future support.',
            statusTemplates: {
                Processing: 'Hello {{name}}, your order #{{order_id}} is currently being packed. We will update you once it is handed over to courier. Thank you, {{brand}}.',
                Confirmed: 'Hello {{name}}, your order #{{order_id}} has been confirmed successfully. Thank you for choosing {{brand}}.',
                'Sent to Courier': 'Hello {{name}}, your order #{{order_id}} has been shipped! Track your parcel here: {{tracking_link}}. COD Amount: ৳{{cod_amount}}. Thank you, {{brand}}.',
                Delivered: 'Hello {{name}}, your order #{{order_id}} has been delivered. We hope you enjoy your purchase! Thank you, {{brand}}.',
                Cancelled: 'Hello {{name}}, your order #{{order_id}} has been cancelled. Please contact support if you have any questions. {{brand}}.',
                Returned: 'Hello {{name}}, your order #{{order_id}} was returned. We will contact you shortly regarding the next steps. {{brand}}.'
            }
        },
        sms: {
            enabled: false,
            apiUrl: 'http://bulksmsbd.net/api/smsapi',
            apiKey: '',
            senderId: '',
            brandName: 'ARTRONYX',
            template: 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি প্যাকেট করা হচ্ছে। কুরিয়ারে বুকিং হলে ট্র্যাকিং লিঙ্ক এসএমএস এ পাবেন। ক্যাশ কালেকশন: ৳{{cod_amount}}। ধন্যবাদ, {{brand}}।',
            statusTemplates: {
                Processing: 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি প্যাকেট করা হচ্ছে। কুরিয়ারে বুকিং হলে ট্র্যাকিং লিঙ্ক এসএমএস এ পাবেন। ক্যাশ কালেকশন: ৳{{cod_amount}}। ধন্যবাদ, {{brand}}।',
                Confirmed: 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি সফলভাবে কনফার্ম করা হয়েছে। আমরা শীঘ্রই এটি ডেলিভারির ব্যবস্থা করছি। ধন্যবাদ, {{brand}}।',
                'Sent to Courier': 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি কুরিয়ারে বুকিং করা হয়েছে। ট্র্যাকিং কোড: {{tracking_code}}। ক্যাশ কালেকশন: ৳{{cod_amount}}। ধন্যবাদ, {{brand}}।',
                Delivered: 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি ডেলিভারি হয়েছে। আমাদের সাথে থাকার জন্য ধন্যবাদ, {{brand}}।',
                Cancelled: 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি বাতিল করা হয়েছে। কোনো জিজ্ঞাসা থাকলে কল করুন। ধন্যবাদ, {{brand}}।',
                Returned: 'প্রিয় {{name}}, আপনার {{order_id}} নম্বর অর্ডারটি রিটার্ন হয়েছে। পণ্যটি ফেরত আসার পর পরবর্তী পদক্ষেপ নেওয়া হবে। ধন্যবাদ, {{brand}}।'
            }
        },
        fraudchecker: {
            apiKey: '',
        },
        preorders: {
            webhookUrl: '',
            requestKey: '',
            requestValue: '',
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
                
                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                if(origin) {
                    newIntegrationsState.woocommerce.webhookUrl = `${origin}/api/woocommerce-webhook`;
                    newIntegrationsState.woocommerce.webhookProductUrl = `${origin}/api/woocommerce-products`;
                    newIntegrationsState.steadfast.webhookUrl = `${origin}/api/webhooks/steadfast/tracking`;
                    newIntegrationsState.preorders.webhookUrl = `${origin}/api/webhook/preorders`;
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


    const handleInputChange = (service: keyof typeof integrations, field: string, value: any) => {
        setIntegrations(prev => ({
            ...prev,
            [service]: {
                ...prev[service],
                [field]: value
            }
        }));
    };

    const handleStatusTemplateChange = (service: 'sms' | 'whatsapp', status: string, value: string) => {
        setIntegrations(prev => ({
            ...prev,
            [service]: {
                ...prev[service],
                statusTemplates: {
                    ...prev[service].statusTemplates,
                    [status]: value
                }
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
                description: `Your ${service.replace('-', ' ')} API settings have been successfully saved.`,
            });
        } catch (error) {
            console.error(`Error saving ${service} settings:`, error);
            toast({ variant: 'destructive', title: 'Save Error', description: `Could not save ${service} settings.` });
        } finally {
            setLoading(prev => ({ ...prev, [service]: false }));
        }
    };

    const copyToClipboard = (text: string, service: string) => {
        if(!text) {
             toast({ variant: 'destructive', title: 'Nothing to Copy', description: 'The field is empty. This may be due to a missing site URL configuration.' });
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
    
    const generateRandomShortCode = (service: keyof typeof integrations, field: string, length: number = 6) => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let result = '';
        for (let i = 0; i < length; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        handleInputChange(service, field, result);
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
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wc-webhook-secret')} title="Show/Hide secret">{showSecrets['wc-webhook-secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookSecret, 'WooCommerce Webhook Secret')} title="Copy secret"><Copy className="h-4 w-4" /></Button>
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
                                <div className="space-y-4 p-4 border rounded-lg mt-6">
                                    <h4 className="text-lg font-semibold">Pre-Orders Webhook (e.g., from JetFormBuilder)</h4>
                                    <div className="space-y-2">
                                        <Label htmlFor="preorder-webhook-url">Webhook Endpoint</Label>
                                        <div className="flex items-center gap-2">
                                            <Input id="preorder-webhook-url" value={integrations.preorders.webhookUrl} readOnly className="bg-muted"/>
                                            <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.preorders.webhookUrl, 'Pre-order Webhook URL')}><Copy className="h-4 w-4" /></Button>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="preorder-req-key">Request Key</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="preorder-req-key" placeholder="e.g., 47Sfo3" value={integrations.preorders.requestKey} onChange={e => handleInputChange('preorders', 'requestKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => generateRandomShortCode('preorders', 'requestKey')} title="Generate new key"><RefreshCw className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="preorder-req-value">Request Value</Label>
                                             <div className="flex items-center gap-2">
                                                <Input id="preorder-req-value" placeholder="e.g., rR759XMmQ373" value={integrations.preorders.requestValue} onChange={e => handleInputChange('preorders', 'requestValue', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => generateRandomToken('preorders', 'requestValue')} title="Generate new value"><RefreshCw className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                    </div>
                                     <Button onClick={() => handleSave('preorders')} disabled={loading['preorders']}>
                                        {loading['preorders'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save Pre-order Settings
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
                                        <p className="text-sm text-muted-foreground font-normal">Integrate with Steadfast for tracking.</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-6 space-y-6">
                                {/* Main Steadfast */}
                                <div className="space-y-4 p-4 border rounded-lg">
                                     <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">Steadfast Courier (Main)</h4>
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
                                 {/* Reseller Steadfast */}
                                <div className="space-y-4 p-4 border rounded-lg">
                                     <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold">Steadfast Courier (for Resellers)</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="steadfast-reseller-enabled" className="text-sm">Enable</Label>
                                            <Switch id="steadfast-reseller-enabled" checked={integrations['steadfast-reseller'].enabled} onCheckedChange={(checked) => handleInputChange('steadfast-reseller', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="steadfast-reseller-api-key">API Key</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-reseller-api-key" type={showSecrets['steadfast-reseller-api-key'] ? 'text' : 'password'} placeholder="Enter Reseller Steadfast API Key" value={integrations['steadfast-reseller'].apiKey} onChange={(e) => handleInputChange('steadfast-reseller', 'apiKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('steadfast-reseller-api-key')}>{showSecrets['steadfast-reseller-api-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="steadfast-reseller-secret-key">Secret Key</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="steadfast-reseller-secret-key" type={showSecrets['steadfast-reseller-secret-key'] ? 'text' : 'password'} placeholder="Enter Reseller Steadfast Secret Key" value={integrations['steadfast-reseller'].secretKey} onChange={(e) => handleInputChange('steadfast-reseller', 'secretKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('steadfast-reseller-secret-key')}>{showSecrets['steadfast-reseller-secret-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                    </div>
                                     <Button onClick={() => handleSave('steadfast-reseller')} disabled={loading['steadfast-reseller']}>
                                        {loading['steadfast-reseller'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save Reseller Steadfast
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
                                {/* SMS Settings */}
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold flex items-center gap-2"><MessageSquare className="h-5 w-5 text-primary" /> SMS (BulkSMSBD)</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="sms-enabled" className="text-sm">Enable SMS</Label>
                                            <Switch id="sms-enabled" checked={integrations.sms.enabled} onCheckedChange={(checked) => handleInputChange('sms', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="sms-api-key">API Key</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="sms-api-key" type={showSecrets['sms-api-key'] ? 'text' : 'password'} placeholder="Enter BulkSMSBD API Key" value={integrations.sms.apiKey} onChange={(e) => handleInputChange('sms', 'apiKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('sms-api-key')}>{showSecrets['sms-api-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="sms-sender-id">Sender ID</Label>
                                            <Input id="sms-sender-id" placeholder="e.g., ARTRONYX" value={integrations.sms.senderId} onChange={(e) => handleInputChange('sms', 'senderId', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="sms-brand-name">Brand Name</Label>
                                            <Input id="sms-brand-name" placeholder="e.g., ARTRONYX" value={integrations.sms.brandName} onChange={(e) => handleInputChange('sms', 'brandName', e.target.value)} />
                                        </div>
                                    </div>
                                     <div className="space-y-2">
                                        <Label htmlFor="sms-template">Default SMS Template (Master)</Label>
                                        <Textarea id="sms-template" placeholder="Enter your master SMS template" value={integrations.sms.template} onChange={(e) => handleInputChange('sms', 'template', e.target.value)} rows={4} />
                                    </div>

                                    <Separator className="my-4" />
                                    
                                    <div className="space-y-4">
                                        <h5 className="text-sm font-bold flex items-center gap-2"><Settings2 className="h-4 w-4" /> Status-Specific SMS Overrides</h5>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {STATUS_OPTIONS.map(status => (
                                                <div key={status} className="space-y-2">
                                                    <Label className="text-xs uppercase tracking-widest font-black opacity-60">{status} SMS</Label>
                                                    <Textarea 
                                                        placeholder={`Message for ${status} status...`} 
                                                        value={integrations.sms.statusTemplates?.[status as keyof typeof integrations.sms.statusTemplates] || ''} 
                                                        onChange={e => handleStatusTemplateChange('sms', status, e.target.value)}
                                                        rows={3}
                                                        className="text-xs"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <Alert>
                                        <Info className="h-4 w-4" />
                                        <AlertTitle>Placeholders</AlertTitle>
                                        <AlertDescription className="text-[10px] text-muted-foreground flex flex-wrap gap-x-2">
                                            <code>{"{{name}}"}</code> <code>{"{{order_id}}"}</code> <code>{"{{product_list}}"}</code> <code>{"{{tracking_link}}"}</code> <code>{"{{tracking_code}}"}</code> <code>{"{{brand}}"}</code> <code>{"{{cod_amount}}"}</code> <code>{"{{status}}"}</code>
                                        </AlertDescription>
                                    </Alert>
                                    <Button onClick={() => handleSave('sms')} disabled={loading['sms']}>
                                      {loading['sms'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                      Save SMS Settings
                                    </Button>
                                </div>

                                {/* WhatsApp Settings */}
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-lg font-semibold flex items-center gap-2"><Smartphone className="h-5 w-5 text-emerald-500" /> WhatsApp Cloud API</h4>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="wa-enabled" className="text-sm">Enable WhatsApp</Label>
                                            <Switch id="wa-enabled" checked={integrations.whatsapp.enabled} onCheckedChange={(checked) => handleInputChange('whatsapp', 'enabled', checked)} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="wa-key">API Key / Token</Label>
                                            <div className="flex items-center gap-2">
                                                <Input id="wa-key" type={showSecrets['wa-key'] ? 'text' : 'password'} placeholder="Meta Graph API Token" value={integrations.whatsapp.apiKey} onChange={(e) => handleInputChange('whatsapp', 'apiKey', e.target.value)} />
                                                <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('wa-key')}>{showSecrets['wa-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                            </div>
                                        </div>
                                         <div className="space-y-2">
                                            <Label htmlFor="wa-phone-id">Phone Number ID</Label>
                                            <Input id="wa-phone-id" placeholder="Meta Phone ID" value={integrations.whatsapp.phoneId} onChange={(e) => handleInputChange('whatsapp', 'phoneId', e.target.value)} />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="wa-template">Default WhatsApp Message (Master)</Label>
                                        <Textarea id="wa-template" placeholder="Enter your master WhatsApp template" value={integrations.whatsapp.template} onChange={(e) => handleInputChange('whatsapp', 'template', e.target.value)} rows={4} />
                                    </div>

                                    <Separator className="my-4" />

                                    <div className="space-y-4">
                                        <h5 className="text-sm font-bold flex items-center gap-2"><Settings2 className="h-4 w-4" /> Status-Specific WhatsApp Overrides</h5>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {STATUS_OPTIONS.map(status => (
                                                <div key={status} className="space-y-2">
                                                    <Label className="text-xs uppercase tracking-widest font-black opacity-60">{status} WhatsApp</Label>
                                                    <Textarea 
                                                        placeholder={`WhatsApp for ${status} status...`} 
                                                        value={integrations.whatsapp.statusTemplates?.[status as keyof typeof integrations.whatsapp.statusTemplates] || ''} 
                                                        onChange={e => handleStatusTemplateChange('whatsapp', status, e.target.value)}
                                                        rows={3}
                                                        className="text-xs"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <Button onClick={() => handleSave('whatsapp')} disabled={loading['whatsapp']}>
                                      {loading['whatsapp'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                      Save WhatsApp Settings
                                    </Button>
                                </div>
                             </AccordionContent>
                        </AccordionItem>
                     </Card>
                     
                    {/* Fraud & Security */}
                    <Card>
                        <AccordionItem value="security" className="border-b-0">
                            <AccordionTrigger className="w-full p-6 [&[data-state=open]]:border-b">
                                <div className="flex items-center gap-3">
                                    <ShieldCheck className="h-5 w-5" />
                                    <div className="text-left">
                                        <h3 className="font-semibold">Fraud & Security</h3>
                                        <p className="text-sm text-muted-foreground font-normal">Manage fraud detection service APIs.</p>
                                    </div>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-6">
                                <div className="space-y-4 p-4 border rounded-lg">
                                    <h4 className="text-lg font-semibold">Fraud Checker API</h4>
                                    <div className="space-y-2">
                                        <Label htmlFor="fraudchecker-key">API Key</Label>
                                        <div className="flex items-center gap-2">
                                            <Input id="fraudchecker-key" type={showSecrets['fraudchecker-key'] ? 'text' : 'password'} placeholder="Enter Fraud Checker API Key" value={integrations.fraudchecker.apiKey} onChange={e => handleInputChange('fraudchecker', 'apiKey', e.target.value)} />
                                            <Button variant="outline" size="icon" onClick={() => toggleSecretVisibility('fraudchecker-key')}>{showSecrets['fraudchecker-key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                                        </div>
                                    </div>
                                    <Button onClick={() => handleSave('fraudchecker')} disabled={loading['fraudchecker']}>
                                        {loading['fraudchecker'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                        Save Fraud Checker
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
