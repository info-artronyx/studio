
'use client';
import { useState, useMemo, useEffect } from 'react';
import type { Order, User, Reseller, Task } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, where, doc, updateDoc } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DollarSign, Package, TrendingUp, AlertTriangle, PieChart as PieChartIcon, PackageCheck, Hourglass, PackageX, RotateCcw, Megaphone, ListTodo, Calendar, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import Autoplay from 'embla-carousel-autoplay';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import DropshipperOrderTable from '@/components/dashboard/dropshipper-order-table';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';


type DropshipperDashboardPageProps = {
  user: User | null;
  reseller: Reseller | null;
};

const StatCard = ({ title, value, icon: Icon, isCurrency = false, count, note, className }: { title: string; value: number; icon: React.ElementType; isCurrency?: boolean; count?: number, note?: string, className?: string }) => (
    <Card className={cn("p-6 rounded-2xl h-full backdrop-blur-xl bg-card/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg", className)}>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-0">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
            <Icon className="h-4 w-4 text-white/80" />
        </CardHeader>
        <CardContent className="p-0">
            <div className="text-2xl font-bold">
                {isCurrency ? `৳${value.toLocaleString()}` : value}
            </div>
            {count !== undefined && <p className="text-xs text-white/70">{count} orders</p>}
            {note && <p className="text-xs text-white/70 mt-1">{note}</p>}
        </CardContent>
    </Card>
);

const TaskCard = ({ task }: { task: Task }) => {
    const { toast } = useToast();
    const handleStatusChange = async () => {
        const taskRef = doc(db, 'tasks', task.id);
        const newStatus = task.status === 'Pending' ? 'Completed' : 'Pending';
        await updateDoc(taskRef, { status: newStatus });
        toast({ title: 'Task Updated', description: `Task marked as ${newStatus}.` });
    };

    return (
        <Card className={cn("transition-all", task.status === 'Completed' ? 'bg-muted/50' : '')}>
            <CardContent className="p-4 flex items-start gap-4">
                 <Checkbox 
                    id={`task-${task.id}`} 
                    checked={task.status === 'Completed'}
                    onCheckedChange={handleStatusChange}
                    className="mt-1"
                  />
                <div className="flex-1 grid gap-1">
                    <label htmlFor={`task-${task.id}`} className={cn("font-medium cursor-pointer", task.status === 'Completed' && 'line-through text-muted-foreground')}>
                        {task.name}
                    </label>
                    {task.notes && <p className="text-xs text-muted-foreground truncate">{task.notes}</p>}
                    <div className="text-xs text-muted-foreground flex items-center flex-wrap gap-x-4 gap-y-1 mt-1">
                        <div className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {format(new Date(task.date), 'PP')}</div>
                        {task.time && <div className="flex items-center gap-1"><Clock className="h-3 w-3" /> {task.time}</div>}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
};

export default function DropshipperDashboardPage({ user, reseller }: DropshipperDashboardPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(true);
  
  useEffect(() => {
    if (!user?.id) return;

    setLoadingOrders(true);
    setLoadingTasks(true);

    const ordersQuery = query(collection(db, 'orders'), where('resellerId', '==', user.id));
    const unsubOrders = onSnapshot(ordersQuery, (snapshot) => {
      const fetchedOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(fetchedOrders);
      setLoadingOrders(false);
    }, (error) => {
        console.error("Error fetching orders:", error);
        setLoadingOrders(false);
    });

    const tasksQuery = query(collection(db, 'tasks'), where('userId', '==', user.id), where('status', '==', 'Pending'));
    const unsubTasks = onSnapshot(tasksQuery, (snapshot) => {
        setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task)));
        setLoadingTasks(false);
    }, (error) => {
        console.error("Error fetching tasks:", error);
        setLoadingTasks(false);
    });

    return () => {
        unsubOrders();
        unsubTasks();
    };
  }, [user]);

  const dropshipSummary = useMemo(() => {
    const monthStart = new Date(new Date().setDate(1));
    const currentMonthOrders = orders.filter(order => new Date(order.date) >= monthStart);

    const totalOrders = currentMonthOrders.length;
    const deliveredOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Delivered');
    const returnedOrders = currentMonthOrders.filter(o => o.deliveryStatus === 'Returned');
    
    const totalValue = currentMonthOrders.reduce((sum, o) => sum + o.sellPrice, 0);
    const deliveredCount = deliveredOrders.length;
    const pendingCount = currentMonthOrders.filter(o => ['Unapproved', 'Processing', 'Sent to Courier', 'Confirmed'].includes(o.deliveryStatus)).length;
    const cancelledCount = currentMonthOrders.filter(o => ['Cancelled', 'Failed'].includes(o.deliveryStatus)).length;
    
    const totalResellerProfit = deliveredOrders.reduce((sum, order) => {
      const items = order.items || [];
      const sellTotal = items.reduce((s, item) => s + ((item.price || 0) * (item.quantity || 0)) - (item.discount || 0), 0);
      const resellerPriceTotal = items.reduce((s, item) => s + ((item.priceToReseller || 0) * (item.quantity || 0)), 0);
      return sum + (sellTotal - resellerPriceTotal);
    }, 0);
    
    const returnPenalty = returnedOrders.length * 200;
    const returnedCount = returnedOrders.length;


    return { totalOrders, totalValue, deliveredCount, pendingCount, cancelledCount, totalResellerProfit, returnPenalty, returnedCount };
  }, [orders]);
  
  const chartData = [
    { name: 'Delivered', value: dropshipSummary.deliveredCount },
    { name: 'Pending', value: dropshipSummary.pendingCount },
    { name: 'Cancelled', value: dropshipSummary.cancelledCount },
    { name: 'Returned', value: dropshipSummary.returnedCount },
  ].filter(item => item.value > 0);

  const COLORS = ['#16a34a', '#f59e0b', '#ef4444', '#facc15'];


  return (
    <div className="flex min-h-screen w-full flex-col">
        <main className="flex flex-1 flex-col gap-4 py-4">
             <div className="mb-4">
                 <h2 className="text-2xl font-bold tracking-tight">Welcome to your Dashboard! 👋</h2>
                <p className="text-muted-foreground">Here's your business snapshot for this month.</p>
            </div>

            <div>
                <Carousel
                    opts={{ align: "start", loop: true }}
                    plugins={[Autoplay({ delay: 4000, stopOnInteraction: true })]}
                    className="w-full"
                >
                    <CarouselContent className="-ml-4">
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Your Profit (This Month)" value={dropshipSummary.totalResellerProfit} icon={DollarSign} isCurrency={true} className="bg-green-500/20 border border-green-500/30 text-white shadow-green-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Total Order Value" value={dropshipSummary.totalValue} icon={TrendingUp} count={dropshipSummary.totalOrders} isCurrency={true} className="bg-blue-500/20 border border-blue-500/30 text-white shadow-blue-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Delivered" value={dropshipSummary.deliveredCount} icon={PackageCheck} isCurrency={false} className="bg-teal-500/20 border border-teal-500/30 text-white shadow-teal-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Pending" value={dropshipSummary.pendingCount} icon={Hourglass} isCurrency={false} className="bg-cyan-500/20 border border-cyan-500/30 text-white shadow-cyan-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Cancelled" value={dropshipSummary.cancelledCount} icon={PackageX} isCurrency={false} className="bg-rose-500/20 border border-rose-500/30 text-white shadow-rose-500/20" /></CarouselItem>
                        <CarouselItem className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4"><StatCard title="Return Penalty" value={dropshipSummary.returnPenalty} icon={AlertTriangle} isCurrency={true} count={dropshipSummary.returnedCount} note="200tk per return" className="bg-amber-500/20 border border-amber-500/30 text-white shadow-amber-500/20" /></CarouselItem>
                    </CarouselContent>
                </Carousel>
            </div>

            {reseller?.notice && (
                <Alert variant="destructive" className="mt-4">
                    <Megaphone className="h-4 w-4" />
                    <AlertTitle>Notice Board</AlertTitle>
                    <AlertDescription>
                        {reseller.notice}
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
                {chartData.length > 0 && (
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <PieChartIcon className="h-5 w-5 text-primary" />
                                This Month's Order Status
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div style={{ width: '100%', height: 300 }}>
                                 <ResponsiveContainer>
                                    <PieChart>
                                        <Pie
                                            data={chartData}
                                            cx="50%"
                                            cy="50%"
                                            labelLine={false}
                                            outerRadius={100}
                                            innerRadius={60}
                                            fill="#8884d8"
                                            dataKey="value"
                                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                        >
                                            {chartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(value) => `${value} orders`} />
                                        <Legend />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </CardContent>
                    </Card>
                )}

                 <Card className="lg:col-span-1">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <ListTodo className="h-5 w-5 text-primary" />
                            My Tasks
                        </CardTitle>
                        <CardDescription>Tasks assigned to you by the admin.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 max-h-[300px] overflow-y-auto">
                        {loadingTasks ? (
                             <div className="space-y-2">
                                <Skeleton className="h-16 w-full" />
                                <Skeleton className="h-16 w-full" />
                            </div>
                        ) : tasks.length > 0 ? (
                            tasks.map(task => <TaskCard key={task.id} task={task} />)
                        ) : (
                            <p className="text-sm text-muted-foreground text-center py-4">No pending tasks. Great job!</p>
                        )}
                    </CardContent>
                </Card>

            </div>


            <div className="mt-8">
              {loadingOrders ? (
                <div className="space-y-4">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-32 w-full" />
                </div>
              ) : (
                user && <DropshipperOrderTable orders={orders} user={user} />
              )}
            </div>
        </main>
    </div>
  );
}

    