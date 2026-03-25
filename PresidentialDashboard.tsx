import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useGovernment } from '@/hooks/useGovernment';
import { useAnnouncements } from '@/hooks/useAnnouncements';
import { useTreasury } from '@/hooks/useTreasury';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { format, formatDistanceToNow } from 'date-fns';
import { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Navigate } from 'react-router-dom';
import { 
  Crown, 
  Megaphone, 
  Users, 
  Building2, 
  Landmark,
  Calendar,
  Loader2,
  Plus,
  Trash2,
  AlertTriangle,
  Banknote,
  UserCog
} from 'lucide-react';
import alarToken from '@/assets/alar-token.png';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const PresidentialDashboard = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { president, governmentEmployees, isLoading: govLoading, daysUntilElection } = useGovernment();
  const { announcements } = useAnnouncements();
  const { treasury } = useTreasury();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState('normal');
  
  // Bank president appointment state
  const [bankPresidentDialogOpen, setBankPresidentDialogOpen] = useState(false);
  const [searchCitizenId, setSearchCitizenId] = useState('');
  const [selectedUser, setSelectedUser] = useState<{ id: string; display_name: string; citizen_id: string } | null>(null);
  const [bankPresidentSalary, setBankPresidentSalary] = useState('250000');

  // Check if user is the current president
  const isPresident = president?.user_id === user?.id;

  // Get stats
  const { data: stats } = useQuery({
    queryKey: ['presidential-stats'],
    queryFn: async () => {
      const [profilesRes, businessesRes] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('status', 'active')
      ]);
      return {
        citizens: profilesRes.count || 0,
        businesses: businessesRes.count || 0
      };
    },
    enabled: isPresident
  });

  // Get current bank president info
  const { data: bankInfo } = useQuery({
    queryKey: ['bank-info'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_info')
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: isPresident
  });

  // Search user by citizen ID
  const searchUser = useMutation({
    mutationFn: async (citizenId: string) => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, display_name, citizen_id')
        .eq('citizen_id', citizenId.toUpperCase())
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Citizen not found');
      return { id: data.user_id, display_name: data.display_name, citizen_id: data.citizen_id };
    },
    onSuccess: (data) => {
      setSelectedUser(data);
      toast.success(`Found: ${data.display_name}`);
    },
    onError: (error: Error) => {
      setSelectedUser(null);
      toast.error(error.message);
    }
  });

  // Appoint bank president
  const appointBankPresident = useMutation({
    mutationFn: async () => {
      if (!selectedUser) throw new Error('No user selected');
      
      const { error } = await supabase
        .from('bank_info')
        .update({
          president_id: selectedUser.id,
          president_name: selectedUser.display_name || 'Unknown',
          president_salary: parseInt(bankPresidentSalary) || 250000
        })
        .not('id', 'is', null); // Update all rows (should be just one)
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('presidential.bankPresidentAppointed', 'Bank President appointed successfully!'));
      setBankPresidentDialogOpen(false);
      setSearchCitizenId('');
      setSelectedUser(null);
      queryClient.invalidateQueries({ queryKey: ['bank-info'] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    }
  });

  const publishAnnouncement = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Not authenticated');
      const { error } = await supabase.from('announcements').insert({
        title,
        content,
        priority,
        author_id: user.id
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('presidential.announcementPublished', 'Announcement published!'));
      setTitle('');
      setContent('');
      setPriority('normal');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: () => {
      toast.error('Failed to publish announcement');
    }
  });

  const deleteAnnouncement = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('announcements').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Announcement deleted');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    }
  });

  if (govLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Access control - only president can access
  if (!user || !isPresident) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Header />
        <main className="flex-1 container mx-auto px-4 py-8 flex items-center justify-center">
          <Card variant="glow" className="max-w-md w-full border-destructive/30">
            <CardContent className="py-12 text-center">
              <AlertTriangle className="h-16 w-16 text-destructive mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">{t('common.accessDenied')}</h2>
              <p className="text-muted-foreground">{t('common.notAuthorized')}</p>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Helmet>
        <title>{t('presidential.dashboard')} | State of Alarcon</title>
      </Helmet>
      <Header />
      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="space-y-8">
          {/* Header */}
          <div className="text-center">
            <div className="flex items-center justify-center gap-3 mb-2">
              <Crown className="h-8 w-8 text-primary" />
              <h1 className="font-display text-3xl font-bold">{t('presidential.dashboard')}</h1>
            </div>
            <p className="text-muted-foreground">
              {t('presidential.welcome')}, {president?.name}
            </p>
          </div>

          {/* Stats Grid */}
          <div className="grid gap-4 md:grid-cols-4">
            <Card variant="glow">
              <CardContent className="py-4 text-center">
                <Users className="h-8 w-8 mx-auto mb-2 text-primary" />
                <p className="text-2xl font-bold">{stats?.citizens || 0}</p>
                <p className="text-sm text-muted-foreground">{t('presidential.totalCitizens')}</p>
              </CardContent>
            </Card>
            <Card variant="glow">
              <CardContent className="py-4 text-center">
                <Building2 className="h-8 w-8 mx-auto mb-2 text-primary" />
                <p className="text-2xl font-bold">{governmentEmployees.length}</p>
                <p className="text-sm text-muted-foreground">{t('presidential.governmentEmployees')}</p>
              </CardContent>
            </Card>
            <Card variant="glow">
              <CardContent className="py-4 text-center">
                <Landmark className="h-8 w-8 mx-auto mb-2 text-primary" />
                <div className="flex items-center justify-center gap-1">
                  <img src={alarToken} alt="ALAR" className="h-5 w-5" />
                  <p className="text-2xl font-bold">{(treasury?.balance || 0).toLocaleString()}</p>
                </div>
                <p className="text-sm text-muted-foreground">{t('presidential.treasuryBalance')}</p>
              </CardContent>
            </Card>
            <Card variant="glow">
              <CardContent className="py-4 text-center">
                <Calendar className="h-8 w-8 mx-auto mb-2 text-primary" />
                <p className="text-2xl font-bold">{daysUntilElection}</p>
                <p className="text-sm text-muted-foreground">{t('presidential.daysRemaining')}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            {/* Create Announcement */}
            <Card variant="glow" className="border-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  {t('presidential.createAnnouncement')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  placeholder={t('presidential.announcementTitle')}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Textarea
                  placeholder={t('presidential.announcementContent')}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={4}
                />
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('presidential.priority')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">{t('presidential.priorityNormal')}</SelectItem>
                    <SelectItem value="high">{t('presidential.priorityHigh')}</SelectItem>
                    <SelectItem value="urgent">{t('presidential.priorityUrgent')}</SelectItem>
                  </SelectContent>
                </Select>
                <Button 
                  onClick={() => publishAnnouncement.mutate()}
                  disabled={!title || !content || publishAnnouncement.isPending}
                  className="w-full"
                >
                  {publishAnnouncement.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Megaphone className="h-4 w-4 mr-2" />
                  )}
                  {t('presidential.publish')}
                </Button>
              </CardContent>
            </Card>

            {/* Recent Announcements */}
            <Card variant="glow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Megaphone className="h-5 w-5" />
                  {t('presidential.recentAnnouncements')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {announcements.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">No announcements yet</p>
                ) : (
                  <div className="space-y-3 max-h-80 overflow-y-auto">
                    {announcements.slice(0, 5).map((ann) => (
                      <div key={ann.id} className="p-3 rounded-lg bg-secondary/50 flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge variant={ann.priority === 'urgent' ? 'destructive' : 'outline'}>
                              {ann.priority}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(ann.published_at), { addSuffix: true })}
                            </span>
                          </div>
                          <p className="font-medium text-sm">{ann.title}</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteAnnouncement.mutate(ann.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Bank President Appointment */}
          <Card variant="glow" className="border-primary/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Landmark className="h-5 w-5" />
                {t('presidential.bankManagement', 'ALAR Bank Management')}
              </CardTitle>
              <CardDescription>
                {t('presidential.bankManagementDesc', 'Appoint or change the Bank President')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 rounded-lg bg-secondary/50">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{t('bank.president', 'Current Bank President')}</p>
                    <p className="text-xl font-bold">{bankInfo?.president_name || t('bank.notAppointed', 'Not Appointed')}</p>
                    {bankInfo?.president_salary && (
                      <p className="text-sm text-muted-foreground">
                        {t('bank.salary', 'Salary')}: {bankInfo.president_salary.toLocaleString()} A / {t('common.months', 'month')}
                      </p>
                    )}
                  </div>
                  <Dialog open={bankPresidentDialogOpen} onOpenChange={setBankPresidentDialogOpen}>
                    <DialogTrigger asChild>
                      <Button>
                        <UserCog className="h-4 w-4 mr-2" />
                        {bankInfo?.president_id 
                          ? t('presidential.changeBankPresident', 'Change President')
                          : t('presidential.appointBankPresident', 'Appoint President')
                        }
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                          <Landmark className="h-5 w-5" />
                          {t('presidential.appointBankPresident', 'Appoint Bank President')}
                        </DialogTitle>
                        <DialogDescription>
                          {t('presidential.appointBankPresidentDesc', 'Search for a citizen by their ID to appoint as Bank President.')}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 pt-4">
                        <div className="space-y-2">
                          <Label>{t('presidential.citizenId', 'Citizen ID')}</Label>
                          <div className="flex gap-2">
                            <Input
                              placeholder="ALC-XXXXXXXX"
                              value={searchCitizenId}
                              onChange={(e) => setSearchCitizenId(e.target.value)}
                            />
                            <Button
                              variant="secondary"
                              onClick={() => searchUser.mutate(searchCitizenId)}
                              disabled={!searchCitizenId || searchUser.isPending}
                            >
                              {searchUser.isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                t('common.search', 'Search')
                              )}
                            </Button>
                          </div>
                        </div>

                        {selectedUser && (
                          <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20">
                            <p className="text-sm text-muted-foreground">{t('presidential.selectedUser', 'Selected User')}</p>
                            <p className="font-bold">{selectedUser.display_name}</p>
                            <p className="text-xs text-muted-foreground">{selectedUser.citizen_id}</p>
                          </div>
                        )}

                        <div className="space-y-2">
                          <Label>{t('presidential.monthlySalary', 'Monthly Salary (A)')}</Label>
                          <Input
                            type="number"
                            value={bankPresidentSalary}
                            onChange={(e) => setBankPresidentSalary(e.target.value)}
                            placeholder="250000"
                          />
                        </div>

                        <Button
                          className="w-full"
                          onClick={() => appointBankPresident.mutate()}
                          disabled={!selectedUser || appointBankPresident.isPending}
                        >
                          {appointBankPresident.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <Crown className="h-4 w-4 mr-2" />
                          )}
                          {t('presidential.confirmAppointment', 'Confirm Appointment')}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PresidentialDashboard;
