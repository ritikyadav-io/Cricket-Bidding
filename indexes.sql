CREATE INDEX IF NOT EXISTS rooms_dashboard ON rooms(json_extract(body,'$.official'),json_extract(body,'$.created') DESC);
CREATE INDEX IF NOT EXISTS rooms_expiry ON rooms(expires);
CREATE INDEX IF NOT EXISTS squad_created ON squad_members(created);
