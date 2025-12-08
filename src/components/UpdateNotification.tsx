'use client';

import { useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Button } from './ui/button';
import { Rocket } from 'lucide-react';

const UpdateNotification = () => {
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.workbox !== undefined) {
      const wb = window.workbox;

      const promptNewVersionAvailable = (event: any) => {
        toast({
          title: 'A new version is available!',
          description: 'Click the update button to get the latest version of the app.',
          duration: Infinity, // Keep the toast open until user interaction
          action: (
            <Button onClick={() => {
              wb.addEventListener('controlling', () => {
                window.location.reload();
              });
              wb.messageSkipWaiting();
            }}>
              <Rocket className="mr-2 h-4 w-4" />
              Update
            </Button>
          ),
        });
      };

      wb.addEventListener('waiting', promptNewVersionAvailable);
      
      // For immediate update check on load
      wb.update();
      
      return () => {
        wb.removeEventListener('waiting', promptNewVersionAvailable);
      };
    }
  }, [toast]);

  return null;
};

export default UpdateNotification;

// Add this to your global types or a specific types file
declare global {
  interface Window {
    workbox: any;
  }
}
