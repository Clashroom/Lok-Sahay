ALTER TABLE "grievances"
  ADD COLUMN "previousDepartmentId" TEXT,
  ADD COLUMN "transferStreak" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "routingLocked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "parallelDepartmentIds" TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX "grievances_parallelDepartmentIds_idx" ON "grievances" USING GIN ("parallelDepartmentIds");

-- Four consecutive alternating ownership changes = A -> B -> A -> B -> A.
-- Same-department assignments and parallel work are not transfers.
CREATE FUNCTION guard_department_loop() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."routingLocked" THEN
    IF NOT NEW."routingLocked" THEN
      -- The administrative release starts a fresh routing history.
      NEW."previousDepartmentId" := NULL;
      NEW."transferStreak" := 0;
    ELSIF NEW."departmentId" <> OLD."departmentId" THEN
      RAISE EXCEPTION 'Administrative routing review required';
    END IF;
  ELSIF NEW."departmentId" <> OLD."departmentId" THEN
    NEW."transferStreak" := CASE WHEN NEW."departmentId" = OLD."previousDepartmentId"
      THEN OLD."transferStreak" + 1 ELSE 1 END;
    NEW."previousDepartmentId" := OLD."departmentId";
    IF NEW."transferStreak" >= 4 THEN
      NEW."routingLocked" := true;
      NEW."assignee" := NULL;
      INSERT INTO "notifications" ("id", "grievanceId", "action", "delivery")
        VALUES (gen_random_uuid()::text, NEW.id, 'ROUTING_LOOP', 'disabled');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER grievance_department_loop
  BEFORE UPDATE OF "departmentId", "routingLocked" ON "grievances"
  FOR EACH ROW EXECUTE FUNCTION guard_department_loop();
