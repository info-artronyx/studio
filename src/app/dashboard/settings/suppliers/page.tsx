
'use client';
import { useState, useEffect } from 'react';
import type { Supplier } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Link2, MoreHorizontal, Trash2, Edit, Save, XCircle, PlusCircle, Globe, NotePencil } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from "@/hooks/use-toast";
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
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc } from 'firebase/firestore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export default function SuppliersPage() {
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [isEditing, setIsEditing] = useState<Supplier | null>(null);
    const [newSupplier, setNewSupplier] = useState({ name: '', contactNumber: '', address: '', whatsappLink: '', sourceType: 'Local' as 'Local' | 'China', notes: '' });
    const { toast } = useToast();

    useEffect(() => {
        const unsubscribe = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
        });
        return () => unsubscribe();
    }, []);

    const handleInputChange = (field: keyof typeof newSupplier, value: string) => {
        setNewSupplier(prev => ({ ...prev, [field]: value }));
    };
    
    const handleEditingChange = (field: keyof Supplier, value: any) => {
      if (!isEditing) return;
      setIsEditing({ ...isEditing, [field]: value });
    };

    const handleAddSupplier = async () => {
        if (!newSupplier.name) {
            toast({ variant: 'destructive', title: 'Error', description: 'Supplier name is required.' });
            return;
        }
        await addDoc(collection(db, 'suppliers'), newSupplier);
        toast({ title: 'Success', description: 'Supplier added successfully.' });
        setNewSupplier({ name: '', contactNumber: '', address: '', whatsappLink: '', sourceType: 'Local', notes: '' });
    };

    const handleUpdateSupplier = async () => {
        if (!isEditing) return;
        const { id, ...dataToSave } = isEditing;
        await setDoc(doc(db, 'suppliers', id), dataToSave);
        toast({ title: 'Success', description: 'Supplier updated successfully.' });
        setIsEditing(null);
    };

    const handleRemoveSupplier = async (supplierId: string) => {
        await deleteDoc(doc(db, 'suppliers', supplierId));
        toast({ variant: 'destructive', title: 'Supplier Removed', description: 'The supplier has been removed.' });
    };
    
    const renderCell = (supplier: Supplier, field: keyof Supplier) => {
        const isCurrentEditing = isEditing?.id === supplier.id;
        const value = isCurrentEditing && isEditing ? isEditing[field] : supplier[field];

        if (isCurrentEditing) {
             if (field === 'sourceType') {
                return (
                    <Select value={value as any} onValueChange={val => handleEditingChange('sourceType', val)}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Local">Local</SelectItem>
                            <SelectItem value="China">China</SelectItem>
                        </SelectContent>
                    </Select>
                );
            }
            if (field === 'notes') {
                return <Textarea value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
            }
            return <Input value={value as string || ''} onChange={(e) => handleEditingChange(field, e.target.value)} className="h-8" />;
        }
        if (field === 'whatsappLink' && value) {
            return (
                <a href={value as string} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                    <Link2 className="h-4 w-4" />
                    Open Link
                </a>
            );
        }
        return value;
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Add New Supplier</CardTitle>
                    <CardDescription>Enter the details for a new supplier.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input placeholder="Supplier Name*" value={newSupplier.name} onChange={e => handleInputChange('name', e.target.value)} />
                        <Input placeholder="Contact Number" value={newSupplier.contactNumber} onChange={e => handleInputChange('contactNumber', e.target.value)} />
                        <Select value={newSupplier.sourceType} onValueChange={(val: 'Local' | 'China') => setNewSupplier({ ...newSupplier, sourceType: val })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                              <SelectItem value="Local">Local</SelectItem>
                              <SelectItem value="China">China</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input placeholder="Store Address" value={newSupplier.address} onChange={e => handleInputChange('address', e.target.value)} />
                        <Input placeholder="WhatsApp Group Link" className="sm:col-span-2" value={newSupplier.whatsappLink} onChange={e => handleInputChange('whatsappLink', e.target.value)} />
                        <Textarea placeholder="Notes (location, product type, usual prices)" className="sm:col-span-2" value={newSupplier.notes} onChange={e => handleInputChange('notes', e.target.value)} />
                    </div>
                    <Button onClick={handleAddSupplier} className="w-full sm:w-auto">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Supplier
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Manage Suppliers</CardTitle>
                    <CardDescription>View, edit, or remove existing suppliers.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead><div className="flex items-center gap-2"><Globe className="h-4 w-4" />Source</div></TableHead>
                                <TableHead>Contact</TableHead>
                                <TableHead>Address</TableHead>
                                <TableHead><div className="flex items-center gap-2"><NotePencil className="h-4 w-4" />Notes</div></TableHead>
                                <TableHead>WhatsApp</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {suppliers.map((supplier) => (
                                <TableRow key={supplier.id}>
                                    <TableCell className="font-medium">{renderCell(supplier, 'name')}</TableCell>
                                    <TableCell>{renderCell(supplier, 'sourceType')}</TableCell>
                                    <TableCell>{renderCell(supplier, 'contactNumber')}</TableCell>
                                    <TableCell>{renderCell(supplier, 'address')}</TableCell>
                                    <TableCell>{renderCell(supplier, 'notes')}</TableCell>
                                    <TableCell>{renderCell(supplier, 'whatsappLink')}</TableCell>
                                    <TableCell className="text-right">
                                         {isEditing?.id === supplier.id ? (
                                            <div className="flex items-center gap-1 justify-end">
                                                <Button variant="ghost" size="icon" onClick={handleUpdateSupplier}><Save className="h-4 w-4 text-green-600" /></Button>
                                                <Button variant="ghost" size="icon" onClick={() => setIsEditing(null)}><XCircle className="h-4 w-4 text-red-600" /></Button>
                                            </div>
                                        ) : (
                                        <AlertDialog>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" className="h-8 w-8 p-0">
                                                        <span className="sr-only">Open menu</span>
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onClick={() => setIsEditing(supplier)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Edit
                                                    </DropdownMenuItem>
                                                    <AlertDialogTrigger asChild>
                                                        <DropdownMenuItem className="text-destructive focus:text-destructive">
                                                            <Trash2 className="mr-2 h-4 w-4" /> Remove
                                                        </DropdownMenuItem>
                                                    </AlertDialogTrigger>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        This will permanently remove the supplier. This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleRemoveSupplier(supplier.id)} className="bg-destructive hover:bg-destructive/90">
                                                        Yes, remove supplier
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}

