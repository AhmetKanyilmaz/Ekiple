# Shift Invariant Hardening Design

## Intent

Harden two shift invariants that can currently leave a valid workflow in an
inconsistent state:

- An automatically-created support assignment for an overnight shift must
  remain active through the shift's local end date so the employee can check
  out at the target branch after midnight.
- A scheduled shift with an existing attendance session must not be cancelled.

The goal is a narrow production-safety improvement with explicit database
regression coverage, not a broader shift-planning redesign.

## Non-goals

- Editing or rescheduling existing shifts.
- Changing manually-created employee branch assignments.
- Adding an administrative override for cancelling a started shift.
- Reworking attendance correction workflows.

## Approaches considered

### RPC-only guards

Update the shift command functions only. This is smaller, but a future write
path could bypass the cancellation rule.

### RPC and trigger defense in depth — selected

Correct the support-assignment date produced by the shift creation command.
Reject cancellation of a shift with attendance in the command RPC for a stable,
actionable error, and enforce the same invariant in the shift update trigger so
all database write paths remain protected.

This matches the repository's existing defense-in-depth design.

## Design

- Add a forward-only migration; do not edit published migrations.
- Replace `create_shift_assignment` so the automatic support assignment ends on
  the shift's organization-local end date, including overnight shifts.
- Replace or extend the shift update validation trigger so a transition from
  `SCHEDULED` to `CANCELLED` is rejected when an attendance session references
  the shift.
- Keep the command-level check in `cancel_shift_assignment` to return a clear
  domain error before attempting the update.
- Map the new database error to the existing conflict response convention if
  the current API mapping does not already handle it.
- Add pgTAP regression cases for overnight support coverage and cancellation
  after attendance starts.
- Update the shift rules documentation to reflect the enforced behavior.

## Verification

- Run the focused shift-planning pgTAP test and attendance test if affected.
- Run the full database test suite.
- Run the relevant web unit/type checks and the repository quality gate when
  practical.
