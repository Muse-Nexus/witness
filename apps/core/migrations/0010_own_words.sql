-- 1 for something the person said themself (a good thing they told an assistant, SPEC §9,
-- witness_told). Shown as "You said", never as words someone said to them.
ALTER TABLE items ADD COLUMN own INTEGER NOT NULL DEFAULT 0;
