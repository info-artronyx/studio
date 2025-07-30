
'use client';
import { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library';
import { Alert, AlertTitle, AlertDescription } from '../ui/alert';

type BarcodeScannerDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onScan: (barcode: string) => void;
};

export default function BarcodeScannerDialog({ isOpen, onOpenChange, onScan }: BarcodeScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const { toast } = useToast();
  const codeReader = useRef(new BrowserMultiFormatReader());

  useEffect(() => {
    if (isOpen) {
      const getCameraPermission = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          setHasCameraPermission(true);

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            codeReader.current.decodeFromVideoDevice(undefined, videoRef.current, (result, err) => {
              if (result) {
                onScan(result.getText());
                onOpenChange(false);
              }
              if (err && !(err instanceof NotFoundException)) {
                console.error(err);
                toast({
                  variant: 'destructive',
                  title: 'Scan Error',
                  description: 'An error occurred while scanning.',
                });
              }
            });
          }
        } catch (error) {
          console.error('Error accessing camera:', error);
          setHasCameraPermission(false);
          toast({
            variant: 'destructive',
            title: 'Camera Access Denied',
            description: 'Please enable camera permissions in your browser settings.',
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Scan Product Barcode</DialogTitle>
          <DialogDescription>
            Position the product's barcode in front of the camera.
          </DialogDescription>
        </DialogHeader>

        <div className="my-4">
            <video ref={videoRef} className="w-full aspect-video rounded-md bg-black" autoPlay muted playsInline />

            {hasCameraPermission === false && (
                <Alert variant="destructive" className="mt-4">
                    <AlertTitle>Camera Access Required</AlertTitle>
                    <AlertDescription>
                        Please allow camera access to use the barcode scanner.
                    </AlertDescription>
                </Alert>
            )}
        </div>
        
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
