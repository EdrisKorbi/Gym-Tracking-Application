-- ==========================================================================
-- BLOCK 1: Create Exercise Catalog Table
-- ==========================================================================
CREATE TABLE exercise_catalog (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    muscle_group VARCHAR(50) NOT NULL,
    equipment VARCHAR(50) NOT NULL,
    default_sets INT NOT NULL DEFAULT 3,
    default_reps INT NOT NULL DEFAULT 10
);

-- ==========================================================================
-- BLOCK 2: Create Indexes for High-Performance Querying
-- ==========================================================================
CREATE INDEX idx_exercise_catalog_muscle_group ON exercise_catalog(muscle_group);