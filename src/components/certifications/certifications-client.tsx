'use client';

import * as React from 'react';
import {
  Award,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { certificationSchema } from '@/lib/validation/schemas';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Label, NativeSelect, ProgressBar, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/primitives';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  CertificationRecord,
  CertificationStatus,
  ExamBookingStatus,
} from '@/types/database';

const STATUS_LABELS: Record<CertificationStatus, string> = {
  not_started: 'Not Started',
  learning: 'Learning',
  preparing: 'Preparing',
  exam_scheduled: 'Exam Scheduled',
  passed: 'Passed',
  failed: 'Failed',
};

const BOOKING_LABELS: Record<ExamBookingStatus, string> = {
  not_booked: 'Not Booked',
  voucher_ready: 'Voucher Ready',
  booked: 'Booked',
  rescheduled: 'Rescheduled',
  completed: 'Completed',
};

function emptyCertForm() {
  return {
    name: '',
    code: '',
    organization: '',
    official_exam_url: '',
    status: 'not_started' as CertificationStatus,
    target_date: '',
    progress_percent: 0,
    exam_booking_status: 'not_booked' as ExamBookingStatus,
    exam_result: '',
    result_verified: false,
    credential_url: '',
    completion_date: '',
    notes: '',
  };
}

export function CertificationsClient({
  initialCertifications,
}: {
  initialCertifications: CertificationRecord[];
}) {
  const supabase = React.useMemo(() => createClient(), []);
  const [certs, setCerts] = React.useState(initialCertifications);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CertificationRecord | null>(null);
  const [form, setForm] = React.useState(emptyCertForm);
  const [saving, setSaving] = React.useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyCertForm());
    setDialogOpen(true);
  };

  const openEdit = (cert: CertificationRecord) => {
    setEditing(cert);
    setForm({
      name: cert.name,
      code: cert.code,
      organization: cert.organization,
      official_exam_url: cert.official_exam_url ?? '',
      status: cert.status,
      target_date: cert.target_date ?? '',
      progress_percent: cert.progress_percent,
      exam_booking_status: cert.exam_booking_status,
      exam_result: cert.exam_result ?? '',
      result_verified: cert.result_verified,
      credential_url: cert.credential_url ?? '',
      completion_date: cert.completion_date ?? '',
      notes: cert.notes,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = certificationSchema.safeParse({
      ...form,
      target_date: form.target_date || null,
      completion_date: form.completion_date || null,
      exam_result: form.exam_result || null,
      official_exam_url: form.official_exam_url || null,
      credential_url: form.credential_url || null,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Validation failed');
      return;
    }

    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');

      if (editing) {
        const { data, error } = await supabase
          .from('certification_records')
          .update(parsed.data)
          .eq('id', editing.id)
          .eq('user_id', user.id)
          .select()
          .single();
        if (error) throw error;
        setCerts((prev) =>
          prev.map((c) => (c.id === editing.id ? (data as CertificationRecord) : c))
        );
        toast.success('Certification updated');
      } else {
        const { data, error } = await supabase
          .from('certification_records')
          .insert({ user_id: user.id, ...parsed.data })
          .select()
          .single();
        if (error) throw error;
        setCerts((prev) => [...prev, data as CertificationRecord]);
        toast.success('Certification goal added');
      }
      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const passedCount = certs.filter((c) => c.status === 'passed' && c.result_verified).length;
  const avgProgress =
    certs.length === 0
      ? 0
      : Math.round(certs.reduce((acc, c) => acc + c.progress_percent, 0) / certs.length);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Certifications</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Track industry credentials. Certifications are only marked Passed after you verify an
            exam result and completion date.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add Certification
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs text-[#929B94]">Tracked Certifications</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{certs.length}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#929B94]">Verified Passed</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#39FF88]">{passedCount}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#929B94]">Average Preparation Progress</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{avgProgress}%</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {certs.map((cert) => (
          <Card key={cert.id} className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#133622] text-[#39FF88]">
                  <Award className="h-5 w-5" />
                </div>
                <Badge
                  variant={
                    cert.status === 'passed'
                      ? 'default'
                      : cert.status === 'failed'
                        ? 'error'
                        : cert.status === 'exam_scheduled' || cert.status === 'preparing'
                          ? 'warning'
                          : 'secondary'
                  }
                >
                  {STATUS_LABELS[cert.status]}
                </Badge>
              </div>

              <h2 className="mt-4 text-base font-semibold text-[#F5F7F5]">
                {cert.code ? `${cert.code} — ` : ''}
                {cert.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#929B94]">{cert.organization}</p>

              <div className="mt-4 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#929B94]">Preparation</span>
                  <span className="font-semibold tabular-nums text-[#39FF88]">
                    {cert.progress_percent}%
                  </span>
                </div>
                <ProgressBar value={cert.progress_percent} />
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-[#929B94]">
                <div className="flex items-center justify-between">
                  <span>Exam booking</span>
                  <span className="text-[#F5F7F5]">{BOOKING_LABELS[cert.exam_booking_status]}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> Target date
                  </span>
                  <span className="tabular-nums text-[#F5F7F5]">
                    {cert.target_date || 'Not set'}
                  </span>
                </div>
                {cert.status === 'passed' && cert.result_verified && (
                  <div className="flex items-center gap-1.5 pt-1 text-[#39FF88]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Verified Passed ({cert.completion_date})</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#232F27] pt-3">
              <div className="flex items-center gap-3 text-xs">
                {cert.official_exam_url && (
                  <a
                    href={cert.official_exam_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#39FF88] hover:underline"
                  >
                    Official Page <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {cert.credential_url && (
                  <a
                    href={cert.credential_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#A3FFBF] hover:underline"
                  >
                    Credential <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => openEdit(cert)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Update ${editing.code || editing.name}` : 'Add Certification'}</DialogTitle>
            <DialogDescription>
              Passed status strictly requires checking result verification and providing completion date.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cert-name">Certification Name</Label>
                <Input
                  id="cert-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-code">Exam Code</Label>
                <Input
                  id="cert-code"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="AZ-104"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-org">Issuing Organization</Label>
                <Input
                  id="cert-org"
                  required
                  value={form.organization}
                  onChange={(e) => setForm({ ...form, organization: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-status">Status</Label>
                <NativeSelect
                  id="cert-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as CertificationStatus })
                  }
                >
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-book">Exam Booking Status</Label>
                <NativeSelect
                  id="cert-book"
                  value={form.exam_booking_status}
                  onChange={(e) =>
                    setForm({ ...form, exam_booking_status: e.target.value as ExamBookingStatus })
                  }
                >
                  {Object.entries(BOOKING_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-progress">Preparation Progress (%)</Label>
                <Input
                  id="cert-progress"
                  type="number"
                  min={0}
                  max={100}
                  value={form.progress_percent}
                  onChange={(e) =>
                    setForm({ ...form, progress_percent: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-target">Exam Target Date</Label>
                <Input
                  id="cert-target"
                  type="date"
                  value={form.target_date}
                  onChange={(e) => setForm({ ...form, target_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cert-url">Official Exam URL</Label>
                <Input
                  id="cert-url"
                  type="url"
                  value={form.official_exam_url}
                  onChange={(e) => setForm({ ...form, official_exam_url: e.target.value })}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#232F27] bg-[#111713] px-3 py-2.5 sm:col-span-2">
                <div>
                  <p className="text-xs font-medium text-[#F5F7F5]">Verify official exam result</p>
                  <p className="text-[11px] text-[#929B94]">
                    Required before marking a certification as Passed.
                  </p>
                </div>
                <Switch
                  checked={form.result_verified}
                  onCheckedChange={(v) => setForm({ ...form, result_verified: v })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-comp">Completion Date</Label>
                <Input
                  id="cert-comp"
                  type="date"
                  value={form.completion_date}
                  onChange={(e) => setForm({ ...form, completion_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-result">Exam Score / Result</Label>
                <Input
                  id="cert-result"
                  value={form.exam_result}
                  onChange={(e) => setForm({ ...form, exam_result: e.target.value })}
                  placeholder="e.g., 865 / 1000"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cert-cred">Credential URL</Label>
                <Input
                  id="cert-cred"
                  type="url"
                  value={form.credential_url}
                  onChange={(e) => setForm({ ...form, credential_url: e.target.value })}
                  placeholder="https://learn.microsoft.com/..."
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cert-notes">Notes</Label>
                <Textarea
                  id="cert-notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Certification
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

