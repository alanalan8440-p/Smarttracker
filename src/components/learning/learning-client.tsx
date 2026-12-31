'use client';

import * as React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FlaskConical,
  Loader2,
  Plus,
  Network,
  ShieldCheck,
  Cloud,
  Cpu,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Label, NativeSelect, ProgressBar, Textarea } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { LearningCategory, LearningProgress, LearningTopic } from '@/types/database';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  network: Network,
  'shield-check': ShieldCheck,
  cloud: Cloud,
  cpu: Cpu,
  sparkles: Sparkles,
};

export function LearningHubClient({
  categories,
  initialTopics,
  initialProgress,
}: {
  categories: LearningCategory[];
  initialTopics: LearningTopic[];
  initialProgress: LearningProgress[];
}) {
  const supabase = React.useMemo(() => createClient(), []);
  const [selectedCatId, setSelectedCatId] = React.useState(categories[0]?.id ?? '');
  const [topics, setTopics] = React.useState(initialTopics);
  const [progressMap, setProgressMap] = React.useState<Map<string, LearningProgress>>(() => {
    const m = new Map<string, LearningProgress>();
    for (const p of initialProgress) m.set(p.topic_id, p);
    return m;
  });

  const [editTopic, setEditTopic] = React.useState<LearningTopic | null>(null);
  const [newTopicOpen, setNewTopicOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [editForm, setEditForm] = React.useState({
    status: 'not_started' as 'not_started' | 'in_progress' | 'completed',
    lab_status: 'not_started' as 'not_started' | 'in_progress' | 'completed',
    notes: '',
    resource_url: '',
    project_url: '',
    time_spent_minutes: 0,
  });

  const openEditor = (topic: LearningTopic) => {
    const prog = progressMap.get(topic.id);
    setEditTopic(topic);
    setEditForm({
      status: prog?.status ?? 'not_started',
      lab_status: prog?.lab_status ?? 'not_started',
      notes: prog?.notes ?? '',
      resource_url: prog?.resource_url ?? topic.resource_url ?? '',
      project_url: prog?.project_url ?? topic.project_url ?? '',
      time_spent_minutes: prog?.time_spent_minutes ?? 0,
    });
  };

  const saveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTopic) return;
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');

      const { data, error } = await supabase
        .from('learning_progress')
        .upsert(
          {
            user_id: user.id,
            topic_id: editTopic.id,
            status: editForm.status,
            lab_status: editForm.lab_status,
            notes: editForm.notes.trim(),
            resource_url: editForm.resource_url.trim() || null,
            project_url: editForm.project_url.trim() || null,
            time_spent_minutes: Number(editForm.time_spent_minutes) || 0,
            completed_at: editForm.status === 'completed' ? new Date().toISOString() : null,
          },
          { onConflict: 'user_id,topic_id' }
        )
        .select()
        .single();

      if (error) throw error;
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(editTopic.id, data as LearningProgress);
        return next;
      });
      toast.success(`Updated ${editTopic.title}`);
      setEditTopic(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save progress');
    } finally {
      setSaving(false);
    }
  };

  const quickCycleStatus = async (topic: LearningTopic) => {
    const current = progressMap.get(topic.id)?.status ?? 'not_started';
    const nextStatus =
      current === 'not_started'
        ? 'in_progress'
        : current === 'in_progress'
          ? 'completed'
          : 'not_started';

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from('learning_progress')
        .upsert(
          {
            user_id: user.id,
            topic_id: topic.id,
            status: nextStatus,
            completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
          },
          { onConflict: 'user_id,topic_id' }
        )
        .select()
        .single();
      if (error) throw error;
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(topic.id, data as LearningProgress);
        return next;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const addCustomTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !selectedCatId) return;
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');
      const { data, error } = await supabase
        .from('learning_topics')
        .insert({
          user_id: user.id,
          category_id: selectedCatId,
          title: newTitle.trim(),
          sort_order: topics.filter((t) => t.category_id === selectedCatId).length + 1,
        })
        .select()
        .single();
      if (error) throw error;
      setTopics((prev) => [...prev, data as LearningTopic]);
      setNewTitle('');
      setNewTopicOpen(false);
      toast.success('Topic added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add topic');
    } finally {
      setSaving(false);
    }
  };

  const totalTopics = topics.length;
  const totalCompleted = topics.filter(
    (t) => progressMap.get(t.id)?.status === 'completed'
  ).length;
  const overallPct = totalTopics === 0 ? 0 : Math.round((totalCompleted / totalTopics) * 100);

  const selectedCategory = categories.find((c) => c.id === selectedCatId);
  const categoryTopics = topics.filter((t) => t.category_id === selectedCatId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Technical Learning Hub</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Master Networking, Cybersecurity, Cloud, ML, and AI with labs, notes, and project links.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="default">
            {totalCompleted} / {totalTopics} Topics ({overallPct}%)
          </Badge>
          <Button size="sm" onClick={() => setNewTopicOpen(true)}>
            <Plus className="h-4 w-4" /> Add Topic
          </Button>
        </div>
      </div>

      {/* Category Progress Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {categories.map((cat) => {
          const catTopics = topics.filter((t) => t.category_id === cat.id);
          const done = catTopics.filter((t) => progressMap.get(t.id)?.status === 'completed').length;
          const pct = catTopics.length === 0 ? 0 : Math.round((done / catTopics.length) * 100);
          const Icon = ICON_MAP[cat.icon] ?? BookOpen;
          const active = cat.id === selectedCatId;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCatId(cat.id)}
              className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[#39FF88]/50 bg-[#133622]/60'
                  : 'border-[#232F27] bg-[#161E19] hover:border-[#2E3F34]'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-5 w-5 ${active ? 'text-[#39FF88]' : 'text-[#929B94]'}`} />
                <span className="text-xs font-semibold tabular-nums text-[#39FF88]">{pct}%</span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[#F5F7F5]">{cat.name}</p>
              <p className="mt-0.5 text-[11px] text-[#929B94]">
                {done}/{catTopics.length} completed
              </p>
              <ProgressBar value={pct} className="mt-3 h-1.5" />
            </button>
          );
        })}
      </div>

      {/* Selected Category Topics */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>{selectedCategory?.name ?? 'Topics'}</CardTitle>
            <CardDescription>{selectedCategory?.description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {categoryTopics.length === 0 ? (
            <p className="text-sm text-[#929B94]">No topics in this category yet.</p>
          ) : (
            categoryTopics.map((topic) => {
              const prog = progressMap.get(topic.id);
              const status = prog?.status ?? 'not_started';
              return (
                <div
                  key={topic.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#232F27] bg-[#111713] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => quickCycleStatus(topic)}
                      className="mt-0.5 shrink-0 cursor-pointer"
                      aria-label={`Toggle status for ${topic.title}`}
                      title="Click to cycle status"
                    >
                      {status === 'completed' ? (
                        <CheckCircle2 className="h-5 w-5 text-[#39FF88]" />
                      ) : status === 'in_progress' ? (
                        <Clock className="h-5 w-5 text-[#F5B942]" />
                      ) : (
                        <Circle className="h-5 w-5 text-[#656E67]" />
                      )}
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F5F7F5]">{topic.title}</span>
                        <Badge
                          variant={
                            status === 'completed'
                              ? 'default'
                              : status === 'in_progress'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {status.replace('_', ' ')}
                        </Badge>
                        {prog?.lab_status === 'completed' && (
                          <Badge variant="soft">
                            <FlaskConical className="h-3 w-3" /> Lab Done
                          </Badge>
                        )}
                      </div>
                      {prog?.notes && (
                        <p className="mt-1 line-clamp-2 text-xs text-[#929B94]">{prog.notes}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#929B94]">
                        {prog?.time_spent_minutes ? (
                          <span>{prog.time_spent_minutes} min studied</span>
                        ) : null}
                        {prog?.resource_url && (
                          <a
                            href={prog.resource_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#39FF88] hover:underline"
                          >
                            Resource <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {prog?.project_url && (
                          <a
                            href={prog.project_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#A3FFBF] hover:underline"
                          >
                            Project <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openEditor(topic)}>
                    Notes & Lab
                  </Button>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Edit Topic Progress Dialog */}
      <Dialog open={Boolean(editTopic)} onOpenChange={(o) => !o && setEditTopic(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTopic?.title}</DialogTitle>
            <DialogDescription>
              Update study status, practical lab progress, notes, and resource/project URLs.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveProgress} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tp-status">Topic Status</Label>
                <NativeSelect
                  id="tp-status"
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      status: e.target.value as 'not_started' | 'in_progress' | 'completed',
                    })
                  }
                >
                  <option value="not_started">Not Started</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tp-lab">Practical Lab</Label>
                <NativeSelect
                  id="tp-lab"
                  value={editForm.lab_status}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      lab_status: e.target.value as 'not_started' | 'in_progress' | 'completed',
                    })
                  }
                >
                  <option value="not_started">Not Started</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tp-mins">Time Spent (minutes)</Label>
              <Input
                id="tp-mins"
                type="number"
                min={0}
                value={editForm.time_spent_minutes}
                onChange={(e) =>
                  setEditForm({ ...editForm, time_spent_minutes: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tp-res">Learning Resource URL</Label>
              <Input
                id="tp-res"
                type="url"
                value={editForm.resource_url}
                onChange={(e) => setEditForm({ ...editForm, resource_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tp-proj">Project / Lab Repo URL</Label>
              <Input
                id="tp-proj"
                type="url"
                value={editForm.project_url}
                onChange={(e) => setEditForm({ ...editForm, project_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tp-notes">Notes</Label>
              <Textarea
                id="tp-notes"
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                placeholder="Key concepts, commands, architecture notes..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditTopic(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Progress
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Topic Dialog */}
      <Dialog open={newTopicOpen} onOpenChange={setNewTopicOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Custom Topic</DialogTitle>
            <DialogDescription>
              Add a topic to {selectedCategory?.name ?? 'this category'}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={addCustomTopic} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-topic-title">Topic Title</Label>
              <Input
                id="new-topic-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., BGP Routing Basics"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setNewTopicOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Topic
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

