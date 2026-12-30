-- A protected reclassification changes metadata, not ownership between desks.
-- Protected cases belong exclusively to the reviewer and cannot be released by an admin.
BEGIN;
DROP TRIGGER grievance_department_loop ON "grievances";
CREATE TRIGGER grievance_department_loop
  BEFORE UPDATE OF "departmentId", "routingLocked" ON "grievances"
  FOR EACH ROW
  WHEN (NOT NEW."protectedFiling" AND NOT NEW."sensitive" AND NOT NEW."identityHiding")
  EXECUTE FUNCTION guard_department_loop();
COMMIT;
