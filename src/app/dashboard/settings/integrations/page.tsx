
'use client'
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Copy, Info, Save, ShoppingCart, Truck, MessageSquare, Loader2, Settings2, ShieldCheck, Eye, EyeOff, Globe, Sparkles, Package } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getIntegration, saveIntegration } from '@/lib/integrations';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

const STATUS_OPTIONS = ['Unapproved', 'Processing', 'Booked', 'Sent to Courier', 'Delivered', 'Cancelled', 'Returned'];

export default function IntegrationsPage() {
    const { toast } = useToast();
    const [loading, setLoading] = useState<{[key: string]: boolean}>({});
    const [showFields, setShowFields] = useState<{[key: string]: boolean}>({});

    const [integrations, setIntegrations] = useState({
        woocommerce: {
            enabled: false,
            apiKey: '',
            apiSecret: '',
            storeUrl: '',
            webhookUrl: '',
            webhookProductUrl: '',
            webhookOrderSecret: '',
            webhookProductSecret: '',
        },
        steadfast: {
            enabled: false,
            apiKey: '',
            secretKey: '',
            webhookUrl: '',
            webhookAuthToken: ''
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
        const loadIntegrations = async () => {
            const keys = Object.keys(integrations) as (keyof typeof integrations)[];
            setLoading(keys.reduce((acc, key) => ({...acc, [key]: true }), {}));

            try {
                const newState = { ...integrations };
                for (const key of keys) {
                    const data = await getIntegration(key);
                    if (data) {
                        newState[key] = { ...newState[key], ...data };
                    }
                }
                
                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                if(origin) {
                    newState.woocommerce.webhookUrl = `${origin}/api/woocommerce-webhook`;
                    newState.woocommerce.webhookProductUrl = `${origin}/api/woocommerce-products`;
                    newState.steadfast.webhookUrl = `${origin}/api/webhooks/steadfast/tracking`;
                }
                setIntegrations(newState);
            } catch (error) {
                toast({ variant: 'destructive', title: 'Intelligence Sync Failure' });
            } finally {
                setLoading(keys.reduce((acc, key) => ({...acc, [key]: false }), {}));
            }
        };
        loadIntegrations();
    }, []);


    const handleInputChange = (service: keyof typeof integrations, field: string, value: any) => {
        setIntegrations(prev => ({
            ...prev,
            [service]: { ...prev[service], [field]: value }
        }));
    };

    const toggleVisibility = (field: string) => {
        setShowFields(prev => ({ ...prev, [field]: !prev[field] }));
    };

    const handleSave = async (service: keyof typeof integrations) => {
        setLoading(prev => ({ ...prev, [service]: true }));
        try {
            await saveIntegration(service, integrations[service]);
            toast({ title: "Settings Finalized", description: `${service.toUpperCase()} parameters committed to cloud.` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Commit Failed' });
        } finally {
            setLoading(prev => ({ ...prev, [service]: false }));
        }
    };

    const copyToClipboard = (text: string, label: string) => {
        if(!text) return;
        navigator.clipboard.writeText(text);
        toast({ title: "Signal Link Captured", description: `${label} endpoint copied.` });
    }

    return (
        <div className="space-y-8">
            <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                <CardHeader className="p-6 md:p-8">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary">
                            <Settings2 className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">API Protocol Center</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Link external intelligence nodes to the core.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
            </Card>

            <Accordion type="multiple" defaultValue={['ecommerce', 'courier', 'communication']} className="w-full space-y-6">
                {/* WooCommerce Node */}
                <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                    <AccordionItem value="ecommerce" className="border-none">
                        <AccordionTrigger className="w-full p-6 md:p-8 hover:no-underline hover:bg-muted/30 transition-colors group">
                            <div className="flex items-center gap-4">
                                <div className="p-3 rounded-xl bg-purple-500/10 text-purple-600 group-hover:scale-110 transition-transform"><ShoppingCart className="h-6 w-6" /></div>
                                <div className="text-left space-y-0.5">
                                    <h3 className="font-black text-lg uppercase tracking-tighter">E-commerce Sync</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">WooCommerce Webhook Integration</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6 md:p-8 pt-0 space-y-8">
                            <div className="space-y-6 animate-in fade-in zoom-in-95">
                                <div className="flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/50">
                                    <div className="space-y-0.5">
                                        <Label className="font-black uppercase text-[10px] tracking-widest">Protocol Status</Label>
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase">Enable Woo-Relay</p>
                                    </div>
                                    <Switch checked={integrations.woocommerce.enabled} onCheckedChange={(c) => handleInputChange('woocommerce', 'enabled', c)} />
                                </div>
                                
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Store Endpoint</Label><div className="relative"><Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40" /><Input value={integrations.woocommerce.storeUrl} onChange={e => handleInputChange('woocommerce', 'storeUrl', e.target.value)} className="h-12 pl-11 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-[10px]" placeholder="https://yourstore.com" /></div></div>
                                    <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Consumer Key (CK)</Label><div className="relative"><Input type={showFields['wc_key'] ? 'text' : 'password'} value={integrations.woocommerce.apiKey} onChange={e => handleInputChange('woocommerce', 'apiKey', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs pr-12" /><Button variant="ghost" size="icon" className="absolute right-1 top-1 h-10 w-10 text-muted-foreground" onClick={() => toggleVisibility('wc_key')}>{showFields['wc_key'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></div>
                                    <div className="space-y-2 md:col-span-2"><Label className="text-[10px] font-black uppercase opacity-40">Consumer Secret (CS)</Label><div className="relative"><Input type={showFields['wc_secret'] ? 'text' : 'password'} value={integrations.woocommerce.apiSecret} onChange={e => handleInputChange('woocommerce', 'apiSecret', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs pr-12" /><Button variant="ghost" size="icon" className="absolute right-1 top-1 h-10 w-10 text-muted-foreground" onClick={() => toggleVisibility('wc_secret')}>{showFields['wc_secret'] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></div>
                                </div>

                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pt-4">
                                    {/* Order Webhook Box */}
                                    <div className="space-y-4 p-6 bg-slate-900 text-white rounded-2xl shadow-2xl relative overflow-hidden">
                                        <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-primary/20 blur-3xl"></div>
                                        <div className="flex items-center justify-between relative z-10"><Badge className="bg-primary/20 text-primary border-none font-black text-[8px] uppercase tracking-widest px-2 py-0.5">TARGET: ORDER.CREATED</Badge><ShoppingCart className="h-4 w-4 opacity-20" /></div>
                                        <div className="space-y-2 relative z-10">
                                            <Label className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Delivery Signal URL</Label>
                                            <div className="flex gap-2">
                                                <ScrollArea className="flex-1 rounded-[5px] bg-white/5 border border-white/10 h-10">
                                                    <div className="p-2.5 font-mono text-[9px] whitespace-nowrap">{integrations.woocommerce.webhookUrl}</div>
                                                    <ScrollBar orientation="horizontal" />
                                                </ScrollArea>
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookUrl, 'Orders')} className="rounded-[5px] h-10 w-10 bg-white/10 border-none hover:bg-white/20"><Copy className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2 relative z-10"><Label className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Webhook Secret</Label><Input type="password" value={integrations.woocommerce.webhookOrderSecret} onChange={e => handleInputChange('woocommerce', 'webhookOrderSecret', e.target.value)} className="h-10 rounded-[5px] bg-white/5 border-white/10 font-mono text-[10px]" /></div>
                                    </div>
                                    {/* Product Webhook Box */}
                                    <div className="space-y-4 p-6 bg-slate-900 text-white rounded-2xl shadow-2xl relative overflow-hidden">
                                        <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-blue-500/20 blur-3xl"></div>
                                        <div className="flex items-center justify-between relative z-10"><Badge className="bg-blue-500/20 text-blue-400 border-none font-black text-[8px] uppercase tracking-widest px-2 py-0.5">TARGET: ASSET.SYNC</Badge><Package className="h-4 w-4 opacity-20" /></div>
                                        <div className="space-y-2 relative z-10">
                                            <Label className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Asset Signal URL</Label>
                                            <div className="flex gap-2">
                                                <ScrollArea className="flex-1 rounded-[5px] bg-white/5 border border-white/10 h-10">
                                                    <div className="p-2.5 font-mono text-[9px] whitespace-nowrap">{integrations.woocommerce.webhookProductUrl}</div>
                                                    <ScrollBar orientation="horizontal" />
                                                </ScrollArea>
                                                <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.woocommerce.webhookProductUrl, 'Products')} className="rounded-[5px] h-10 w-10 bg-white/10 border-none hover:bg-white/20"><Copy className="h-4 w-4" /></Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2 relative z-10"><Label className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Webhook Secret</Label><Input type="password" value={integrations.woocommerce.webhookProductSecret} onChange={e => handleInputChange('woocommerce', 'webhookProductSecret', e.target.value)} className="h-10 rounded-[5px] bg-white/5 border-white/10 font-mono text-[10px]" /></div>
                                    </div>
                                </div>

                                <Button onClick={() => handleSave('woocommerce')} disabled={loading['woocommerce']} className="w-full md:w-auto h-12 rounded-[5px] font-black uppercase text-[10px] px-8 shadow-xl shadow-primary/20">
                                    {loading['woocommerce'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Commit Woo Protocol
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>

                {/* Logistics Node */}
                <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                    <AccordionItem value="courier" className="border-none">
                        <AccordionTrigger className="w-full p-6 md:p-8 hover:no-underline hover:bg-muted/30 transition-colors group">
                            <div className="flex items-center gap-4">
                                <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 group-hover:scale-110 transition-transform"><Truck className="h-6 w-6" /></div>
                                <div className="text-left space-y-0.5">
                                    <h3 className="font-black text-lg uppercase tracking-tighter">Logistics Node</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Steadfast API Intelligence</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6 md:p-8 pt-0">
                            <div className="space-y-6 animate-in fade-in zoom-in-95">
                                <div className="flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/50">
                                    <div className="space-y-0.5"><Label className="font-black uppercase text-[10px]">Courier Relay</Label><p className="text-[9px] font-bold text-muted-foreground uppercase">Enable Automated Booking</p></div>
                                    <Switch checked={integrations.steadfast.enabled} onCheckedChange={(c) => handleInputChange('steadfast', 'enabled', c)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">API Master Key</Label><Input type="password" value={integrations.steadfast.apiKey} onChange={(e) => handleInputChange('steadfast', 'apiKey', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Secret Shield Key</Label><Input type="password" value={integrations.steadfast.secretKey} onChange={(e) => handleInputChange('steadfast', 'secretKey', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase opacity-40">Tracking Webhook Callback</Label>
                                    <div className="flex gap-2">
                                        <ScrollArea className="flex-1 h-12 rounded-[5px] bg-muted/30 border-none shadow-inner">
                                            <div className="p-3.5 font-mono text-[10px] whitespace-nowrap">{integrations.steadfast.webhookUrl}</div>
                                            <ScrollBar orientation="horizontal" />
                                        </ScrollArea>
                                        <Button variant="outline" size="icon" onClick={() => copyToClipboard(integrations.steadfast.webhookUrl, 'Steadfast Webhook')} className="rounded-[5px] h-12 w-12 flex-shrink-0 bg-background"><Copy className="h-4 w-4" /></Button>
                                    </div>
                                </div>
                                <Button onClick={() => handleSave('steadfast')} disabled={loading['steadfast']} className="w-full md:w-auto h-12 rounded-[5px] font-black uppercase text-[10px] px-8 bg-emerald-600 text-white hover:bg-emerald-700 shadow-xl shadow-emerald-500/20">
                                    {loading['steadfast'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save Logistics Protocol
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>
                
                {/* Communication Node */}
                <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                    <AccordionItem value="communication" className="border-none">
                        <AccordionTrigger className="w-full p-6 md:p-8 hover:no-underline hover:bg-muted/30 transition-colors group">
                            <div className="flex items-center gap-4">
                                <div className="p-3 rounded-xl bg-blue-500/10 text-blue-600 group-hover:scale-110 transition-transform"><MessageSquare className="h-6 w-6" /></div>
                                <div className="text-left space-y-0.5">
                                    <h3 className="font-black text-lg uppercase tracking-tighter">Communication Hub</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">BulkSMSBD Relay System</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6 md:p-8 pt-0 space-y-8">
                            <div className="space-y-6 animate-in fade-in zoom-in-95">
                                <div className="flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/50">
                                    <div className="space-y-0.5"><Label className="font-black uppercase text-[10px]">Messaging Node</Label><p className="text-[9px] font-bold text-muted-foreground uppercase">Enable Automated SMS Signals</p></div>
                                    <Switch checked={integrations.sms.enabled} onCheckedChange={(c) => handleInputChange('sms', 'enabled', c)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">API Command Key</Label><Input type="password" value={integrations.sms.apiKey} onChange={(e) => handleInputChange('sms', 'apiKey', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div>
                                    <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Authorized Sender ID</Label><Input value={integrations.sms.senderId} onChange={(e) => handleInputChange('sms', 'senderId', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-xs uppercase" /></div>
                                </div>
                                <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Fallback Master Template</Label><Textarea value={integrations.sms.template} onChange={(e) => handleInputChange('sms', 'template', e.target.value)} rows={3} className="rounded-xl bg-muted/30 border-none shadow-inner p-4 font-medium text-sm" /></div>
                                
                                <div className="space-y-4 pt-4">
                                    <div className="flex items-center gap-2"><Settings2 className="h-4 w-4 opacity-40" /><h5 className="text-[10px] font-black uppercase tracking-widest">Status Intelligence Overrides</h5></div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        {STATUS_OPTIONS.map(status => (
                                            <div key={status} className="space-y-1.5 p-4 rounded-xl bg-muted/10 border border-border/50">
                                                <Label className="text-[9px] font-black uppercase tracking-widest text-primary/60">{status} Signal</Label>
                                                <Textarea value={integrations.sms.statusTemplates?.[status] || ''} onChange={e => handleInputChange('sms', 'statusTemplates', { ...integrations.sms.statusTemplates, [status]: e.target.value })} rows={3} className="text-xs rounded-lg bg-background border-none shadow-sm p-3 font-medium leading-relaxed" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <Alert className="bg-blue-500/5 border-blue-500/20 rounded-[5px] py-4">
                                    <Info className="h-4 w-4 text-blue-500" />
                                    <AlertTitle className="text-[10px] font-black uppercase tracking-widest text-blue-600 mb-2">Dynamic Variables</AlertTitle>
                                    <ScrollArea className="w-full h-8">
                                        <AlertDescription className="text-[9px] font-mono text-blue-600/70 whitespace-nowrap">{"{{name}}, {{order_id}}, {{status}}, {{brand}}, {{cod_amount}}, {{tracking_link}}"}</AlertDescription>
                                        <ScrollBar orientation="horizontal" />
                                    </ScrollArea>
                                </Alert>
                                <Button onClick={() => handleSave('sms')} disabled={loading['sms']} className="w-full md:w-auto h-12 rounded-[5px] font-black uppercase text-[10px] px-8 bg-blue-600 text-white shadow-xl shadow-blue-500/20">
                                    {loading['sms'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save Comm Protocol
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>

                {/* Security Node */}
                <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                    <AccordionItem value="security" className="border-none">
                        <AccordionTrigger className="w-full p-6 md:p-8 hover:no-underline hover:bg-muted/30 transition-colors group">
                            <div className="flex items-center gap-4">
                                <div className="p-3 rounded-xl bg-rose-500/10 text-rose-600 group-hover:scale-110 transition-transform"><ShieldCheck className="h-6 w-6" /></div>
                                <div className="text-left space-y-0.5">
                                    <h3 className="font-black text-lg uppercase tracking-tighter">Security Protocol</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Fraudchecker Intelligence</p>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6 md:p-8 pt-0">
                            <div className="space-y-6 animate-in fade-in zoom-in-95">
                                <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-40">Fraudchecker.link Master Key</Label><Input type="password" value={integrations.fraudchecker.apiKey} onChange={e => handleInputChange('fraudchecker', 'apiKey', e.target.value)} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div>
                                <Button onClick={() => handleSave('fraudchecker')} disabled={loading['fraudchecker']} className="w-full md:w-auto h-12 rounded-[5px] font-black uppercase text-[10px] px-8 bg-rose-600 text-white shadow-xl shadow-rose-500/20">
                                    {loading['fraudchecker'] ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save Security Node
                                </Button>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Card>
            </Accordion>
        </div>
    );
}
