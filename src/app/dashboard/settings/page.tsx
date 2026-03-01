'use client';
import { useState, useEffect, useMemo } from 'react';
import type { User, UserRole, Reseller } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Trash2, Edit, Send, User as UserIcon, Upload, Loader2, AlertTriangle, CheckCircle2, XCircle, ShieldCheck, Mail, Key, UserCheck } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuPortal, DropdownMenuSubContent, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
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
import { db, auth, storage } from '@/lib/firebase';
import { collection, onSnapshot, doc, updateDoc, deleteDoc, setDoc, getDocs, writeBatch, query, where } from 'firebase/firestore';
import { Label } from '@/components/ui/label';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';

type SettingsPageProps = {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
};

export default function UserSettingsPage({ user: adminUser, setUser: setAdminUser }: SettingsPageProps) {
    const [users, setUsers] = useState<User[]>([]);
    const [dropshippers, setDropshippers] = useState<Reseller[]>([]);
    const [isEditing, setIsEditing] = useState<User | null>(null);
    const [isEditingProfile, setIsEditingProfile] = useState(false);
    const [newUser, setNewUser] = useState({email: '', role: 'Staff' as UserRole, name: '', password: ''});
    const [profileData, setProfileData] = useState<Partial<User>>({});
    const { toast } = useToast();
    const [isInviting, setIsInviting] = useState(false);
    const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
    const [isResetting, setIsResetting] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if(adminUser) {
            setProfileData(adminUser);
        }
    }, [adminUser]);

     useEffect(() => {
        const loadData = async () => {
            setLoading(true);
            const usersQuery = query(collection(db, 'users'));
            const dropshippersQuery = query(collection(db, 'dropshippers'));

            const [usersSnapshot, dropshippersSnapshot] = await Promise.all([
                getDocs(usersQuery),
                getDocs(dropshippersQuery),
            ]);

            const fetchedUsers = usersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
            const fetchedDropshippers = dropshippersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller));

            setUsers(fetchedUsers);
            setDropshippers(fetchedDropshippers);
            setLoading(false);
        };

        loadData();

        const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
            setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User)));
        });

        const unsubDropshippers = onSnapshot(collection(db, 'dropshippers'), (snapshot) => {
            setDropshippers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
        });

        return () => {
            unsubUsers();
            unsubDropshippers();
        };
    }, []);
    
    const combinedUsers = useMemo(() => {
        if (loading) return [];
        return users.map(user => {
            if (user.role === 'dropshipper') {
                const resellerData = dropshippers.find(ds => ds.userId === user.id);
                return { ...user, resellerStatus: resellerData?.status || 'pending' };
            }
            return user;
        });
    }, [users, dropshippers, loading]);


    const handleInviteUser = async () => {
        if (!newUser.email || !newUser.name || !newUser.password) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please fill in all required fields.' });
            return;
        }
        setIsInviting(true);
        const currentAdmin = auth.currentUser;
        if (!currentAdmin) {
            toast({ variant: 'destructive', title: 'Error', description: 'Admin user not found. Please re-login.' });
            setIsInviting(false);
            return;
        }
        
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, newUser.email, newUser.password);
            const newFirebaseUser = userCredential.user;

            const userData: Omit<User, 'id'> = {
                name: newUser.name,
                email: newUser.email,
                role: newUser.role,
                avatarUrl: `https://avatar.vercel.sh/${newUser.email}.png`
            };
            await setDoc(doc(db, "users", newFirebaseUser.uid), userData);

            toast({ title: 'User Created', description: `${newUser.name} has been successfully added.`});
            setNewUser({email: '', role: 'Staff', name: '', password: ''});

        } catch (error: any) {
            console.error("Error creating user:", error);
            toast({ variant: 'destructive', title: 'Invitation Failed', description: error.message });
        } finally {
            setIsInviting(false);
        }
    };
    
    const handleUpdateDropshipperStatus = async (userId: string, status: 'approved' | 'suspended') => {
        try {
            const dropshipperRef = doc(db, 'dropshippers', userId);
            await updateDoc(dropshipperRef, { status: status });
            toast({ title: 'Status Updated', description: `Dropshipper account has been ${status}.` });
        } catch (error) {
            console.error("Error updating dropshipper status: ", error);
            toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not update dropshipper status.' });
        }
    };


    const handleUpdateRole = async (userId: string, newRole: UserRole) => {
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, { role: newRole });
        toast({ title: 'Role Updated', description: `User role has been successfully updated to ${newRole}.` });
        setIsEditing(null);
    };

    const handleRemoveUser = (userId: string) => {
        const userToDelete = users.find(u => u.id === userId);
        if (!userToDelete) return;

        const performDelete = async () => {
            await deleteDoc(doc(db, 'users', userId));
        };

        performDelete();
        toast({
            variant: "destructive",
            title: "User Removed",
            description: `${userToDelete.name} has been removed.`
        });
    };
    
    const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files && event.target.files[0]) {
            const file = event.target.files[0];
            const reader = new FileReader();
            reader.onload = (e) => {
                setProfileData(prev => ({...prev, avatarUrl: e.target?.result as string}));
            };
            reader.readAsDataURL(file);
        }
    };

    const handleProfileUpdate = async () => {
        if (!adminUser) return;
        setIsUpdatingProfile(true);

        const userRef = doc(db, 'users', adminUser.id);
        const dataToUpdate: Partial<User> = { name: profileData.name };

        if (profileData.avatarUrl && profileData.avatarUrl.startsWith('data:image')) {
            try {
                const storageRef = ref(storage, `avatars/${adminUser.id}`);
                const snapshot = await uploadString(storageRef, profileData.avatarUrl, 'data_url');
                dataToUpdate.avatarUrl = await getDownloadURL(snapshot.ref);
            } catch (error) {
                console.error("Error uploading avatar:", error);
                toast({ variant: 'destructive', title: 'Image Upload Failed', description: 'Could not update your profile picture.'});
                setIsUpdatingProfile(false);
                return;
            }
        }
        
        await updateDoc(userRef, dataToUpdate);

        setAdminUser(prev => prev ? { ...prev, ...dataToUpdate } : null);

        toast({ title: 'Profile Updated', description: 'Your profile has been successfully updated.' });
        setIsEditingProfile(false);
        setIsUpdatingProfile(false);
    };
    
     const handleResetHistory = async () => {
        setIsResetting(true);
        try {
            const batch = writeBatch(db);

            // 1. Delete all orders that are not 'Processing'
            const ordersRef = collection(db, 'orders');
            const ordersQuery = query(ordersRef, where('deliveryStatus', '!=', 'Processing'));
            const ordersSnapshot = await getDocs(ordersQuery);
            ordersSnapshot.forEach(doc => batch.delete(doc.ref));
            
            // 2. Delete all other financial records
            const collectionsToDelete = ['expenses', 'cashTransactions', 'supplierPayments', 'partnerWithdrawals'];
            for (const collectionName of collectionsToDelete) {
                const snapshot = await getDocs(collection(db, collectionName));
                snapshot.forEach(doc => batch.delete(doc.ref));
            }

            // 3. Clear customer order history
            const customersSnapshot = await getDocs(collection(db, 'customers'));
            customersSnapshot.forEach(customerDoc => {
                batch.update(customerDoc.ref, { orderHistory: [] });
            });
            
            await batch.commit();
            
            toast({ title: 'History Reset Successful', description: 'All calculations and non-processing orders have been deleted.' });

        } catch (error) {
            console.error("Error resetting history:", error);
            toast({ variant: 'destructive', title: 'Reset Failed', description: 'An error occurred while resetting the history.' });
        } finally {
            setIsResetting(false);
        }
    };


    return (
        <div className="space-y-8">
            <Card className="border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                <CardHeader className="p-6 md:p-8">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary">
                            <UserCheck className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Identity Profile</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Manage your personal credential intelligence.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 pt-0">
                    {isEditingProfile ? (
                        <div className="space-y-6">
                            <div className="flex flex-col sm:flex-row items-center gap-6 p-6 rounded-xl bg-muted/20 border border-border/50 shadow-inner">
                                <Avatar className="h-24 w-24 border-4 border-background shadow-xl">
                                    <AvatarImage src={profileData.avatarUrl} alt={profileData.name} />
                                    <AvatarFallback>{profileData.name ? profileData.name.charAt(0) : 'U'}</AvatarFallback>
                                </Avatar>
                                <div className="space-y-3 text-center sm:text-left">
                                    <Button size="sm" variant="outline" asChild className="h-9 rounded-[5px] font-black uppercase text-[10px]"><label htmlFor="avatar-upload" className="cursor-pointer"><Upload className="mr-2 h-4 w-4" /> Transmit Photo</label></Button>
                                    <Input id="avatar-upload" type="file" className="hidden" accept="image/*" onChange={handleAvatarChange} />
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">JPG, PNG or GIF. Max 5MB.</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase opacity-40 ml-1">Account Display Name</Label>
                                    <Input value={profileData.name || ''} onChange={e => setProfileData({...profileData, name: e.target.value})} className="h-12 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-xs" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase opacity-40 ml-1">Identity ID (Email)</Label>
                                    <Input type="email" value={profileData.email || ''} disabled className="h-12 rounded-[5px] bg-muted/10 border-none shadow-inner opacity-50 cursor-not-allowed font-mono text-xs" />
                                </div>
                            </div>
                            <div className="flex flex-row gap-3 pt-4">
                                <Button onClick={handleProfileUpdate} disabled={isUpdatingProfile} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px] shadow-xl shadow-primary/20">
                                   {isUpdatingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4" />} Save Protocol
                                </Button>
                                <Button variant="ghost" onClick={() => { setIsEditingProfile(false); setProfileData(adminUser || {}); }} className="flex-1 rounded-[5px] h-12 font-black uppercase text-[10px]">Cancel</Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 p-6 rounded-xl bg-muted/20 border border-border/50 shadow-inner group">
                            <div className="flex flex-col sm:flex-row items-center gap-6">
                                <Avatar className="h-20 w-20 border-2 border-primary/20 shadow-xl group-hover:scale-105 transition-transform duration-500">
                                    <AvatarImage src={profileData.avatarUrl} alt={profileData.name} />
                                    <AvatarFallback className="bg-primary/5 text-primary font-black text-xl">{profileData.name ? profileData.name.charAt(0).toUpperCase() : 'U'}</AvatarFallback>
                                </Avatar>
                                <div className="text-center sm:text-left space-y-1">
                                    <p className="font-black text-xl tracking-tighter uppercase">{profileData.name}</p>
                                    <div className="flex items-center justify-center sm:justify-start gap-2">
                                        <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/20 text-primary bg-primary/5 rounded-[2px]">{adminUser?.role}</Badge>
                                        <p className="text-[10px] font-mono text-muted-foreground opacity-60">{profileData.email}</p>
                                    </div>
                                </div>
                            </div>
                            <Button variant="outline" onClick={() => setIsEditingProfile(true)} className="h-9 rounded-[5px] font-black uppercase text-[10px] shadow-sm bg-background">
                                <Edit className="mr-2 h-3.5 w-3.5" /> Modify Profile
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                <Card className="md:col-span-5 border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden h-fit">
                    <CardHeader className="p-6 md:p-8">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10 text-primary">
                                <UserPlus className="h-5 w-5" />
                            </div>
                            <div>
                                <CardTitle className="text-xl font-black uppercase tracking-tight">Onboard User</CardTitle>
                                <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Authorize new system nodes.</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 md:p-8 pt-0 space-y-6">
                        <div className="space-y-4">
                            <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Assigned Identity</Label><div className="relative"><UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40"/><Input placeholder="Full Name*" value={newUser.name} onChange={(e) => setNewUser({...newUser, name: e.target.value})} className="h-12 pl-11 rounded-[5px] bg-muted/30 border-none shadow-inner font-bold text-xs uppercase" /></div></div>
                            <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Identity ID (Email)</Label><div className="relative"><Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40"/><Input type="email" placeholder="user@artronyx.com*" value={newUser.email} onChange={(e) => setNewUser({...newUser, email: e.target.value})} className="h-12 pl-11 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div></div>
                            <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Access Protocol</Label><div className="relative"><Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 opacity-40"/><Input type="password" placeholder="Set secure password*" value={newUser.password} onChange={(e) => setNewUser({...newUser, password: e.target.value})} className="h-12 pl-11 rounded-[5px] bg-muted/30 border-none shadow-inner font-mono text-xs" /></div></div>
                            <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase opacity-40 ml-1">Permission Level</Label>
                                <Select value={newUser.role} onValueChange={(role) => setNewUser({...newUser, role: role as UserRole})}>
                                    <SelectTrigger className="h-12 rounded-[5px] bg-muted/30 border-none font-black text-[10px] uppercase shadow-inner"><SelectValue placeholder="Select nodes" /></SelectTrigger>
                                    <SelectContent className="rounded-[5px]"><SelectItem value="Admin">Administrator</SelectItem><SelectItem value="Staff">Operations Staff</SelectItem></SelectContent>
                                </Select>
                            </div>
                        </div>
                        <Button onClick={handleInviteUser} disabled={isInviting} className="w-full h-14 rounded-[5px] font-black uppercase text-[10px] shadow-xl shadow-primary/20">
                            {isInviting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />} Create System User
                        </Button>
                    </CardContent>
                </Card>

                <Card className="md:col-span-7 border-none shadow-xl bg-card/50 backdrop-blur-xl rounded-[5px] overflow-hidden">
                    <CardHeader className="p-6 md:p-8">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10 text-primary">
                                <Users className="h-5 w-5" />
                            </div>
                            <div>
                                <CardTitle className="text-xl font-black uppercase tracking-tight">Active Nodes</CardTitle>
                                <CardDescription className="text-[10px] font-bold uppercase tracking-widest opacity-50">Global system user audit.</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto w-full">
                            <Table className="min-w-[600px]">
                                <TableHeader>
                                    <TableRow className="bg-slate-900 hover:bg-slate-900 border-none">
                                        <TableHead className="text-[9px] font-black uppercase text-white/60 py-4 pl-8">Identity</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Node (Role)</TableHead>
                                        <TableHead className="text-[9px] font-black uppercase text-white/60">Intelligence</TableHead>
                                        <TableHead className="text-right pr-8 text-[9px] font-black uppercase text-white/60">Control</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {combinedUsers.map((u) => (
                                        <TableRow key={u.id} className="group border-b border-border/20 hover:bg-muted/30 transition-colors">
                                            <TableCell className="py-4 pl-8">
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="h-9 w-9 border border-border/50 shadow-md">
                                                        <AvatarImage src={u.avatarUrl} alt={u.name} />
                                                        <AvatarFallback className="text-[10px] font-black">{u.name ? u.name.charAt(0).toUpperCase() : 'U'}</AvatarFallback>
                                                    </Avatar>
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-xs uppercase tracking-tight">{u.name}</span>
                                                        <span className="text-[9px] font-mono opacity-40">{u.email}</span>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                {isEditing?.id === u.id ? (
                                                    <Select defaultValue={u.role} onValueChange={(role) => handleUpdateRole(u.id, role as UserRole)}>
                                                        <SelectTrigger className="h-8 rounded-[3px] font-bold text-[9px] uppercase border-primary/20 w-32"><SelectValue /></SelectTrigger>
                                                        <SelectContent className="rounded-[5px]"><SelectItem value="Admin">Admin</SelectItem><SelectItem value="Staff">Staff</SelectItem></SelectContent>
                                                    </Select>
                                                ) : (
                                                    <Badge variant="outline" className={cn("text-[8px] font-black uppercase rounded-[2px] border-none px-2 py-0.5", u.role === 'Admin' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
                                                        {u.role}
                                                    </Badge>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                {u.role === 'dropshipper' && (
                                                     <Badge className={cn("rounded-md border-none text-[8px] font-black uppercase tracking-widest px-2 py-0.5 shadow-none", u.resellerStatus === 'approved' ? 'bg-emerald-500/10 text-emerald-600' : u.resellerStatus === 'suspended' ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600')}>
                                                        {u.resellerStatus || 'pending'}
                                                    </Badge>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right pr-8">
                                                 <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuPortal>
                                                        <DropdownMenuContent align="end" className="w-[200px] rounded-xl bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95">
                                                            <DropdownMenuLabel className="text-[9px] font-black opacity-30 px-3 py-2 uppercase tracking-widest">Actions</DropdownMenuLabel>
                                                            <DropdownMenuItem onClick={() => setIsEditing(u)} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><Edit className="mr-3 h-4 w-4 opacity-50" /> Modify Node</DropdownMenuItem>
                                                            {u.role === 'dropshipper' && (
                                                                 <DropdownMenuSub>
                                                                    <DropdownMenuSubTrigger className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer"><ShieldCheck className="mr-3 h-4 w-4 opacity-50" /> Security Status</DropdownMenuSubTrigger>
                                                                    <DropdownMenuPortal>
                                                                        <DropdownMenuSubContent className="z-[110] bg-card/95 backdrop-blur-2xl border-none shadow-2xl p-2">
                                                                            <DropdownMenuItem onClick={() => handleUpdateDropshipperStatus(u.id, 'approved')} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-emerald-600"><CheckCircle2 className="mr-3 h-4 w-4 opacity-50" /> Authorize</DropdownMenuItem>
                                                                            <DropdownMenuItem onClick={() => handleUpdateDropshipperStatus(u.id, 'suspended')} className="rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer text-rose-600"><XCircle className="mr-3 h-4 w-4 opacity-50" /> Block Node</DropdownMenuItem>
                                                                        </DropdownMenuSubContent>
                                                                    </DropdownMenuPortal>
                                                                </DropdownMenuSub>
                                                            )}
                                                            <DropdownMenuSeparator className="bg-border/30 my-2" />
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive focus:text-destructive rounded-lg h-10 font-black text-[10px] uppercase cursor-pointer" onSelect={(e) => e.preventDefault()}><Trash2 className="mr-3 h-4 w-4 opacity-50" /> Purge Identity</DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[5px]">
                                                                    <AlertDialogHeader><AlertDialogTitle className="font-black uppercase tracking-tight text-xl">Purge Node?</AlertDialogTitle><AlertDialogDescription className="text-xs font-medium">Irreversible security protocol. This will remove the user node permanently.</AlertDialogDescription></AlertDialogHeader>
                                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-[3px] text-[10px] font-black uppercase h-12">Abort</AlertDialogCancel><AlertDialogAction onClick={() => handleRemoveUser(u.id)} className="rounded-[3px] bg-destructive text-[10px] font-black uppercase h-12">Execute Purge</AlertDialogAction></AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        </DropdownMenuContent>
                                                    </DropdownMenuPortal>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card className="border-destructive/20 bg-destructive/[0.02] shadow-xl rounded-[5px] overflow-hidden">
                <CardHeader className="p-6 md:p-8">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-destructive/10 text-destructive">
                            <AlertTriangle className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight text-destructive">Nuclear Reset Protocol</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-destructive/60">Destructive history removal actions.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 pt-0 flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="space-y-1 text-center sm:text-left">
                        <p className="font-black text-sm uppercase">Reset Calculation History</p>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">Wipes all completed cycles, expenses, and cash logs. Nodes remain.</p>
                    </div>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="destructive" disabled={isResetting} className="h-12 px-8 rounded-[5px] font-black uppercase text-[10px] shadow-xl shadow-destructive/20 w-full sm:w-auto">
                                {isResetting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Trash2 className="mr-2 h-4 w-4" />}
                                Initiate Wipe
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="rounded-[5px]">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-2xl font-black uppercase tracking-tighter">Confirm wipe protocol?</AlertDialogTitle>
                                <AlertDialogDescription className="text-xs font-medium leading-relaxed">
                                    All financial data, orders (except Processing), and customer history will be permanently erased from the cloud. THIS CANNOT BE REVERSED.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="flex flex-row gap-3">
                                <AlertDialogCancel className="flex-1 h-12 rounded-[3px] font-black uppercase text-[10px]">Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleResetHistory} className="flex-1 h-12 rounded-[3px] bg-destructive text-[10px] font-black uppercase">Confirm Nucleus Reset</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </CardContent>
            </Card>
        </div>
    );
}
