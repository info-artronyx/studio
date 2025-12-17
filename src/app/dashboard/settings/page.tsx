
'use client';
import { useState, useEffect, useMemo } from 'react';
import type { User, UserRole, Reseller } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Trash2, Edit, Send, User as UserIcon, Upload, Loader2, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuPortal, DropdownMenuSubContent } from '@/components/ui/dropdown-menu';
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
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { Badge } from '@/components/ui/badge';

type SettingsPageProps = {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
};

export default function UserSettingsPage({ user: adminUser, setUser: setAdminUser }: SettingsPageProps) {
    const [users, setUsers] = useState<(User & { resellerStatus?: 'pending' | 'approved' | 'suspended' })[]>([]);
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

            const unsubUsers = onSnapshot(usersQuery, (snapshot) => {
                setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User)));
            });

            const unsubDropshippers = onSnapshot(dropshippersQuery, (snapshot) => {
                setDropshippers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reseller)));
            });

            return () => {
                unsubUsers();
                unsubDropshippers();
            };
        };

        loadData();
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
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>My Profile</CardTitle>
                    <CardDescription>Manage your personal profile information.</CardDescription>
                </CardHeader>
                <CardContent>
                    {isEditingProfile ? (
                        <div className="space-y-4">
                            <div className="flex items-center gap-4">
                                <Avatar className="h-20 w-20">
                                    <AvatarImage src={profileData.avatarUrl} alt={profileData.name} />
                                    <AvatarFallback>{profileData.name ? profileData.name.charAt(0) : 'U'}</AvatarFallback>
                                </Avatar>
                                <Button size="sm" variant="outline" asChild><label htmlFor="avatar-upload" className="cursor-pointer"><Upload className="mr-2 h-4 w-4" /> Change Photo</label></Button>
                                <Input id="avatar-upload" type="file" className="hidden" accept="image/*" onChange={handleAvatarChange} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="profile-name">Full Name</Label>
                                <Input id="profile-name" value={profileData.name || ''} onChange={e => setProfileData({...profileData, name: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="profile-email">Email</Label>
                                <Input id="profile-email" type="email" value={profileData.email || ''} disabled />
                            </div>
                             <div className="space-y-2">
                                <Label htmlFor="profile-password">New Password</Label>
                                <Input id="profile-password" type="password" placeholder="Enter new password (optional)" />
                            </div>
                            <div className="flex gap-2">
                                <Button onClick={handleProfileUpdate} disabled={isUpdatingProfile}>
                                   {isUpdatingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null} Save Changes
                                </Button>
                                <Button variant="outline" onClick={() => { setIsEditingProfile(false); setProfileData(adminUser || {}); }}>Cancel</Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <Avatar className="h-16 w-16">
                                    <AvatarImage src={profileData.avatarUrl} alt={profileData.name} />
                                    <AvatarFallback>{profileData.name ? profileData.name.charAt(0) : 'U'}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="font-bold text-lg">{profileData.name}</p>
                                    <p className="text-sm text-muted-foreground">{profileData.email}</p>
                                </div>
                            </div>
                            <Button variant="outline" onClick={() => setIsEditingProfile(true)}>
                                <Edit className="mr-2 h-4 w-4" /> Edit Profile
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            
                <>
                    <Card>
                        <CardHeader>
                            <CardTitle>Add New User</CardTitle>
                            <CardDescription>Create a new user with a name, email, password, and role.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    placeholder="Full Name*"
                                    value={newUser.name}
                                    onChange={(e) => setNewUser({...newUser, name: e.target.value})}
                                />
                                <Input
                                    type="email"
                                    placeholder="user@example.com*"
                                    value={newUser.email}
                                    onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                                />
                                 <Input
                                    type="password"
                                    placeholder="Set a password*"
                                    value={newUser.password}
                                    onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                                />
                                <Select value={newUser.role} onValueChange={(role) => setNewUser({...newUser, role: role as UserRole})}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a role" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Admin">Admin</SelectItem>
                                        <SelectItem value="Staff">Staff</SelectItem>
                                    </SelectContent>
                                </Select>
                               
                            </div>
                             <Button onClick={handleInviteUser} disabled={isInviting}>
                                    {isInviting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                                    Create User
                                </Button>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Manage Users</CardTitle>
                            <CardDescription>Edit roles or remove existing users from the system.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead><div className="flex items-center gap-2"><UserIcon className="h-4 w-4" />User</div></TableHead>
                                            <TableHead>Email</TableHead>
                                            <TableHead>Role</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {combinedUsers.map((u) => (
                                            <TableRow key={u.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-3">
                                                        <Avatar>
                                                            <AvatarImage src={u.avatarUrl} alt={u.name} data-ai-hint="avatar user"/>
                                                            <AvatarFallback>{u.name ? u.name.charAt(0) : 'U'}</AvatarFallback>
                                                        </Avatar>
                                                        <span className="font-medium">{u.name}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>{u.email}</TableCell>
                                                <TableCell>
                                                    {isEditing?.id === u.id ? (
                                                        <Select defaultValue={u.role} onValueChange={(role) => handleUpdateRole(u.id, role as UserRole)}>
                                                            <SelectTrigger className="w-[180px]">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="Admin">Admin</SelectItem>
                                                                <SelectItem value="Staff">Staff</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    ) : (
                                                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${u.role === 'Admin' ? 'bg-primary/20 text-primary' : 'bg-muted-foreground/20 text-muted-foreground'}`}>{u.role}</span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    {u.role === 'dropshipper' && (
                                                         <Badge variant={u.resellerStatus === 'approved' ? 'default' : u.resellerStatus === 'suspended' ? 'destructive' : 'secondary'}>
                                                            {u.resellerStatus || 'pending'}
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                     <AlertDialog>
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="ghost" className="h-8 w-8 p-0">
                                                                    <span className="sr-only">Open menu</span>
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem onClick={() => setIsEditing(u)}>
                                                                    <Edit className="mr-2 h-4 w-4" /> Edit Role
                                                                </DropdownMenuItem>

                                                                {u.role === 'dropshipper' && (
                                                                     <DropdownMenuSub>
                                                                        <DropdownMenuSubTrigger>Status</DropdownMenuSubTrigger>
                                                                        <DropdownMenuPortal>
                                                                        <DropdownMenuSubContent>
                                                                            <DropdownMenuItem onClick={() => handleUpdateDropshipperStatus(u.id, 'approved')}>
                                                                                <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" />Approve
                                                                            </DropdownMenuItem>
                                                                            <DropdownMenuItem onClick={() => handleUpdateDropshipperStatus(u.id, 'suspended')}>
                                                                                <XCircle className="mr-2 h-4 w-4 text-red-500" />Suspend
                                                                            </DropdownMenuItem>
                                                                        </DropdownMenuSubContent>
                                                                        </DropdownMenuPortal>
                                                                    </DropdownMenuSub>
                                                                )}

                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => e.preventDefault()}>
                                                                        <Trash2 className="mr-2 h-4 w-4" /> Remove User
                                                                    </DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                <AlertDialogDescription>
                                                                    This action cannot be undone. This will permanently remove the user from the system.
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleRemoveUser(u.id)} className="bg-destructive hover:bg-destructive/90">
                                                                    Yes, remove user
                                                                </AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>

                     <Card className="border-destructive/50">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-destructive">
                                <AlertTriangle className="h-5 w-5" />
                                Danger Zone
                            </CardTitle>
                            <CardDescription>
                                These actions are destructive and cannot be undone.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                             <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" disabled={isResetting}>
                                       {isResetting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Trash2 className="mr-2 h-4 w-4" />}
                                       Reset Calculation History
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            This action will delete all historical data, including completed orders, expenses, and all financial records. Only orders currently in "Processing" status will remain. This cannot be undone.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleResetHistory} className="bg-destructive hover:bg-destructive/90">
                                            Yes, reset history
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                             <p className="text-xs text-muted-foreground mt-2">
                                This will delete all orders (except 'Processing'), expenses, cash transactions, and payments.
                            </p>
                        </CardContent>
                    </Card>
                </>
            
        </div>
    );
}
