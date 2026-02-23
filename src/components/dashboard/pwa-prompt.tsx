'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Download, X, Smartphone, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function PWAPrompt() {
    const [installPrompt, setInstallPrompt] = useState<any>(null);
    const [isVisible, setIsVisible] = useState(false);
    const [isStandalone, setIsStandalone] = useState(false);

    useEffect(() => {
        // Check if already installed
        const isAppStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
        setIsStandalone(isAppStandalone);

        if (isAppStandalone) return;

        // Check if shown today
        const lastPromptDate = localStorage.getItem('pwa_prompt_last_date');
        const today = new Date().toDateString();

        const handleBeforeInstallPrompt = (e: any) => {
            // Prevent the mini-infobar from appearing on mobile
            e.preventDefault();
            // Stash the event so it can be triggered later.
            setInstallPrompt(e);
            
            // Show only once per day
            if (lastPromptDate !== today) {
                setTimeout(() => setIsVisible(true), 3000); // Show after 3 seconds
            }
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

        return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    }, []);

    const handleInstall = async () => {
        if (!installPrompt) return;
        
        setIsVisible(false);
        // Show the install prompt
        installPrompt.prompt();
        
        // Wait for the user to respond to the prompt
        const { outcome } = await installPrompt.userChoice;
        console.log(`User response to the install prompt: ${outcome}`);
        
        // Reset the prompt
        setInstallPrompt(null);
        localStorage.setItem('pwa_prompt_last_date', new Date().toDateString());
    };

    const handleDismiss = () => {
        setIsVisible(false);
        // Store that we showed it today
        localStorage.setItem('pwa_prompt_last_date', new Date().toDateString());
    };

    if (isStandalone || !isVisible) return null;

    return (
        <div className="fixed bottom-20 sm:bottom-6 left-4 right-4 z-[100] flex justify-center animate-in slide-in-from-bottom-10 duration-700">
            <Card className="w-full max-w-sm border-2 border-primary/20 bg-card/95 backdrop-blur-2xl shadow-2xl rounded-[5px] overflow-hidden">
                <CardContent className="p-4 flex items-center gap-4">
                    <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <Smartphone className="h-6 w-6 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-black uppercase tracking-tight leading-none">Install DROPX App</h4>
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Faster access & offline support</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button 
                            onClick={handleInstall} 
                            size="sm" 
                            className="h-8 px-4 rounded-[5px] font-black uppercase text-[10px] tracking-widest"
                        >
                            Install
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            onClick={handleDismiss} 
                            className="h-8 w-8 rounded-md text-muted-foreground hover:text-foreground"
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
