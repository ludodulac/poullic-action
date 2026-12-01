CREATE TABLE login_limits (bucket INTEGER PRIMARY KEY, attempts INTEGER NOT NULL CHECK(attempts>=0));
