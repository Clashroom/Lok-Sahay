# Lok Sahay — demo staff directory

Use **Authority Login** with the portal ID below. All listed passwords are `demo`. These credentials are for local demonstrations only. The three staff titles share department-level officer permissions; the supervisor and senior officer are not district administrators.

| Code | Department | Duty officer | Supervisor | Senior officer | Password |
| --- | --- | --- | --- | --- | --- |
| D001 | Public Works Department | `OFF-ROADS-01` | `SUP-D001-01` | `SR-D001-01` | `demo` |
| D002 | Water Supply Department | `OFF-NANDED-01` | `SUP-D002-01` | `SR-D002-01` | `demo` |
| D003 | Sanitation Department | `OFF-D003-01` | `SUP-D003-01` | `SR-D003-01` | `demo` |
| D004 | Public Health Department | `OFF-D004-01` | `SUP-D004-01` | `SR-D004-01` | `demo` |
| D005 | Electricity Distribution Department | `OFF-D005-01` | `SUP-D005-01` | `SR-D005-01` | `demo` |
| D006 | Revenue Department | `OFF-D006-01` | `SUP-D006-01` | `SR-D006-01` | `demo` |
| D007 | Rural Development Department | `OFF-D007-01` | `SUP-D007-01` | `SR-D007-01` | `demo` |
| D008 | Municipal Administration | `OFF-D008-01` | `SUP-D008-01` | `SR-D008-01` | `demo` |
| D009 | Women and Child Development Department | `OFF-D009-01` | `SUP-D009-01` | `SR-D009-01` | `demo` |
| D010 | Social Justice Department | `OFF-D010-01` | `SUP-D010-01` | `SR-D010-01` | `demo` |
| D011 | Education Department | `OFF-D011-01` | `SUP-D011-01` | `SR-D011-01` | `demo` |
| D012 | Transport Department | `OFF-D012-01` | `SUP-D012-01` | `SR-D012-01` | `demo` |
| D013 | Agriculture Department | `OFF-D013-01` | `SUP-D013-01` | `SR-D013-01` | `demo` |
| D014 | Animal Husbandry Department | `OFF-D014-01` | `SUP-D014-01` | `SR-D014-01` | `demo` |
| D015 | Food and Civil Supplies Department | `OFF-D015-01` | `SUP-D015-01` | `SR-D015-01` | `demo` |
| D016 | Police / Public Safety Liaison | `OFF-D016-01` | `SUP-D016-01` | `SR-D016-01` | `demo` |
| D017 | District Women Support Cell | `OFF-D017-01` | `SUP-D017-01` | `SR-D017-01` | `demo` |
| D018 | District Child Protection Unit | `OFF-D018-01` | `SUP-D018-01` | `SR-D018-01` | `demo` |
| D019 | Disaster Management Cell | `OFF-D019-01` | `SUP-D019-01` | `SR-D019-01` | `demo` |
| D020 | District Grievance Coordination Cell | `OFF-D020-01` | `SUP-D020-01` | `SR-D020-01` | `demo` |
| D021 | Road Inspection Cell | `OFF-D021-01` | `SUP-D021-01` | `SR-D021-01` | `demo` |
| D022 | Water Operations Cell | `OFF-D022-01` | `SUP-D022-01` | `SR-D022-01` | `demo` |
| D023 | Sewer Maintenance Cell | `OFF-D023-01` | `SUP-D023-01` | `SR-D023-01` | `demo` |
| D024 | Urban Forestry Cell | `OFF-D024-01` | `SUP-D024-01` | `SR-D024-01` | `demo` |
| D025 | Accessibility Cell | `OFF-D025-01` | `SUP-D025-01` | `SR-D025-01` | `demo` |
| D026 | Health Inspection Cell | `OFF-D026-01` | `SUP-D026-01` | `SR-D026-01` | `demo` |
| D027 | Digital Services Cell | `OFF-D027-01` | `SUP-D027-01` | `SR-D027-01` | `demo` |
| D028 | Traffic Engineering Cell | `OFF-D028-01` | `SUP-D028-01` | `SR-D028-01` | `demo` |

| Special desk | Portal ID | Password |
| --- | --- | --- |
| Additional Public Works officer (D001) | `PMC-JE-1042` | `demo` |
| District administrator | `ADM-NANDED-01` | `demo` |
| Protected case reviewer | `REV-NANDED-01` | `demo` |

The protected case reviewer requires the connected portal; it is not available in local preview mode. Existing accounts may have a changed password: the staff-only seed does not reset passwords.

## Testing the workflow

From [Backend](./Backend), apply `npx prisma migrate deploy`, run `npm run db:generate` with the server stopped, then `npm run db:seed-staff`. This adds missing demo accounts without resetting existing passwords or grievances. Use the connected portal for database-backed permissions, notifications and loop detection.

- **Department Reassign** changes primary ownership. Choose a target department and optionally one of its staff members.
- **Assign More Department** adds a separate task without transferring the grievance. The assisting desk completes its task; the primary desk handles final resolution.
- **Routing loop**: transfer a routine case from Roads to Water, back to Roads, then repeat. The fourth transfer locks departmental access. The administrator opens the alert and assigns a department to release the case. Parallel tasks and changes within one department do not count as transfers.
- Protected cases stay on the restricted reviewer desk.
- **Case Memory → Repair history:** Open a Water Supply case as `OFF-NANDED-01`. Reports linked to one incident count once. A separate leak at the same pipe after a citizen-confirmed repair can prompt a preventive inspection suggestion, not a diagnosis. To compare both scenarios with temporary cases, run `node --test --test-skip-pattern="^T" scripts/phase3-suite.test.cjs` from [Backend](./Backend). The check also covers a repair reported by staff but not confirmed by the citizen.
- **Escalation:** Water Supply duty officer `OFF-NANDED-01` → supervisor `SUP-D002-01` → senior officer `SR-D002-01`. Escalated primary work is restricted to the assigned officer and admin. High/critical disputes require approval by `ADM-NANDED-01` before the next assignment. Run `npm run demo:escalation` in [Backend](./Backend) for the simulated-clock check.
