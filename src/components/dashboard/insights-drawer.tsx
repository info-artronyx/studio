'use client';
import { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Loader2, Zap } from 'lucide-react';
import type { Order } from '@/types';
import { generateMarketingInsights } from '@/ai/flows/marketing-insights-generator';
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useIsMobile } from '@/hooks/use-mobile';
import { DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from '../ui/drawer';

type InsightsDrawerProps = {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  orders: Order[];
};

export default function InsightsDrawer({ isOpen, setIsOpen, orders }: InsightsDrawerProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [insights, setInsights] = useState('');
  const { toast } = useToast();
  const isMobile = useIsMobile();

  const handleGenerate = async () => {
    setIsLoading(true);
    setInsights('');
    try {
      const stringifiedData = JSON.stringify(orders, null, 2);
      const result = await generateMarketingInsights({
        salesData: stringifiedData,
        crmData: stringifiedData,
        wooCommerceData: stringifiedData,
      });
      setInsights(result.insights);
    } catch (error) {
      console.error('Failed to generate insights:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to generate marketing insights. Please try again.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const Content = () => (
     <>
        <div className="py-8 min-h-[50vh] px-4 sm:px-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-4 h-full">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
              <p className="text-muted-foreground">Analyzing data and generating insights...</p>
            </div>
          ) : insights ? (
            <Alert className="h-full">
              <Zap className="h-4 w-4" />
              <AlertTitle>Marketing Insights</AlertTitle>
              <AlertDescription>
                <pre className="whitespace-pre-wrap font-sans text-sm">{insights}</pre>
              </AlertDescription>
            </Alert>
          ) : (
             <div className="flex flex-col items-center justify-center gap-4 h-full text-center text-muted-foreground">
                <Zap className="h-12 w-12" />
                <p>Click the button below to start the analysis.</p>
            </div>
          )}
        </div>
        
     </>
  )

  if(isMobile) {
    return (
      <>
        <DrawerHeader>
          <DrawerTitle>Smart Insights Generator</DrawerTitle>
          <DrawerDescription>
            Use AI to analyze your current business data and get actionable marketing suggestions.
          </DrawerDescription>
        </DrawerHeader>
        <Content />
         <DrawerFooter>
          <Button onClick={handleGenerate} disabled={isLoading} className="w-full">
             {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isLoading ? 'Generating...' : 'Generate Insights'}
          </Button>
          <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
        </DrawerFooter>
      </>
    )
  }
  
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetContent className="sm:max-w-lg w-[90vw]">
        <SheetHeader>
          <SheetTitle>Smart Insights Generator</SheetTitle>
          <SheetDescription>
            Use AI to analyze your current business data and get actionable marketing suggestions.
          </SheetDescription>
        </SheetHeader>
        <Content />
        <SheetFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
          <Button onClick={handleGenerate} disabled={isLoading} className="w-36">
             {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isLoading ? 'Generating...' : 'Generate Insights'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
