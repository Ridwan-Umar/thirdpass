CREATE TABLE IF NOT EXISTS organizers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS organizer_sessions (
  token_hash text PRIMARY KEY,
  organizer_id uuid NOT NULL REFERENCES organizers ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON organizer_sessions(expires_at);
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  event_date date NOT NULL,
  starts_at time NOT NULL,
  ends_at time NOT NULL CHECK (ends_at > starts_at),
  reviews integer NOT NULL CHECK (reviews > 0),
  minutes integer NOT NULL CHECK (minutes > 0),
  request_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Events saved before accounts were introduced remain private until claimed locally.
ALTER TABLE events ADD COLUMN IF NOT EXISTS organizer_id uuid REFERENCES organizers(id);
CREATE INDEX IF NOT EXISTS organizer_events ON events(organizer_id,created_at DESC);
CREATE TABLE IF NOT EXISTS teams (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES events ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL,
  UNIQUE (event_id, name)
);
CREATE TABLE IF NOT EXISTS judges (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES events ON DELETE CASCADE,
  name text NOT NULL,
  available_from time NOT NULL,
  available_until time NOT NULL CHECK (available_until > available_from),
  position integer NOT NULL,
  UNIQUE (event_id, name)
);
CREATE TABLE IF NOT EXISTS event_schedules (
  event_id uuid PRIMARY KEY REFERENCES events ON DELETE CASCADE,
  generated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS judging_visits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES event_schedules ON DELETE CASCADE,
  team_id bigint NOT NULL REFERENCES teams ON DELETE CASCADE,
  judge_id bigint NOT NULL REFERENCES judges ON DELETE CASCADE,
  round integer NOT NULL CHECK (round > 0),
  starts_at time NOT NULL,
  ends_at time NOT NULL CHECK (ends_at > starts_at),
  UNIQUE (team_id, judge_id),
  UNIQUE (team_id, round),
  UNIQUE (team_id, starts_at),
  UNIQUE (judge_id, starts_at)
);
CREATE INDEX IF NOT EXISTS judging_visits_event_time ON judging_visits(event_id, starts_at);
ALTER TABLE judges ADD COLUMN IF NOT EXISTS portal_key uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE teams ADD COLUMN IF NOT EXISTS portal_key uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS judges_portal_key ON judges(portal_key);
CREATE UNIQUE INDEX IF NOT EXISTS teams_portal_key ON teams(portal_key);
ALTER TABLE judging_visits ADD COLUMN IF NOT EXISTS completed_at timestamptz;
ALTER TABLE judging_visits ADD COLUMN IF NOT EXISTS delayed_at timestamptz;
ALTER TABLE judging_visits ADD COLUMN IF NOT EXISTS started_at timestamptz;
ALTER TABLE judges ADD COLUMN IF NOT EXISTS unavailable_from time;
CREATE TABLE IF NOT EXISTS recovery_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES event_schedules ON DELETE CASCADE,
  version text NOT NULL,
  proposal jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX IF NOT EXISTS recovery_plans_event ON recovery_plans(event_id);
