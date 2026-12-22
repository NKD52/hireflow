"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  OrgRole,
  WorkArrangement,
} from "@/types/domain";

export interface EditableEmployeeData {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  city: string | null;
  country: string | null;
  officeLocation: string | null;
  departmentId: string | null;
  positionId: string | null;
  managerId: string | null;
  employmentType: EmploymentType;
  workArrangement: WorkArrangement;
  joiningDate: string | null;
  employmentStatus: EmploymentStatus;
}

export interface EmployeeEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: EditableEmployeeData | null;
  role: OrgRole;
  options: EmployeeFormOptions;
  onUpdated?: () => void;
}

export function EmployeeEditDialog({
  open,
  onOpenChange,
  employee,
  role,
  options,
  onUpdated,
}: EmployeeEditDialogProps) {
  const router = useRouter();
  const isSelfOnly = role === "employee";

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [employeeCode, setEmployeeCode] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [city, setCity] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [officeLocation, setOfficeLocation] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [positionId, setPositionId] = React.useState("");
  const [managerId, setManagerId] = React.useState("");
  const [employmentType, setEmploymentType] =
    React.useState<EmploymentType>("full_time");
  const [workArrangement, setWorkArrangement] =
    React.useState<WorkArrangement>("hybrid");
  const [joiningDate, setJoiningDate] = React.useState("");
  const [employmentStatus, setEmploymentStatus] =
    React.useState<EmploymentStatus>("active");

  const [dupMatches, setDupMatches] = React.useState<EnrichedDuplicateMatch[]>(
    [],
  );
  const [hasBlockingDup, setHasBlockingDup] = React.useState(false);
  const [checkingDups, setCheckingDups] = React.useState(false);
  const [overrideDuplicate, setOverrideDuplicate] = React.useState(false);
  const [duplicateJustification, setDuplicateJustification] =
    React.useState("");
  const [restoringId, setRestoringId] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open || !employee) return;
    setFirstName(employee.firstName);
    setLastName(employee.lastName);
    setEmail(employee.email);
    setEmployeeCode(employee.employeeCode);
    setPhone(employee.phone ?? "");
    setCity(employee.city ?? "");
    setCountry(employee.country ?? "");
    setOfficeLocation(employee.officeLocation ?? "");
    setDepartmentId(employee.departmentId ?? "");
    setPositionId(employee.positionId ?? "");
    setManagerId(employee.managerId ?? "");
    setEmploymentType(employee.employmentType);
    setWorkArrangement(employee.workArrangement);
    setJoiningDate(employee.joiningDate ?? "");
    setEmploymentStatus(employee.employmentStatus);
    setDupMatches([]);
    setHasBlockingDup(false);
    setOverrideDuplicate(false);
    setDuplicateJustification("");
  }, [open, employee]);

  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

  React.useEffect(() => {
    if (!open || !employee || isSelfOnly) return;

    const changed =
      email.trim().toLowerCase() !== employee.email.trim().toLowerCase() ||
      employeeCode.trim().toUpperCase() !==
        employee.employeeCode.trim().toUpperCase() ||
      phone.trim() !== (employee.phone ?? "").trim() ||
      fullName.toLowerCase() !==
        `${employee.firstName} ${employee.lastName}`.trim().toLowerCase();

    if (!changed) {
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
            email: email.trim() || null,
            phone: phone.trim() || null,
            employeeCode: employeeCode.trim() || null,
            fullName: fullName || null,
            excludeId: employee.id,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setDupMatches(data.matches ?? []);
          setHasBlockingDup(Boolean(data.hasBlocking));
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          // ignore transient abort
        }
      } finally {
        setCheckingDups(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, employee, isSelfOnly, email, employeeCode, phone, fullName]);

  if (!employee) return null;

  const positionChanged =
    !isSelfOnly &&
    positionId !== (employee.positionId ?? "") &&
    positionId !== "";

  const hasSoftWarnings = !hasBlockingDup && dupMatches.length > 0;
  const canSave =
    isSelfOnly ||
    (!hasBlockingDup &&
      (!hasSoftWarnings ||
        (overrideDuplicate && duplicateJustification.trim().length >= 5)));

  async function handleRestoreArchived(targetId: string) {
    setRestoringId(targetId);
    try {
      const res = await fetch(`/api/employees/${targetId}/restore`, {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Failed to restore employee");
      }
      toast.success("Archived employee restored");
      onOpenChange(false);
      onUpdated?.();
      router.push(`/employees/${targetId}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setRestoringId(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!employee || !canSave) return;

    setSubmitting(true);
    try {
      const payload = isSelfOnly
        ? {
            phone: phone.trim() || null,
            city: city.trim() || null,
            country: country.trim() || null,
            officeLocation: officeLocation.trim() || null,
          }
        : {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim(),
            employeeCode: employeeCode.trim().toUpperCase(),
            phone: phone.trim() || null,
            city: city.trim() || null,
            country: country.trim() || null,
            officeLocation: officeLocation.trim() || null,
            departmentId: departmentId || null,
            positionId: positionId || null,
            managerId: managerId || null,
            employmentType,
            workArrangement,
            joiningDate: joiningDate || null,
            employmentStatus,
            overrideDuplicate,
            duplicateJustification: duplicateJustification.trim() || null,
          };

      const res = await fetch(`/api/employees/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409 && data?.error?.details?.matches) {
          setDupMatches(data.error.details.matches);
          setHasBlockingDup(Boolean(data.error.details.blocking));
        }
        throw new Error(data?.error?.message ?? "Failed to update employee");
      }

      toast.success("Employee profile updated");
      onOpenChange(false);
      onUpdated?.();
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={submitting ? undefined : onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isSelfOnly ? "Update Contact Details" : "Edit Employee"}
          </DialogTitle>
          <DialogDescription>
            {isSelfOnly
              ? "You can update your personal contact and location details."
              : `Editing ${employee.firstName} ${employee.lastName} (${employee.employeeCode}). Duplicate detection runs automatically excluding this record.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          {!isSelfOnly ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-first-name">First name *</Label>
                  <Input
                    id="edit-first-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-last-name">Last name *</Label>
                  <Input
                    id="edit-last-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-email">Work email *</Label>
                  <Input
                    id="edit-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-code">Employee ID *</Label>
                  <Input
                    id="edit-code"
                    value={employeeCode}
                    onChange={(e) =>
                      setEmployeeCode(e.target.value.toUpperCase())
                    }
                    className="font-mono-tabular"
                    required
                  />
                </div>
              </div>
            </>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-phone">Phone</Label>
              <Input
                id="edit-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-office">Office location</Label>
              <Input
                id="edit-office"
                value={officeLocation}
                onChange={(e) => setOfficeLocation(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-city">City</Label>
              <Input
                id="edit-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-country">Country</Label>
              <Input
                id="edit-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />
            </div>
          </div>

          {!isSelfOnly ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Department</Label>
                  <Select
                    value={departmentId || "__none__"}
                    onValueChange={(v) =>
                      setDepartmentId(v === "__none__" ? "" : v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Unassigned" />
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
                  <Label>Position</Label>
                  <Select
                    value={positionId || "__none__"}
                    onValueChange={(v) =>
                      setPositionId(v === "__none__" ? "" : v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Unassigned" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Unassigned</SelectItem>
                      {options.positions.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {positionChanged ? (
                <div className="flex items-start gap-2 rounded-[6px] border border-border bg-subtle/50 px-3 py-2 text-xs text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>
                    Changing position non-destructively recalculates required
                    documents and onboarding progress without deleting any
                    previously uploaded files.
                  </span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Reporting manager</Label>
                  <Select
                    value={managerId || "__none__"}
                    onValueChange={(v) =>
                      setManagerId(v === "__none__" ? "" : v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="None" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {options.managers
                        .filter((m) => m.id !== employee.id)
                        .map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.fullName} ({m.employeeCode})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-joining">Joining date</Label>
                  <Input
                    id="edit-joining"
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <Select
                    value={employmentType}
                    onValueChange={(v) =>
                      setEmploymentType(v as EmploymentType)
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
                  <Label>Arrangement</Label>
                  <Select
                    value={workArrangement}
                    onValueChange={(v) =>
                      setWorkArrangement(v as WorkArrangement)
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
                  <Label>Status</Label>
                  <Select
                    value={employmentStatus}
                    onValueChange={(v) =>
                      setEmploymentStatus(v as EmploymentStatus)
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
                      <SelectItem value="archived">Archived</SelectItem>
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
            </>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !canSave}>
              {submitting ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
