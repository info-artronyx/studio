
'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function DropWholesalePage() {
  return (
    <div className="p-4 sm:p-8 pt-6 space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Dropshipping & Wholesale Hub</h2>
      
      <Tabs defaultValue="dropshipping" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dropshipping">Dropshipping / Reselling</TabsTrigger>
          <TabsTrigger value="wholesale">Wholesale</TabsTrigger>
        </TabsList>
        <TabsContent value="dropshipping" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Dropshipping / Reselling Hub</CardTitle>
              <CardDescription>
                Manage your resellers, their orders, and performance metrics.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground p-8">Coming Soon: Reseller management and dashboard.</p>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="wholesale" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Wholesale Hub</CardTitle>
              <CardDescription>
                Manage wholesale clients, bulk orders, and pricing tiers.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground p-8">Coming Soon: Wholesale client management and dashboard.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
