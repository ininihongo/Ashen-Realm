CREATE TABLE rooms (
  id TEXT PRIMARY KEY NOT NULL,
  p1 TEXT UNIQUE NOT NULL,
  p2 TEXT UNIQUE NOT NULL,
  revision INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  state TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX rooms_updated ON rooms(updated);
