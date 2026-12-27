-- What each model said about each made-up case, so a person can see why one did worse, and practice
-- runs: one model alone on the same cases, to learn how to use it. A practice run never switches
-- the model and never sends mail. Still nothing about a person, a message or an address.
ALTER TABLE model_trials ADD COLUMN practice INTEGER NOT NULL DEFAULT 0;
ALTER TABLE model_trials ADD COLUMN answers TEXT;
