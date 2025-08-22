
'use client';

import { useState, useMemo } from 'react';
import type { Task } from '@/types';
import { db } from '@/lib/firebase';
import { collection, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { PlusCircle, Trash2, Calendar, Clock, AlertTriangle, ChevronUp, ChevronDown } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type TaskManagerProps = {
    tasks: Task[];
};

export default function TaskManager({ tasks }: TaskManagerProps) {
    const [newTask, setNewTask] = useState<Partial<Omit<Task, 'id' | 'createdAt'>>>({
        name: '',
        date: '',
        time: '',
        priority: 'Medium',
        notes: '',
        status: 'Pending',
    });
    const { toast } = useToast();
    
    const upcomingTasks = useMemo(() => {
        return tasks
            .filter(t => t.status === 'Pending')
            .sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [tasks]);

    const completedTasks = useMemo(() => {
        return tasks
            .filter(t => t.status === 'Completed')
            .sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 5); // Show last 5 completed
    }, [tasks]);

    const handleAddTask = async () => {
        if (!newTask.name || !newTask.date) {
            toast({ variant: 'destructive', title: 'Error', description: 'Task name and date are required.' });
            return;
        }

        const taskData: Omit<Task, 'id'> = {
            name: newTask.name,
            date: newTask.date,
            time: newTask.time || '',
            priority: newTask.priority || 'Medium',
            notes: newTask.notes || '',
            status: 'Pending',
            createdAt: new Date().toISOString(),
        };

        await addDoc(collection(db, 'tasks'), taskData);
        toast({ title: 'Task Added', description: `${newTask.name} has been added to your list.` });
        setNewTask({ name: '', date: '', time: '', priority: 'Medium', notes: '', status: 'Pending' });
    };

    const handleStatusChange = async (taskId: string, currentStatus: 'Pending' | 'Completed') => {
        const taskRef = doc(db, 'tasks', taskId);
        const newStatus = currentStatus === 'Pending' ? 'Completed' : 'Pending';
        await updateDoc(taskRef, { status: newStatus });
        toast({ title: 'Task Updated', description: `Task marked as ${newStatus}.` });
    };

    const handleDeleteTask = async (taskId: string) => {
        await deleteDoc(doc(db, 'tasks', taskId));
        toast({ variant: 'destructive', title: 'Task Deleted', description: 'The task has been removed.' });
    };

    const getPriorityClass = (priority: 'Low' | 'Medium' | 'High') => {
        switch(priority) {
            case 'High': return 'border-l-4 border-red-500';
            case 'Medium': return 'border-l-4 border-yellow-500';
            case 'Low': return 'border-l-4 border-blue-500';
            default: return '';
        }
    };
    
    const PriorityIcon = ({ priority }: { priority: 'Low' | 'Medium' | 'High' }) => {
        switch (priority) {
            case 'High': return <ChevronUp className="h-4 w-4 text-red-500" />;
            case 'Medium': return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
            case 'Low': return <ChevronDown className="h-4 w-4 text-blue-500" />;
            default: return null;
        }
    };

    const renderTaskItem = (task: Task) => (
        <div key={task.id} className={cn("p-3 rounded-lg bg-background flex items-start gap-3 transition-all", getPriorityClass(task.priority))}>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Checkbox 
                    id={`task-${task.id}`} 
                    checked={task.status === 'Completed'}
                    onCheckedChange={() => handleStatusChange(task.id, task.status)}
                    className="mt-1"
                  />
                </TooltipTrigger>
                <TooltipContent>
                  <p>Mark as {task.status === 'Pending' ? 'Completed' : 'Pending'}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div className="flex-1 grid gap-1">
                <label htmlFor={`task-${task.id}`} className={cn("font-medium cursor-pointer", task.status === 'Completed' && 'line-through text-muted-foreground')}>
                    {task.name}
                </label>
                <div className="text-xs text-muted-foreground flex items-center flex-wrap gap-x-4 gap-y-1">
                    <div className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {format(new Date(task.date), 'PP')}</div>
                    {task.time && <div className="flex items-center gap-1"><Clock className="h-3 w-3" /> {task.time}</div>}
                    <div className="flex items-center gap-1"><PriorityIcon priority={task.priority} /> {task.priority}</div>
                </div>
                {task.notes && <p className="text-xs text-muted-foreground">{task.notes}</p>}
            </div>
            <TooltipProvider>
              <Tooltip>
                 <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDeleteTask(task.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Delete Task</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
        </div>
    );

    return (
        <Card className="h-full">
            <CardHeader>
                <CardTitle>Monthly Tasks & Reminders</CardTitle>
                <CardDescription>Manage your upcoming and completed tasks.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="space-y-4 p-4 border rounded-lg">
                    <Input placeholder="Task Name*" value={newTask.name} onChange={e => setNewTask({...newTask, name: e.target.value})} />
                    <div className="grid grid-cols-2 gap-4">
                        <Input type="date" value={newTask.date} onChange={e => setNewTask({...newTask, date: e.target.value})} />
                        <Input type="time" value={newTask.time} onChange={e => setNewTask({...newTask, time: e.target.value})} />
                    </div>
                    <Select value={newTask.priority} onValueChange={(val: any) => setNewTask({...newTask, priority: val})}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="High">High Priority</SelectItem>
                            <SelectItem value="Medium">Medium Priority</SelectItem>
                            <SelectItem value="Low">Low Priority</SelectItem>
                        </SelectContent>
                    </Select>
                    <Textarea placeholder="Notes (optional)" value={newTask.notes} onChange={e => setNewTask({...newTask, notes: e.target.value})} rows={2} />
                    <Button onClick={handleAddTask} className="w-full">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Task
                    </Button>
                </div>

                <div className="space-y-4">
                    <h4 className="font-medium">Upcoming Tasks</h4>
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-2">
                        {upcomingTasks.length > 0 ? upcomingTasks.map(renderTaskItem) : <p className="text-sm text-muted-foreground text-center py-4">No pending tasks. Great job!</p>}
                    </div>
                </div>

                <div className="space-y-4">
                    <h4 className="font-medium">Recently Completed</h4>
                     <div className="space-y-2">
                        {completedTasks.length > 0 ? completedTasks.map(renderTaskItem) : <p className="text-sm text-muted-foreground text-center py-4">No tasks completed recently.</p>}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
