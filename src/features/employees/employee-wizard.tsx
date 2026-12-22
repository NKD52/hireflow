"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DuplicateWarningPanel } from "@/features/employees/duplicate-warning-panel";
import type {
  EmployeeFormOptions,
  EnrichedDuplicateMatch,
} from "@/services/employee.service";
import type {
  EmploymentStatus,
  EmploymentType,
  TaskPriority,
  WorkArrangement,
} from "@/types/domain";

interface AdditionalTaskDraft {
  id: string;
  title: string;
  priority: TaskPriority;
  dueDate: string;
}

interface WizardFormState {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  employeeCode: string;
  departmentId: string;
  positionId: string;
  managerId: string;
  employmentType: EmploymentType;
  workArrangement: WorkArrangement;
  joiningDate: string;
  officeLocation: string;
  employmentStatus: Exclude<EmploymentStatus, "archived">;
  startOnboarding: boolean;
  assignedHrId: string;
  onboardingStartDate: string;
  onboardingDueDate: string;
  selectedDocumentTypeIds: string[];
  additionalTasks: AdditionalTaskDraft[];
}

export interface EmployeeWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: EmployeeFormOptions;
  onCreated?: (employeeId: string) => void;
}

const STEPS = [
  { step: 1, title: "Personal Info" },
  { step: 2, title: "Employment" },
  { step: 3, title: "Onboarding" },
  { step: 4, title: "Review & Submit" },
] as const;

function getDefaultState(options: EmployeeFormOptions): WizardFormState {
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const defaultDocIds = options.documentTypes
    .filter((d) => d.isMandatoryDefault)
    .map((d) => d.id);

  return {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    city: "",
    country: "",
    employeeCode: options.nextEmployeeCode,
    departmentId: "",
    positionId: "",
    managerId: "",
    employmentType: "full_time",
    workArrangement: "hybrid",
    joiningDate: due,
    officeLocation: "",
    employmentStatus: "onboarding",
    startOnboarding: true,
    assignedHrId: options.hrReps[0]?.userId ?? "",
    onboardingStartDate: today,
    onboardingDueDate: due,
    selectedDocumentTypeIds: defaultDocIds,
    additionalTasks: [],
  };
}

export function EmployeeWizard({
  open,
  onOpenChange,
  options,
  onCreated,
}: EmployeeWizardProps) {
  const router = useRouter();
  const [step, setStep] = React.useState<number>(1);
  const [form, setForm] = React.useState<WizardFormState>(() =>
    getDefaultState(options),
  );
  const [draftId, setDraftId] = React.useState<string | null>(null);
  const [availableDraft, setAvailableDraft] = React.useState<{
    id: string;
    step: number;
    payload: Partial<WizardFormState>;
    updated_at: string;
  } | null>(null);
  const [savingDraft, setSavingDraft] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [newTaskPriority, setNewTaskPriority] =
    React.useState<TaskPriority>("medium");

  // Duplicate detection state
  const [dupMatches, setDupMatches] = React.useState<EnrichedDuplicateMatch[]>(
    [],
  );
  const [hasBlockingDup, setHasBlockingDup] = React.useState(false);
  const [checkingDups, setCheckingDups] = React.useState(false);
  const [overrideDuplicate, setOverrideDuplicate] = React.useState(false);
  const [duplicateJustification, setDuplicateJustification] =
    React.useState("");
  const [restoringId, setRestoringId] = React.useState<string | null>(null);

  // Load saved draft when dialog opens
  React.useEffect(() => {
    if (!open) return;
    setForm(getDefaultState(options));
    setStep(1);
    setDupMatches([]);
    setHasBlockingDup(false);
    setOverrideDuplicate(false);
    setDuplicateJustification("");
    setDraftId(null);

    let cancelled = false;
    fetch("/api/employees/drafts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.draft) {
          setAvailableDraft(data.draft);
        } else if (!cancelled) {
          setAvailableDraft(null);
        }
      })
      .catch(() => {
        if (!cancelled) setAvailableDraft(null);
      });

    return () => {
      cancelled = true;
    };
  }, [open, options]);

  // Live debounced duplicate detection
  const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
  React.useEffect(() => {
    if (!open) return;
    const hasInput =
      form.email.trim().length >= 4 ||
      form.phone.replace(/\D/g, "").length >= 7 ||
      form.employeeCode.trim().length >= 3 ||
      fullName.length >= 3;

    if (!hasInput) {
      setDupMatches([]);
      setHasBlockingDup(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCheckingDups(true);
      try {
        const res = await fetch("/api/employees/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            email: form.email.trim() || null,
            phone: form.phone.trim() || null,
            employeeCode: form.employeeCode.trim() || null,
            fullName: fullName || null,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setDupMatches(data.matches ?? []);
          setHasBlockingDup(Boolean(data.hasBlocking));
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          // Non-fatal network interruption
        }
      } finally {
        setCheckingDups(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, form.email, form.phone, form.employeeCode, fullName]);

  function updateField<K extends keyof WizardFormState>(
    key: K,
    value: WizardFormState[K],
  ) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "positionId" && typeof value === "string" && value) {
        const reqs = options.positionRequirements
          .filter((pr) => pr.positionId === value)
          .map((pr) => pr.documentTypeId);
        if (reqs.length > 0) {
          next.selectedDocumentTypeIds = reqs;
        }
      }
      return next;
    });
  }

  function resumeDraft() {
    if (!availableDraft) return;
    setForm((prev) => ({
      ...prev,
      ...(availableDraft.payload ?? {}),
    }));
    setStep(Math.min(4, Math.max(1, availableDraft.step || 1)));
    setDraftId(availableDraft.id);
    setAvailableDraft(null);
    toast.success("Draft resumed");
  }

  async function discardDraft() {
    try {
      await fetch("/api/employees/drafts", { method: "DELETE" });
      setAvailableDraft(null);
      setDraftId(null);
      toast.success("Saved draft discarded");
    } catch {
      toast.error("Could not discard draft");
    }
  }

  async function handleSaveDraft() {
    setSavingDraft(true);
    try {
      const res = await fetch("/api/employees/drafts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step,
          payload: form,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? "Failed to save draft");
      }
      const data = await res.json();
      setDraftId(data.draft?.id ?? null);
      toast.success("Draft saved — you can resume anytime");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleRestoreArchived(employeeId: string) {
    setRestoringId(employeeId);
    try {
      const res = await fetch(`/api/employees/${employeeId}/restore`, {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Failed to restore employee");
      }
      toast.success("Archived employee restored");
      onOpenChange(false);
      onCreated?.(employeeId);
      router.push(`/employees/${employeeId}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setRestoringId(null);
    }
  }

  function addCustomTask() {
    const title = newTaskTitle.trim();
    if (title.length < 2) return;
    setForm((prev) => ({
      ...prev,
      additionalTasks: [
        ...prev.additionalTasks,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          priority: newTaskPriority,
          dueDate: prev.onboardingDueDate || prev.joiningDate || "",
        },
      ],
    }));
    setNewTaskTitle("");
  }

  function removeCustomTask(id: string) {
    setForm((prev) => ({
      ...prev,
      additionalTasks: prev.additionalTasks.filter((t) => t.id !== id),
    }));
  }

  function toggleDocumentType(docTypeId: string, checked: boolean) {
    setForm((prev) => ({
      ...prev,
      selectedDocumentTypeIds: checked
        ? Array.from(new Set([...prev.selectedDocumentTypeIds, docTypeId]))
        : prev.selectedDocumentTypeIds.filter((id) => id !== docTypeId),
    }));
  }

  const hasSoftWarnings = !hasBlockingDup && dupMatches.length > 0;
  const duplicateReady =
    !hasBlockingDup &&
    (!hasSoftWarnings ||
      (overrideDuplicate && duplicateJustification.trim().length >= 5));

  function canProceedFromStep(currentStep: number): boolean {
    if (currentStep === 1) {
      return (
        form.firstName.trim().length > 0 &&
        form.lastName.trim().length > 0 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) &&
        !hasBlockingDup
      );
    }
    if (currentStep === 2) {
      return form.employeeCode.trim().length >= 2 && !hasBlockingDup;
    }
    return true;
  }

  async function handleSubmit() {
    if (!duplicateReady) {
      toast.error(
        hasBlockingDup
          ? "Resolve the blocking duplicate before creating this employee."
          : "Provide a justification to override the duplicate warning.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          city: form.city.trim() || null,
          country: form.country.trim() || null,
          employeeCode: form.employeeCode.trim() || null,
          departmentId: form.departmentId || null,
          positionId: form.positionId || null,
          managerId: form.managerId || null,
          employmentType: form.employmentType,
          workArrangement: form.workArrangement,
          joiningDate: form.joiningDate || null,
          officeLocation: form.officeLocation.trim() || null,
          employmentStatus: form.employmentStatus,
          startOnboarding: form.startOnboarding,
          assignedHrId: form.assignedHrId || null,
          onboardingStartDate: form.onboardingStartDate || null,
          onboardingDueDate: form.onboardingDueDate || null,
          selectedDocumentTypeIds: form.selectedDocumentTypeIds,
          additionalTasks: form.additionalTasks.map((t) => ({
            title: t.title,
            priority: t.priority,
            dueDate: t.dueDate || null,
          })),
          overrideDuplicate,
          duplicateJustification: duplicateJustification.trim() || null,
          draftId,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409 && data?.error?.details?.matches) {
          setDupMatches(data.error.details.matches);
          setHasBlockingDup(Boolean(data.error.details.blocking));
        }
        throw new Error(data?.error?.message ?? "Failed to create employee");
      }

      toast.success(
        `${form.firstName.trim()} ${form.lastName.trim()} added successfully`,
      );
      onOpenChange(false);
      onCreated?.(data.employee.id);
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const filteredPositions = form.departmentId
    ? options.positions.filter(
        (p) => !p.departmentId || p.departmentId === form.departmentId,
      )
    : options.positions;

  const selectedDept = options.departments.find(
    (d) => d.id === form.departmentId,
  );
  const selectedPos = options.positions.find((p) => p.id === form.positionId);
  const selectedManager = options.managers.find((m) => m.id === form.managerId);

  return (
    <Dialog open={open} onOpenChange={submitting ? undefined : onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto p-0">
        <div className="border-b border-border px-6 py-4">
          <DialogHeader>
            <DialogTitle>Add Employee</DialogTitle>
            <DialogDescription>
              Create an employee record with live duplicate detection and
              automated onboarding setup.
            </DialogDescription>
          </DialogHeader>

          {/* 4-step flat stepper */}
          <div className="mt-4 grid grid-cols-4 gap-2">
            {STEPS.map((item) => {
              const active = step === item.step;
              const completed = step > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => {
                    if (item.step < step) setStep(item.step);
                  }}
                  className={
                    active
                      ? "flex items-center gap-2 rounded-[6px] border border-accent bg-subtle px-2.5 py-2 text-left text-xs font-medium text-foreground"
                      : completed
                        ? "flex cursor-pointer items-center gap-2 rounded-[6px] border border-border bg-surface px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-subtle"
                        : "flex items-center gap-2 rounded-[6px] border border-border bg-surface px-2.5 py-2 text-left text-xs text-muted-foreground"
                  }
                >
                  <span
                    className={
                      active
                        ? "flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-accent font-mono-tabular text-[11px] font-semibold text-accent-foreground"
                        : completed
                          ? "flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-success text-accent-foreground"
                          : "flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-border bg-subtle font-mono-tabular text-[11px] text-muted-foreground"
                    }
                  >
                    {completed ? <Check className="h-3 w-3" /> : item.step}
                  </span>
                  <span className="truncate">{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 px-6 py-4">
          {availableDraft ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-subtle px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-foreground">
                <FileText className="h-4 w-4 text-accent" />
                <span>
                  You have an unfinished employee draft (Step{" "}
                  {availableDraft.step}).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={discardDraft}
                >
                  Discard
                </Button>
                <Button type="button" size="sm" onClick={resumeDraft}>
                  Resume Draft
                </Button>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-first-name">First name *</Label>
                  <Input
                    id="wiz-first-name"
                    value={form.firstName}
                    onChange={(e) => updateField("firstName", e.target.value)}
                    placeholder="e.g., Bilal"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-last-name">Last name *</Label>
                  <Input
                    id="wiz-last-name"
                    value={form.lastName}
                    onChange={(e) => updateField("lastName", e.target.value)}
                    placeholder="e.g., Mahmood"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-email">Work email *</Label>
                  <Input
                    id="wiz-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="name@northstar-demo.io"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-phone">Phone number</Label>
                  <Input
                    id="wiz-phone"
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="+92-300-5550199"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-city">City</Label>
                  <Input
                    id="wiz-city"
                    value={form.city}
                    onChange={(e) => updateField("city", e.target.value)}
                    placeholder="Lahore"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-country">Country</Label>
                  <Input
                    id="wiz-country"
                    value={form.country}
                    onChange={(e) => updateField("country", e.target.value)}
                    placeholder="Pakistan"
                  />
                </div>
              </div>

              <DuplicateWarningPanel
                matches={dupMatches}
                hasBlocking={hasBlockingDup}
                checking={checkingDups}
                overrideDuplicate={overrideDuplicate}
                onOverrideChange={setOverrideDuplicate}
                justification={duplicateJustification}
                onJustificationChange={setDuplicateJustification}
                onRestoreArchived={handleRestoreArchived}
                restoringId={restoringId}
              />
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-code">Employee ID *</Label>
                  <Input
                    id="wiz-code"
                    value={form.employeeCode}
                    onChange={(e) =>
                      updateField("employeeCode", e.target.value.toUpperCase())
                    }
                    className="font-mono-tabular"
                    placeholder="NS-1121"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-joining">Joining date</Label>
                  <Input
                    id="wiz-joining"
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => updateField("joiningDate", e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Department</Label>
                  <Select
                    value={form.departmentId || "__none__"}
                    onValueChange={(val) =>
                      updateField("departmentId", val === "__none__" ? "" : val)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Unassigned</SelectItem>
                      {options.departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Position / Designation</Label>
                  <Select
                    value={form.positionId || "__none__"}
                    onValueChange={(val) =>
                      updateField("positionId", val === "__none__" ? "" : val)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select position" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Unassigned</SelectItem>
                      {filteredPositions.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Reporting manager</Label>
                  <Select
                    value={form.managerId || "__none__"}
                    onValueChange={(val) =>
                      updateField("managerId", val === "__none__" ? "" : val)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select manager" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {options.managers.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.fullName} ({m.employeeCode})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="wiz-office">Office location</Label>
                  <Input
                    id="wiz-office"
                    value={form.officeLocation}
                    onChange={(e) =>
                      updateField("officeLocation", e.target.value)
                    }
                    placeholder="Lahore HQ"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Employment type</Label>
                  <Select
                    value={form.employmentType}
                    onValueChange={(val) =>
                      updateField("employmentType", val as EmploymentType)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full_time">Full-time</SelectItem>
                      <SelectItem value="part_time">Part-time</SelectItem>
                      <SelectItem value="contract">Contract</SelectItem>
                      <SelectItem value="intern">Intern</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Work arrangement</Label>
                  <Select
                    value={form.workArrangement}
                    onValueChange={(val) =>
                      updateField("workArrangement", val as WorkArrangement)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                      <SelectItem value="onsite">Onsite</SelectItem>
                      <SelectItem value="remote">Remote</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Initial status</Label>
                  <Select
                    value={form.employmentStatus}
                    onValueChange={(val) =>
                      updateField(
                        "employmentStatus",
                        val as Exclude<EmploymentStatus, "archived">,
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="onboarding">Onboarding</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="on_leave">On leave</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DuplicateWarningPanel
                matches={dupMatches}
                hasBlocking={hasBlockingDup}
                checking={checkingDups}
                overrideDuplicate={overrideDuplicate}
                onOverrideChange={setOverrideDuplicate}
                justification={duplicateJustification}
                onJustificationChange={setDuplicateJustification}
                onRestoreArchived={handleRestoreArchived}
                restoringId={restoringId}
              />
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-[8px] border border-border bg-subtle/50 p-3">
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    id="wiz-start-onboarding"
                    checked={form.startOnboarding}
                    onCheckedChange={(checked) =>
                      updateField("startOnboarding", checked === true)
                    }
                  />
                  <div>
                    <Label
                      htmlFor="wiz-start-onboarding"
                      className="cursor-pointer text-sm font-medium"
                    >
                      Automatically launch onboarding workflow
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Creates the onboarding record, 5 default steps, required
                      document slots, and starter tasks.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Assigned HR rep</Label>
                  <Select
                    value={form.assignedHrId || "__none__"}
                    onValueChange={(val) =>
                      updateField("assignedHrId", val === "__none__" ? "" : val)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select HR rep" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Current user</SelectItem>
                      {options.hrReps.map((hr) => (
                        <SelectItem key={hr.userId} value={hr.userId}>
                          {hr.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-ob-start">Onboarding start</Label>
                  <Input
                    id="wiz-ob-start"
                    type="date"
                    value={form.onboardingStartDate}
                    onChange={(e) =>
                      updateField("onboardingStartDate", e.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-ob-due">Target due date</Label>
                  <Input
                    id="wiz-ob-due"
                    type="date"
                    value={form.onboardingDueDate}
                    onChange={(e) =>
                      updateField("onboardingDueDate", e.target.value)
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Required position documents</Label>
                  <span className="tabular-nums text-xs text-muted-foreground">
                    {form.selectedDocumentTypeIds.length} selected
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 rounded-[8px] border border-border bg-subtle/30 p-3 sm:grid-cols-2">
                  {options.documentTypes.map((dt) => {
                    const checked = form.selectedDocumentTypeIds.includes(
                      dt.id,
                    );
                    return (
                      <label
                        key={dt.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-[6px] border border-border bg-surface px-2.5 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(val) =>
                              toggleDocumentType(dt.id, val === true)
                            }
                          />
                          <span className="truncate font-medium text-foreground">
                            {dt.name}
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {dt.category}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Additional onboarding tasks</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="e.g., Grant GitHub & AWS staging access"
                    className="flex-1 min-w-[200px]"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomTask();
                      }
                    }}
                  />
                  <div className="w-[120px]">
                    <Select
                      value={newTaskPriority}
                      onValueChange={(v) =>
                        setNewTaskPriority(v as TaskPriority)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="urgent">Urgent</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addCustomTask}
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>

                {form.additionalTasks.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {form.additionalTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-[6px] border border-border bg-surface px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-foreground">
                          {t.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="capitalize text-muted-foreground">
                            {t.priority}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeCustomTask(t.id)}
                            className="text-muted-foreground hover:text-error cursor-pointer"
                            aria-label={`Remove ${t.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-[8px] border border-border bg-subtle/30 p-3.5 text-xs space-y-1.5">
                  <h4 className="font-semibold text-foreground">
                    Personal Details
                  </h4>
                  <p className="text-muted-foreground">
                    Name:{" "}
                    <span className="font-medium text-foreground">
                      {fullName}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Email:{" "}
                    <span className="font-medium text-foreground">
                      {form.email}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Phone:{" "}
                    <span className="font-medium text-foreground">
                      {form.phone || "—"}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Location:{" "}
                    <span className="font-medium text-foreground">
                      {[form.city, form.country].filter(Boolean).join(", ") ||
                        "—"}
                    </span>
                  </p>
                </div>

                <div className="rounded-[8px] border border-border bg-subtle/30 p-3.5 text-xs space-y-1.5">
                  <h4 className="font-semibold text-foreground">
                    Employment Details
                  </h4>
                  <p className="text-muted-foreground">
                    Employee ID:{" "}
                    <span className="font-mono-tabular font-medium text-foreground">
                      {form.employeeCode}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Department:{" "}
                    <span className="font-medium text-foreground">
                      {selectedDept?.name ?? "Unassigned"}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Position:{" "}
                    <span className="font-medium text-foreground">
                      {selectedPos?.title ?? "Unassigned"}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Manager:{" "}
                    <span className="font-medium text-foreground">
                      {selectedManager?.fullName ?? "None"}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Joining date:{" "}
                    <span className="tabular-nums font-medium text-foreground">
                      {form.joiningDate || "—"}
                    </span>
                  </p>
                </div>
              </div>

              <div className="rounded-[8px] border border-border bg-subtle/30 p-3.5 text-xs space-y-1">
                <h4 className="font-semibold text-foreground">
                  Onboarding Setup
                </h4>
                <p className="text-muted-foreground">
                  Workflow:{" "}
                  <span className="font-medium text-foreground">
                    {form.startOnboarding
                      ? "Auto-start with 5 default steps + 2 starter tasks"
                      : "Manual"}
                  </span>
                </p>
                <p className="text-muted-foreground">
                  Required documents:{" "}
                  <span className="tabular-nums font-medium text-foreground">
                    {form.selectedDocumentTypeIds.length} pre-materialized slots
                  </span>
                </p>
                <p className="text-muted-foreground">
                  Custom tasks:{" "}
                  <span className="tabular-nums font-medium text-foreground">
                    {form.additionalTasks.length}
                  </span>
                </p>
              </div>

              <DuplicateWarningPanel
                matches={dupMatches}
                hasBlocking={hasBlockingDup}
                checking={checkingDups}
                overrideDuplicate={overrideDuplicate}
                onOverrideChange={setOverrideDuplicate}
                justification={duplicateJustification}
                onJustificationChange={setDuplicateJustification}
                onRestoreArchived={handleRestoreArchived}
                restoringId={restoringId}
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-subtle/40 px-6 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={savingDraft || submitting}
            onClick={handleSaveDraft}
          >
            <Save className="h-3.5 w-3.5" />
            {savingDraft ? "Saving..." : "Save Draft"}
          </Button>

          <div className="flex items-center gap-2">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
            ) : null}

            {step < 4 ? (
              <Button
                type="button"
                disabled={!canProceedFromStep(step)}
                onClick={() => setStep((s) => Math.min(4, s + 1))}
              >
                Continue
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting || !duplicateReady}
                onClick={handleSubmit}
              >
                {submitting ? "Creating..." : "Create Employee"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
