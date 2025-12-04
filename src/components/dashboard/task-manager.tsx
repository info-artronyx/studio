

'use client';

import { useState, useMemo, useEffect } from 'react';
import type { Task } from '@/types';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { PlusCircle, Trash2, Calendar, Clock, AlertTriangle, ChevronUp, ChevronDown, Edit } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogContent, DialogFooter } from '@/components/ui/dialog';


type TaskManagerProps = {
    tasks: Task[];
};

export default function TaskManager({ tasks }: TaskManagerProps) {
    const [isEditing, setIsEditing] = useState<Task | null>(null);
    const [taskDetails, setTaskDetails] = useState<Task | null>(null);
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
    
     const handleUpdateTask = async () => {
        if (!isEditing) return;
        const { id, ...dataToSave } = isEditing;
        await updateDoc(doc(db, 'tasks', id), dataToSave);
        toast({ title: 'Success', description: 'Task updated successfully.' });
        setIsEditing(null);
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
            <div className="flex-1 grid gap-1 cursor-pointer" onClick={() => setTaskDetails(task)}>
                <label htmlFor={`task-${task.id}`} className={cn("font-medium cursor-pointer", task.status === 'Completed' && 'line-through text-muted-foreground')}>
                    {task.name}
                </label>
                <div className="text-xs text-muted-foreground flex items-center flex-wrap gap-x-4 gap-y-1">
                    <div className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {format(new Date(task.date), 'PP')}</div>
                    {task.time && <div className="flex items-center gap-1"><Clock className="h-3 w-3" /> {task.time}</div>}
                    <div className="flex items-center gap-1"><PriorityIcon priority={task.priority} /> {task.priority}</div>
                </div>
                {task.notes && <p className="text-xs text-muted-foreground truncate">{task.notes}</p>}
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
    
     const renderDetailsDialog = () => (
         <Dialog open={!!taskDetails} onOpenChange={() => setTaskDetails(null)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{taskDetails?.name}</DialogTitle>
                     <DialogDescription>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground mt-2">
                           <PriorityIcon priority={taskDetails?.priority as 'Low' | 'Medium' | 'High'} /> {taskDetails?.priority} Priority
                        </div>
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="flex items-center gap-2 text-sm">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <span>{taskDetails?.date ? format(new Date(taskDetails.date), 'PPPP') : 'No date'}</span>
                    </div>
                     {taskDetails?.time && <div className="flex items-center gap-2 text-sm">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span>{taskDetails.time}</span>
                    </div>}
                    {taskDetails?.notes && <p className="text-sm bg-muted/50 p-3 rounded-md">{taskDetails.notes}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => { setTaskDetails(null); setIsEditing(taskDetails); }}>Edit</Button>
                    <Button onClick={() => setTaskDetails(null)}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

    return (
        <Card className="h-full">
            <CardHeader>
                <CardTitle>Monthly Tasks & Reminders</CardTitle>
                <CardDescription>Manage your upcoming and completed tasks.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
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
            {renderDetailsDialog()}
        </Card>
    );
}
