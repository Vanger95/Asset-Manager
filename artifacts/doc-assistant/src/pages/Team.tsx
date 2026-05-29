import React, { useEffect, useState } from "react";
import {
  Users,
  UserPlus,
  Crown,
  Shield,
  User as UserIcon,
  Trash2,
  Loader2,
  Plus,
  AlertCircle,
  Building2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useCurrentUser } from "../hooks/useCurrentUser";

interface TeamMember {
  id: number;
  userId: number;
  role: "owner" | "admin" | "member";
  name: string;
  email: string | null;
  joinedAt: string;
}

interface Team {
  id: number;
  name: string;
  slug: string;
  plan: string;
  planStatus: string;
  memberLimit: number;
  myRole: string;
  members: TeamMember[];
  createdAt: string;
}

const ROLE_ICON: Record<string, React.ReactNode> = {
  owner: <Crown className="w-3.5 h-3.5 text-amber-400" />,
  admin: <Shield className="w-3.5 h-3.5 text-blue-400" />,
  member: <UserIcon className="w-3.5 h-3.5 text-muted-foreground" />,
};

const ROLE_BADGE: Record<string, string> = {
  owner:  "bg-amber-500/10 text-amber-400 border-amber-500/20",
  admin:  "bg-blue-500/10 text-blue-400 border-blue-500/20",
  member: "bg-muted text-muted-foreground",
};

export default function Team() {
  const { toast } = useToast();
  const { data: me } = useCurrentUser();

  const [teams, setTeams]               = useState<Team[]>([]);
  const [loading, setLoading]           = useState(true);
  const [selectedTeam, setSelected]     = useState<Team | null>(null);
  const [showCreate, setShowCreate]     = useState(false);
  const [showInvite, setShowInvite]     = useState(false);
  const [newTeamName, setNewTeamName]   = useState("");
  const [inviteEmail, setInviteEmail]   = useState("");
  const [inviteRole, setInviteRole]     = useState<"admin" | "member">("member");
  const [submitting, setSubmitting]     = useState(false);

  async function fetchTeams() {
    setLoading(true);
    try {
      const r = await fetch("/api/teams");
      if (!r.ok) throw new Error();
      const data = await r.json();
      setTeams(data);
      if (data.length > 0 && !selectedTeam) {
        const detail = await fetch(`/api/teams/${data[0].id}`).then((r) => r.json());
        setSelected(detail);
      }
    } catch {
      toast({ title: "Failed to load teams", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function selectTeam(id: number) {
    const r = await fetch(`/api/teams/${id}`);
    setSelected(await r.json());
  }

  async function createTeam() {
    if (!newTeamName.trim()) return;
    setSubmitting(true);
    try {
      const r = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newTeamName.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      toast({ title: `Team "${data.name}" created!` });
      setShowCreate(false);
      setNewTeamName("");
      await fetchTeams();
    } catch (err) {
      toast({ title: "Error", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  async function inviteMember() {
    if (!inviteEmail.trim() || !selectedTeam) return;
    setSubmitting(true);
    try {
      const r = await fetch(`/api/teams/${selectedTeam.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      toast({ title: "Invitation sent!", description: data.message });
      setShowInvite(false);
      setInviteEmail("");
      await selectTeam(selectedTeam.id);
    } catch (err) {
      toast({ title: "Error", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  async function removeMember(memberId: number) {
    if (!selectedTeam) return;
    try {
      await fetch(`/api/teams/${selectedTeam.id}/members/${memberId}`, { method: "DELETE" });
      await selectTeam(selectedTeam.id);
      toast({ title: "Member removed" });
    } catch {
      toast({ title: "Error removing member", variant: "destructive" });
    }
  }

  useEffect(() => { fetchTeams(); }, []);

  const canManage = selectedTeam && ["owner", "admin"].includes(selectedTeam.myRole);

  if (me?.plan === "free") {
    return (
      <div className="p-6 md:p-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Teams</h1>
        <p className="text-muted-foreground mb-8">Collaborate with your team on shared knowledge bases.</p>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 gap-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-violet-500/10 flex items-center justify-center">
              <Users className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Team workspaces require the Team plan</p>
              <p className="text-sm text-muted-foreground mt-1">Collaborate with up to 20 members on shared documents.</p>
            </div>
            <a href="/billing">
              <Button variant="default">View Plans</Button>
            </a>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in zoom-in duration-500">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Teams</h1>
          <p className="text-muted-foreground mt-2">Manage team workspaces and members.</p>
        </div>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4 mr-2" /> New Team
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading teams…
        </div>
      ) : teams.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 gap-4 text-center">
            <Building2 className="w-10 h-10 text-muted-foreground/40" />
            <p className="text-muted-foreground">You haven't created or joined any teams yet.</p>
            <Button onClick={() => setShowCreate(true)}>
              <Plus className="w-4 h-4 mr-2" /> Create Your First Team
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Team list */}
          <div className="lg:col-span-1 space-y-2">
            {teams.map((t) => (
              <button
                key={t.id}
                onClick={() => selectTeam(t.id)}
                className={`w-full text-left px-4 py-3 rounded-lg transition-colors border ${
                  selectedTeam?.id === t.id
                    ? "bg-primary/10 border-primary/30 text-foreground"
                    : "bg-card border-border hover:bg-muted text-muted-foreground"
                }`}
              >
                <p className="font-medium text-sm">{t.name}</p>
                <p className="text-xs mt-0.5 capitalize text-muted-foreground">{t.myRole}</p>
              </button>
            ))}
          </div>

          {/* Team detail */}
          {selectedTeam && (
            <div className="lg:col-span-3">
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between flex-wrap gap-3">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        {selectedTeam.name}
                        <Badge variant="outline" className="capitalize text-xs">{selectedTeam.plan}</Badge>
                      </CardTitle>
                      <p className="text-sm text-muted-foreground mt-1">
                        {selectedTeam.members.length} / {selectedTeam.memberLimit} members
                      </p>
                    </div>
                    {canManage && (
                      <Button size="sm" onClick={() => setShowInvite(true)}>
                        <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Invite Member
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="divide-y divide-border">
                    {selectedTeam.members.map((m) => (
                      <div key={m.id} className="flex items-center gap-3 py-3.5 group">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/40 to-primary/60 flex items-center justify-center text-xs font-bold text-primary-foreground shrink-0">
                          {(m.name || m.email || "?").charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{m.name || m.email}</p>
                          {m.email && m.name !== m.email && (
                            <p className="text-xs text-muted-foreground truncate">{m.email}</p>
                          )}
                        </div>
                        <Badge variant="outline" className={`capitalize ${ROLE_BADGE[m.role]} flex items-center gap-1`}>
                          {ROLE_ICON[m.role]} {m.role}
                        </Badge>
                        {canManage && m.role !== "owner" && (
                          <button
                            onClick={() => removeMember(m.id)}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-destructive/10 hover:text-destructive transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Create team dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Team</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Team Name</label>
              <Input
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="e.g. Acme Research"
                onKeyDown={(e) => e.key === "Enter" && createTeam()}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={createTeam} disabled={submitting || !newTeamName.trim()}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Create Team
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Invite member dialog */}
      <Dialog open={showInvite} onOpenChange={setShowInvite}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite Team Member</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Email Address</label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@example.com"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Role</label>
              <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as "admin" | "member")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member — can view & chat</SelectItem>
                  <SelectItem value="admin">Admin — can also invite & manage docs</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowInvite(false)}>Cancel</Button>
            <Button onClick={inviteMember} disabled={submitting || !inviteEmail.trim()}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Send Invitation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
