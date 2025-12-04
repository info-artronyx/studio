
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
import { PlusCircle, Trash2, Calendar, Clock, AlertTriangle, ChevronUp, ChevronDown, Edit, Save, XCircle } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogContent, DialogFooter } from '@/components/ui/dialog';


export default function TasksPage() {
    const [tasks, setTasks] = useState<Task[]>([]);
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

    useEffect(() => {
        const unsubTasks = onSnapshot(collection(db, 'tasks'), (snapshot) => {
            setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task)));
        });
        return () => unsubTasks();
    }, []);
    
    const upcomingTasks = useMemo(() => {
        return tasks
            .filter(t => t.status === 'Pending')
            .sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [tasks]);

    const completedTasks = useMemo(() => {
        return tasks
            .filter(t => t.status === 'Completed')
            .sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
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
    
    const handleUpdateTask = async () => {
        if (!isEditing) return;
        const { id, ...dataToSave } = isEditing;
        await updateDoc(doc(db, 'tasks', id), dataToSave);
        toast({ title: 'Success', description: 'Task updated successfully.' });
        setIsEditing(null);
    };

    const handleStatusChange = async (taskId: string, currentStatus: 'Pending' | 'Completed') => {
        const taskRef = doc(db, 'tasks', taskId);
        const newStatus = currentStatus === 'Pending' ? 'Completed' : 'Pending';
        await updateDoc(taskRef, { status: newStatus });
        toast({ title: 'Task Updated', description: `Task marked as ${newStatus}.` });
    };

    const handleDeleteTask = (taskId: string) => {
        const taskToDelete = tasks.find(t => t.id === taskId);
        if (!taskToDelete) return;

        // Optimistic UI update
        setTasks(tasks.filter(t => t.id !== taskId));

        const performDelete = async () => {
            await deleteDoc(doc(db, 'tasks', taskId));
        };

        toast({
            variant: "destructive",
            title: "Task Deleted",
            description: `${taskToDelete.name} has been removed.`,
            duration: 7000,
            onUndo: () => {
                setTasks(prev => [...prev, taskToDelete].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()));
                toast({ title: 'Undo Successful', description: 'The task has been restored.' });
            },
            onDismiss: (wasUndo) => {
                if (!wasUndo) {
                    performDelete();
                }
            }
        });
    };

    const getPriorityClass = (priority: 'Low' | 'Medium' | 'High') => {
        switch(priority) {
            case 'High': return 'border-l-4 border-destructive bg-destructive/5';
            case 'Medium': return 'border-l-4 border-yellow-500 bg-yellow-500/5';
            case 'Low': return 'border-l-4 border-blue-500 bg-blue-500/5';
            default: return '';
        }
    };
    
    const PriorityIcon = ({ priority }: { priority: 'Low' | 'Medium' | 'High' }) => {
        switch (priority) {
            case 'High': return <ChevronUp className="h-4 w-4 text-destructive" />;
            case 'Medium': return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
            case 'Low': return <ChevronDown className="h-4 w-4 text-blue-500" />;
            default: return null;
        }
    };
    
    const renderTaskCard = (task: Task) => (
         <Card key={task.id} className={cn("transition-all", getPriorityClass(task.priority))}>
            <CardContent className="p-4 flex items-start gap-4">
                <Checkbox 
                    id={`task-${task.id}`} 
                    checked={task.status === 'Completed'}
                    onCheckedChange={() => handleStatusChange(task.id, task.status)}
                    className="mt-1"
                  />
                <div className="flex-1 grid gap-1 cursor-pointer" onClick={() => setTaskDetails(task)}>
                    <label htmlFor={`task-${task.id}`} className={cn("font-medium cursor-pointer", task.status === 'Completed' && 'line-through text-muted-foreground')}>
                        {task.name}
                    </label>
                    {task.notes && <p className="text-xs text-muted-foreground truncate">{task.notes}</p>}
                    <div className="text-xs text-muted-foreground flex items-center flex-wrap gap-x-4 gap-y-1 mt-1">
                        <div className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {format(new Date(task.date), 'PP')}</div>
                        {task.time && <div className="flex items-center gap-1"><Clock className="h-3 w-3" /> {task.time}</div>}
                        <div className="flex items-center gap-1"><PriorityIcon priority={task.priority} /> {task.priority}</div>
                    </div>
                </div>
                 <div className="flex flex-col gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsEditing(task)}><Edit className="h-4 w-4" /></Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                           <Button variant="ghost" size="icon" className="h-8 w-8" onSelect={(e) => e.preventDefault()}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                             <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will permanently delete the task. This action cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDeleteTask(task.id)} className="bg-destructive hover:bg-destructive/90">
                                    Yes, delete task
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                 </div>
            </CardContent>
        </Card>
    );
    
    const renderEditDialog = () => (
      <Dialog open={!!isEditing} onOpenChange={() => setIsEditing(null)}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Edit Task</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
                <Input value={isEditing?.name || ''} onChange={(e) => setIsEditing({...isEditing!, name: e.target.value})} placeholder="Task Name" />
                <Textarea value={isEditing?.notes || ''} onChange={(e) => setIsEditing({...isEditing!, notes: e.target.value})} placeholder="Notes" rows={3}/>
                 <div className="grid grid-cols-2 gap-4">
                    <Input type="date" value={isEditing?.date || ''} onChange={(e) => setIsEditing({...isEditing!, date: e.target.value})} />
                    <Input type="time" value={isEditing?.time || ''} onChange={(e) => setIsEditing({...isEditing!, time: e.target.value})} />
                </div>
                <Select value={isEditing?.priority} onValueChange={(val: any) => setIsEditing({...isEditing!, priority: val})}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="High">High Priority</SelectItem>
                        <SelectItem value="Medium">Medium Priority</SelectItem>
                        <SelectItem value="Low">Low Priority</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsEditing(null)}>Cancel</Button>
                <Button onClick={handleUpdateTask}>Save Changes</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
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
        <div className="p-4 sm:p-8 pt-6 space-y-6">
             <h2 className="text-2xl font-bold tracking-tight">Task Manager</h2>
             <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-1">
                    <Card>
                        <CardHeader>
                            <CardTitle>Add New Task</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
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
                            <Textarea placeholder="Notes (optional)" value={newTask.notes} onChange={e => setNewTask({...newTask, notes: e.target.value})} rows={3} />
                            <Button onClick={handleAddTask} className="w-full">
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Task
                            </Button>
                        </CardContent>
                    </Card>
                </div>
                 <div className="lg:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Upcoming Tasks</CardTitle>
                            <CardDescription>All your pending tasks, sorted by date.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                             {upcomingTasks.length > 0 ? upcomingTasks.map(renderTaskCard) : <p className="text-sm text-muted-foreground text-center py-4">No pending tasks. Great job!</p>}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Completed Tasks</CardTitle>
                            <CardDescription>Recently completed tasks.</CardDescription>
                        </CardHeader>
                         <CardContent className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                            {completedTasks.length > 0 ? completedTasks.map(renderTaskCard) : <p className="text-sm text-muted-foreground text-center py-4">No tasks completed yet.</p>}
                        </CardContent>
                    </Card>
                 </div>
             </div>
             {renderEditDialog()}
             {renderDetailsDialog()}
        </div>
    );
}
