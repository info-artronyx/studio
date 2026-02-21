'use client'
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Copy, Info, Save, ShoppingCart, Truck, MessageSquare, Loader2, Settings2, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getIntegration, saveIntegration } from '@/lib/integrations';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';

const STATUS_OPTIONS = ['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'];

export default function IntegrationsPage() {
    const { toast } = useToast();
    const [loading, setLoading] = useState<{[key: string]: boolean}>({});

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
        sms: {
            enabled: false,
            apiUrl: 'http://bulksmsbd.net/api/smsapi',
            apiKey: '',
            senderId: '',
            brandName: 'ARTRONYX',
            template: 'Hi {{name}}, We’ve received your order ({{order_id}}) for {{product_list}}.\nTo confirm and get fast delivery, please confirm now. \nWe’re ready to process your order!\nThanks for choosing {{brand}} ❤',
            statusTemplates: {
                Unapproved: "Hi {{name}}, We’ve received your order ({{order_id}}) for {{product_list}}.\nTo confirm and get fast delivery, please confirm now. \nWe’re ready to process your order!\nThanks for choosing {{brand}} ❤",
                Processing: 'প্রিয় {{name}}, আপনার অর্ডার {{order_id}} সফলভাবে গ্রহণ করা হয়েছে এবং বর্তমানে প্রসেসিং চলছে। শীঘ্রই এটি শিপমেন্ট করা হবে। আমাদের সাথে থাকার জন্য ধন্যবাদ - {{brand}}',
                Booked: "Dear {{name}},Your order is being processed and ready for courier pickup. \nOnce shipped, you can track it here:\n{{tracking_link}}\n\n💵 Payable Amount: ৳{{cod_amount}}\nThanks for being with us. {{brand}}\n🔥 Best deals  : https://artronyx.com/flash-sale/",
                'Sent to Courier': 'প্রিয় {{name}}, আপনার পার্সেলটি কুরিয়ারে হ্যান্ডওভার হয়েছে। শীঘ্রই যোগাযোগ করা হবে। – {{brand}}',
                Delivered: 'প্রিয় {{name}}, আপনার অর্ডার ({{order_id}}) সফলভাবে ডেলিভারি হয়েছে। আমাদের সাথে থাকার জন্য ধন্যবাদ – {{brand}}',
                Cancelled: 'দুঃখিত {{name}}, আপনার অর্ডার ({{order_id}}) বাতিল করা হয়েছে। বিস্তারিত জানতে যোগাযোগ করুন। – ধন্যবাদ {{brand}}',
                Returned: 'প্রিয় {{name}}, অর্ডার ({{order_id}}) রিটার্ন হয়েছে। বিস্তারিত জানতে যোগাযোগ করুন। – {{brand}}'
            } as Record<string, string>
        },
        fraudchecker: {
            apiKey: '',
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
                        newIntegrationsState[key as keyof typeof integrations] = { 
                            ...newIntegrationsState[key as keyof typeof integrations],
                            ...data 
                        };
                    }
                }
                
                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                if(origin) {
                    newIntegrationsState.woocommerce.webhookUrl = `${origin}/api/woocommerce-webhook`;
                    newIntegrationsState.woocommerce.webhookProductUrl = `${origin}/api/woocommerce-products`;
                    newIntegrationsState.steadfast.webhookUrl = `${origin}/api/webhooks/steadfast/tracking`;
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
    }, []);


    const handleInputChange = (service: keyof typeof integrations, field: string, value: any) => {
        setIntegrations(prev => ({
            ...prev,
            [service]: {
                ...prev[service],
                [field]: value
            }
        }));
    };

    const handleStatusTemplateChange = (status: string, value: string) => {
        setIntegrations(prev => ({
            ...prev,
            sms: {
                ...prev.sms,
                statusTemplates: {
                    ...prev.sms.statusTemplates,
                    [status]: value
                }
            }
        }));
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
             toast({ variant: 'destructive', title: 'Nothing to Copy', description: 'The field is empty.' });
            return;
        }
        navigator.clipboard.writeText(text);
        toast({ title: "Copied!", description: `${service} link copied.` });
    }

    return (
        <div className="p-4 sm:p-8 pt-6 space-y-6">
            <Card className="rounded-[5px]">
                <CardHeader>
                    <CardTitle>Global Integrations</CardTitle>
                    <CardDescription>Configure external systems for e-commerce, logistics, and communication.</CardDescription>
                </CardHeader>
            </Card>

            <Accordion type="multiple" defaultValue={['ecommerce', 'courier', 'communication']} className="w-full space-y-4">
                <Card className="rounded-[5px]">
                    <AccordionItem value="ecommerce" className="border-b-0">
                        <AccordionTrigger className="w-full p-6 hover:no-underline">
                            <div className="flex items-center gap-3">
                                <ShoppingCart className="h-5 w-5" />
                                <div className="text-left">
                                    <h3 className="font-semibold">E-commerce</h3>
                                    <p className="text-sm text-muted-foreground font-normal">Connect platform webhooks.</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6">
                            <div className="space-y-4 p-4 border rounded-[5px]">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-lg font-semibold">WooCommerce</h4>
                                    <Switch checked={integrations.woocommerce.enabled} onCheckedChange={(checked) => handleInputChange('woocommerce', 'enabled', checked)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Store URL</Label><Input value={integrations.woocommerce.storeUrl} onChange={e => handleInputChange('woocommerce', 'storeUrl', e.target.value)} className="rounded-[5px]" placeholder="https://example.com" /></div>
                                    <div className="space-y-2"><Label>Consumer Key (API Key)</Label><Input type="password" value={integrations.woocommerce.apiKey} onChange={e => handleInputChange('woocommerce', 'apiKey', e.target.value)} className="rounded-[5px]" /></div>
                                    <div className="space-y-2"><Label>Consumer Secret (API Secret)</Label><Input type="password" value={integrations.woocommerce.apiSecret} onChange={e => handleInputChange('woocommerce', 'apiSecret', e.target.value)} className="rounded-[5px]" /></div>
                                    <div className="space-y-2"><Label>Webhook Secret</Label><Input type="password" value={integrations.woocommerce.webhookSecret} onChange={e => handleInputChange('woocommerce', 'webhookSecret', e.target.value)} className="rounded-[5px]" /></div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                                    <div className="space-y-2"><Label>Order Webhook URL</Label><div className="flex gap-2"><Input value={integrations.woocommerce.webhookUrl} readOnly className="bg-muted rounded-[5px] text-[10px]" /><Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookUrl, 'Order Webhook')} className="rounded-[5px] h-10 w-10"><Copy className="h-4 w-4" /></Button></div></div>
                                    <div className="space-y-2"><Label>Product Webhook URL</Label><div className="flex gap-2"><Input value={integrations.woocommerce.webhookProductUrl} readOnly className="bg-muted rounded-[5px] text-[10px]" /><Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookProductUrl, 'Product Webhook')} className="rounded-[5px] h-10 w-10"><Copy className="h-4 w-4" /></Button></div></div>
                                </div>
                                <Button onClick={() => handleSave('woocommerce')} disabled={loading['woocommerce']} className="rounded-[5px] mt-2">
                                    {loading['woocommerce'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Save WooCommerce
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>

                <Card className="rounded-[5px]">
                    <AccordionItem value="courier" className="border-b-0">
                        <AccordionTrigger className="w-full p-6 hover:no-underline">
                            <div className="flex items-center gap-3">
                                <Truck className="h-5 w-5" />
                                <div className="text-left">
                                    <h3 className="font-semibold">Logistics</h3>
                                    <p className="text-sm text-muted-foreground font-normal">Steadfast API configurations.</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6 space-y-6">
                            <div className="space-y-4 p-4 border rounded-[5px]">
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <h4 className="text-lg font-semibold">Steadfast (Main)</h4>
                                        <p className="text-xs text-muted-foreground">For retail and internal orders.</p>
                                    </div>
                                    <Switch checked={integrations.steadfast.enabled} onCheckedChange={(checked) => handleInputChange('steadfast', 'enabled', checked)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>API Key</Label><Input type="password" value={integrations.steadfast.apiKey} onChange={(e) => handleInputChange('steadfast', 'apiKey', e.target.value)} className="rounded-[5px]" /></div>
                                    <div className="space-y-2"><Label>Secret Key</Label><Input type="password" value={integrations.steadfast.secretKey} onChange={(e) => handleInputChange('steadfast', 'secretKey', e.target.value)} className="rounded-[5px]" /></div>
                                </div>
                                <div className="space-y-2"><Label>Tracking Webhook URL</Label><div className="flex gap-2"><Input value={integrations.steadfast.webhookUrl} readOnly className="bg-muted rounded-[5px]" /><Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.steadfast.webhookUrl, 'Steadfast Webhook')} className="rounded-[5px] h-10 w-10"><Copy className="h-4 w-4" /></Button></div></div>
                                <Button onClick={() => handleSave('steadfast')} disabled={loading['steadfast']} className="rounded-[5px]">
                                    {loading['steadfast'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Save Main Steadfast
                                </Button>
                            </div>
                            <Separator />
                            <div className="space-y-4 p-4 border rounded-[5px] bg-primary/5 border-primary/20">
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <h4 className="text-lg font-semibold text-primary">Steadfast (Dropshop)</h4>
                                        <p className="text-xs text-muted-foreground">For reseller and dropshipping orders.</p>
                                    </div>
                                    <Switch checked={integrations['steadfast-reseller'].enabled} onCheckedChange={(checked) => handleInputChange('steadfast-reseller', 'enabled', checked)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Reseller API Key</Label><Input type="password" value={integrations['steadfast-reseller'].apiKey} onChange={(e) => handleInputChange('steadfast-reseller', 'apiKey', e.target.value)} className="rounded-[5px]" /></div>
                                    <div className="space-y-2"><Label>Reseller Secret Key</Label><Input type="password" value={integrations['steadfast-reseller'].secretKey} onChange={(e) => handleInputChange('steadfast-reseller', 'secretKey', e.target.value)} className="rounded-[5px]" /></div>
                                </div>
                                <Button onClick={() => handleSave('steadfast-reseller')} disabled={loading['steadfast-reseller']} className="bg-primary hover:bg-primary/90 rounded-[5px]">
                                    {loading['steadfast-reseller'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Save Dropshop Steadfast
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>
                
                <Card className="rounded-[5px]">
                    <AccordionItem value="communication" className="border-b-0">
                        <AccordionTrigger className="w-full p-6 hover:no-underline">
                            <div className="flex items-center gap-3">
                                <MessageSquare className="h-5 w-5" />
                                <div className="text-left">
                                    <h3 className="font-semibold">SMS Hub</h3>
                                    <p className="text-sm text-muted-foreground font-normal">BulkSMSBD Messaging system.</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6 space-y-6">
                            <div className="space-y-4 p-4 border rounded-[5px]">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-lg font-semibold">SMS (BulkSMSBD)</h4>
                                    <Switch checked={integrations.sms.enabled} onCheckedChange={(checked) => handleInputChange('sms', 'enabled', checked)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>API Key</Label><Input type="password" value={integrations.sms.apiKey} onChange={(e) => handleInputChange('sms', 'apiKey', e.target.value)} className="rounded-[5px]" /></div>
                                    <div className="space-y-2"><Label>Sender ID</Label><Input value={integrations.sms.senderId} onChange={(e) => handleInputChange('sms', 'senderId', e.target.value)} className="rounded-[5px]" /></div>
                                </div>
                                <div className="space-y-2">
                                    <Label>Master Template (Fallback)</Label>
                                    <Textarea value={integrations.sms.template} onChange={(e) => handleInputChange('sms', 'template', e.target.value)} rows={3} className="rounded-[5px]" />
                                </div>
                                <Separator />
                                <div className="space-y-4">
                                    <h5 className="text-sm font-bold flex items-center gap-2"><Settings2 className="h-4 w-4" /> Status Overrides</h5>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {STATUS_OPTIONS.map(status => (
                                            <div key={status} className="space-y-1.5">
                                                <Label className="text-[10px] font-black uppercase opacity-60">{status}</Label>
                                                <Textarea value={integrations.sms.statusTemplates?.[status] || ''} onChange={e => handleStatusTemplateChange(status, e.target.value)} rows={3} className="text-xs rounded-[5px]" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <Alert className="bg-primary/5 border-primary/20 rounded-[5px]">
                                    <Info className="h-4 w-4" />
                                    <AlertTitle>Dynamic Placeholders</AlertTitle>
                                    <AlertDescription className="text-[10px] font-mono opacity-70">
                                        {"{{name}}, {{order_id}}, {{status}}, {{brand}}, {{cod_amount}}, {{tracking_code}}, {{product_list}}, {{tracking_link}}"}
                                    </AlertDescription>
                                </Alert>
                                <Button onClick={() => handleSave('sms')} disabled={loading['sms']} className="rounded-[5px]">
                                    {loading['sms'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Save SMS Settings
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>

                <Card className="rounded-[5px]">
                    <AccordionItem value="security" className="border-b-0">
                        <AccordionTrigger className="w-full p-6 hover:no-underline">
                            <div className="flex items-center gap-3">
                                <ShieldCheck className="h-5 w-5" />
                                <div className="text-left">
                                    <h3 className="font-semibold">Fraud Detection</h3>
                                    <p className="text-sm text-muted-foreground font-normal">Check customer logistics history.</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6">
                            <div className="space-y-4 p-4 border rounded-[5px]">
                                <div className="space-y-2">
                                    <Label>Fraudchecker.link API Key</Label>
                                    <Input type="password" value={integrations.fraudchecker.apiKey} onChange={e => handleInputChange('fraudchecker', 'apiKey', e.target.value)} className="rounded-[5px]" />
                                </div>
                                <Button onClick={() => handleSave('fraudchecker')} disabled={loading['fraudchecker']} className="rounded-[5px]">
                                    {loading['fraudchecker'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Save Security Settings
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>
            </Accordion>
        </div>
    );
}