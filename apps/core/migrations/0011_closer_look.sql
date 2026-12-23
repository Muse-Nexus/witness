-- When the person turned on the closer look for everyday kindness (SPEC §6), or NULL while it
-- is off. Collectors use the time too: nothing from before it is sent for a closer look.
ALTER TABLE users ADD COLUMN closer_look_since INTEGER;
