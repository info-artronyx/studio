'use client';
import { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library';
import { Alert, AlertTitle, AlertDescription } from '../ui/alert';
import { Loader2, Camera } from 'lucide-react';
import { cn } from '@/lib/utils';

type BarcodeScannerDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onScan: (barcode: string) => void;
};

export default function BarcodeScannerDialog({ isOpen, onOpenChange, onScan }: BarcodeScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const codeReader = useRef(new BrowserMultiFormatReader());

  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      const getCameraPermission = async () => {
        try {
          // Request camera with environment preference (back camera on mobile)
          const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            } 
          });
          
          setHasCameraPermission(true);

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            
            // Start decoding
            codeReader.current.decodeFromVideoDevice(undefined, videoRef.current, (result, err) => {
              if (result) {
                onScan(result.getText());
                onOpenChange(false);
              }
              if (err && !(err instanceof NotFoundException)) {
                // Ignore NotFoundException as it's thrown constantly when no barcode is in frame
                console.error(err);
              }
            });
            setIsLoading(false);
          }
        } catch (error) {
          console.error('Error accessing camera:', error);
          setHasCameraPermission(false);
          setIsLoading(false);
          toast({
            variant: 'destructive',
            title: 'Camera Access Denied',
            description: 'Please enable camera permissions in your browser settings to use the scanner.',
          });
        }
      };
      getCameraPermission();
    }

    return () => {
        if(codeReader.current) {
            codeReader.current.reset();
        }
        if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
        }
    }
  }, [isOpen, onOpenChange, onScan, toast]);
  
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md overflow-hidden rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="p-2 rounded-full bg-primary/10">
                <Camera className="h-4 w-4 text-primary" />
            </div>
            {isLoading ? 'Initializing Camera...' : 'Scan Product Barcode'}
          </DialogTitle>
          <DialogDescription>
            Position the barcode within the scanner frame for instant detection.
          </DialogDescription>
        </DialogHeader>

        <div className="relative aspect-video rounded-xl overflow-hidden bg-black border-2 border-primary/20 mt-4 shadow-2xl">
            {isLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-20">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-white mt-2">Connecting to sensor...</p>
                </div>
            )}
            
            <video 
                ref={videoRef} 
                className="w-full h-full object-cover" 
                autoPlay 
                muted 
                playsInline 
            />
            
            {/* Scanner Overlay UI */}
            {!isLoading && (
                <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none flex items-center justify-center">
                    <div className="w-full h-[2px] bg-primary/80 shadow-[0_0_15px_rgba(255,0,0,0.8)] animate-pulse" />
                    <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-primary rounded-tl-md" />
                    <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-primary rounded-tr-md" />
                    <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-primary rounded-bl-md" />
                    <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-primary rounded-br-md" />
                </div>
            )}

            {hasCameraPermission === false && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/95 p-6 text-center z-30">
                    <Alert variant="destructive" className="border-none shadow-none">
                        <AlertTitle className="text-xs font-black uppercase tracking-widest">Hardware Blocked</AlertTitle>
                        <AlertDescription className="text-[11px] leading-tight">
                            System cannot access device camera. Please check security settings and refresh.
                        </AlertDescription>
                    </Alert>
                </div>
            )}
        </div>
        
        <DialogFooter className="mt-4 flex flex-row gap-2 sm:justify-end">
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="flex-1 sm:flex-none uppercase text-[10px] font-black tracking-widest">Abort</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
