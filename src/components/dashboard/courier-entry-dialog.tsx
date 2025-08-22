
'use client';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Order, Courier } from '@/types';
import { useToast } from "@/hooks/use-toast";

type CourierEntryDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  order: Order | null;
  onSave: (orderId: string, courier: Courier, trackingId: string) => void;
};

export default function CourierEntryDialog({ isOpen, onOpenChange, order, onSave }: CourierEntryDialogProps) {
  const [courier, setCourier] = useState<Courier | ''>('');
  const [trackingId, setTrackingId] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    if (order) {
      setCourier(order.courier || '');
      setTrackingId(order.trackingId || '');
    }
  }, [order]);

  const handleSave = () => {
    if (!order) return;
    if (!courier || !trackingId.trim()) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select a courier and enter a tracking ID.',
      });
      return;
    }
    onSave(order.id, courier, trackingId);
  };

  if (!order) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Courier Information</DialogTitle>
          <DialogDescription>
            Assign a courier and tracking ID for order #{order.orderId}.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="courier">Courier</Label>
            <Select value={courier} onValueChange={(value: Courier) => setCourier(value)}>
              <SelectTrigger id="courier">
                <SelectValue placeholder="Select a courier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pathao">Pathao</SelectItem>
                <SelectItem value="Steadfast">Steadfast</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trackingId">Tracking ID</Label>
            <Input
              id="trackingId"
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              placeholder="Enter tracking/consignment ID"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave}>Save Courier Info</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
