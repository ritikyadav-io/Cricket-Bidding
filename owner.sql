CREATE TABLE owner_sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE login_limits (bucket INTEGER PRIMARY KEY, attempts INTEGER NOT NULL);
CREATE TABLE hidden_defaults (name_key TEXT PRIMARY KEY);
