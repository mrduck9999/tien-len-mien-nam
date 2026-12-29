CREATE TABLE rooms (code TEXT PRIMARY KEY, rev INTEGER NOT NULL, state TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX rooms_updated ON rooms(updated);
