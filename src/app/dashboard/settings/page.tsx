
'use client';
import { useState, useEffect } from 'react';
import type { User, UserRole } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Trash2, Edit, Send, User as UserIcon, Upload } from 'lucide-react';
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
import { collection, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Label } from '@/components/ui/label';

type SettingsPageProps = {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
};

export default function UserSettingsPage({ user, setUser }: SettingsPageProps) {
    const [users, setUsers] = useState<User[]>([]);
    const [isEditing, setIsEditing] = useState<User | null>(null);
    const [isEditingProfile, setIsEditingProfile] = useState(false);
    const [newUser, setNewUser] = useState({email: '', role: 'Moderator' as UserRole, name: ''});
    const [profileData, setProfileData] = useState<Partial<User>>({});
    const { toast } = useToast();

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

    const handleInviteUser = () => {
        if (!newUser.email || !newUser.name) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please enter the user\'s full name and email address.' });
            return;
        }
        // In a real app, this would trigger a backend function to send an email invitation
        // and create a user document in firestore. For now, we simulate.
        console.log(`Inviting ${newUser.name} <${newUser.email}> as ${newUser.role}`);
        toast({ title: 'Invitation Sent', description: `An invitation has been sent to ${newUser.email} for the role of ${newUser.role}.`});
        setNewUser({email: '', role: 'Moderator', name: ''});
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
        
        // Here you would typically call an API to update the user's profile
        const userRef = doc(db, 'users', user.id);
        const dataToUpdate: Partial<User> = {
            name: profileData.name,
            avatarUrl: profileData.avatarUrl
        };
        
        await updateDoc(userRef, dataToUpdate);

        // Update the user state in the parent layout component
        setUser(prev => prev ? { ...prev, ...dataToUpdate } : null);

        toast({ title: 'Profile Updated', description: 'Your profile has been successfully updated.' });
        setIsEditingProfile(false);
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
                                <Button onClick={handleProfileUpdate}>Save Changes</Button>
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
                    <CardTitle>Invite New User</CardTitle>
                    <CardDescription>Send an invitation to a new user to join the platform.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                        <Input
                            placeholder="Full Name"
                            value={newUser.name}
                            onChange={(e) => setNewUser({...newUser, name: e.target.value})}
                        />
                        <Input
                            type="email"
                            placeholder="user@example.com"
                            value={newUser.email}
                            onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                            className="flex-grow"
                        />
                        <Select value={newUser.role} onValueChange={(role) => setNewUser({...newUser, role: role as UserRole})}>
                            <SelectTrigger className="w-full sm:w-[180px]">
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Admin">Admin</SelectItem>
                                <SelectItem value="Moderator">Moderator</SelectItem>
                                <SelectItem value="Staff">Staff</SelectItem>
                                <SelectItem value="Viewer">Viewer</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button onClick={handleInviteUser} className="w-full sm:w-auto">
                            <Send className="mr-2 h-4 w-4" /> Send Invitation
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Manage Users</CardTitle>
                    <CardDescription>Edit roles or remove existing users from the system.</CardDescription>
                </CardHeader>
                <CardContent>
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
                </CardContent>
            </Card>
        </div>
    );
}
