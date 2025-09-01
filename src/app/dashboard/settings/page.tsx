
'use client';
import { useState, useEffect } from 'react';
import type { User, UserRole } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Trash2, Edit, Send, User as UserIcon, Upload, Loader2 } from 'lucide-react';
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
import { db, auth, storage } from '@/lib/firebase';
import { collection, onSnapshot, doc, updateDoc, deleteDoc, setDoc } from 'firebase/firestore';
import { Label } from '@/components/ui/label';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged } from 'firebase/auth';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';

type SettingsPageProps = {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
};

export default function UserSettingsPage({ user, setUser }: SettingsPageProps) {
    const [users, setUsers] = useState<User[]>([]);
    const [isEditing, setIsEditing] = useState<User | null>(null);
    const [isEditingProfile, setIsEditingProfile] = useState(false);
    const [newUser, setNewUser] = useState({email: '', role: 'Moderator' as UserRole, name: '', password: ''});
    const [profileData, setProfileData] = useState<Partial<User>>({});
    const { toast } = useToast();
    const [isInviting, setIsInviting] = useState(false);
    const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

    useEffect(() => {
        if(user) {
            setProfileData(user);
        }
    }, [user]);

    useEffect(() => {
        const unsubscribe = onSnapshot(collection(db, 'users'), (snapshot) => {
            setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User)));
        });
        return () => unsubscribe();
    }, []);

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
            // Create the new user
            const userCredential = await createUserWithEmailAndPassword(auth, newUser.email, newUser.password);
            const newFirebaseUser = userCredential.user;

            // Save user details to Firestore
            const userData: Omit<User, 'id'> = {
                name: newUser.name,
                email: newUser.email,
                role: newUser.role,
                avatarUrl: `https://avatar.vercel.sh/${newUser.email}.png`
            };
            await setDoc(doc(db, "users", newFirebaseUser.uid), userData);

            toast({ title: 'User Created', description: `${newUser.name} has been successfully added.`});
            setNewUser({email: '', role: 'Moderator', name: '', password: ''});

            // Re-authenticate the admin user
            if(process.env.NEXT_PUBLIC_ADMIN_EMAIL && process.env.NEXT_PUBLIC_ADMIN_PASSWORD) {
                await signInWithEmailAndPassword(auth, process.env.NEXT_PUBLIC_ADMIN_EMAIL, process.env.NEXT_PUBLIC_ADMIN_PASSWORD);
            }

        } catch (error: any) {
            console.error("Error creating user:", error);
            toast({ variant: 'destructive', title: 'Invitation Failed', description: error.message });
        } finally {
            setIsInviting(false);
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

        // Optimistic UI update
        setUsers(users.filter(u => u.id !== userId));

        const performDelete = async () => {
            await deleteDoc(doc(db, 'users', userId));
        };

        toast({
            variant: "destructive",
            title: "User Removed",
            description: `${userToDelete.name} has been removed.`,
            duration: 7000,
            onUndo: () => {
                setUsers(prev => [...prev, userToDelete].sort((a,b) => a.name.localeCompare(b.name)));
                toast({ title: 'Undo Successful', description: 'The user has been restored.' });
            },
            onDismiss: (wasUndo) => {
                if (!wasUndo) {
                    performDelete();
                }
            }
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
        if (!user) return;
        setIsUpdatingProfile(true);

        const userRef = doc(db, 'users', user.id);
        const dataToUpdate: Partial<User> = { name: profileData.name };

        // Check if avatar has changed (it will be a data URL)
        if (profileData.avatarUrl && profileData.avatarUrl.startsWith('data:image')) {
            try {
                const storageRef = ref(storage, `avatars/${user.id}`);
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

        setUser(prev => prev ? { ...prev, ...dataToUpdate } : null);

        toast({ title: 'Profile Updated', description: 'Your profile has been successfully updated.' });
        setIsEditingProfile(false);
        setIsUpdatingProfile(false);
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
                                <Button variant="outline" onClick={() => { setIsEditingProfile(false); setProfileData(user || {}); }}>Cancel</Button>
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
                                <SelectItem value="Moderator">Moderator</SelectItem>
                                <SelectItem value="Staff">Staff</SelectItem>
                                <SelectItem value="Viewer">Viewer</SelectItem>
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
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {users.map((user) => (
                                    <TableRow key={user.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar>
                                                    <AvatarImage src={user.avatarUrl} alt={user.name} data-ai-hint="avatar user"/>
                                                    <AvatarFallback>{user.name ? user.name.charAt(0) : 'U'}</AvatarFallback>
                                                </Avatar>
                                                <span className="font-medium">{user.name}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>{user.email}</TableCell>
                                        <TableCell>
                                            {isEditing?.id === user.id ? (
                                                <Select defaultValue={user.role} onValueChange={(role) => handleUpdateRole(user.id, role as UserRole)}>
                                                    <SelectTrigger className="w-[180px]">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="Admin">Admin</SelectItem>
                                                        <SelectItem value="Moderator">Moderator</SelectItem>
                                                        <SelectItem value="Staff">Staff</SelectItem>
                                                        <SelectItem value="Viewer">Viewer</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            ) : (
                                                <span className={`px-2 py-1 text-xs font-medium rounded-full ${user.role === 'Admin' ? 'bg-primary/20 text-primary' : 'bg-muted-foreground/20 text-muted-foreground'}`}>{user.role}</span>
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
                                                        <DropdownMenuItem onClick={() => setIsEditing(user)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Edit Role
                                                        </DropdownMenuItem>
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
                                                        <AlertDialogAction onClick={() => handleRemoveUser(user.id)} className="bg-destructive hover:bg-destructive/90">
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
        </div>
    );
}
