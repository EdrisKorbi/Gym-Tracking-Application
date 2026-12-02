-- ==========================================================================
-- BLOCK 1: Bulk Insert Foundational Exercise Catalog
-- ==========================================================================
-- Using a single INSERT statement with multiple VALUES is highly optimized in PostgreSQL.

INSERT INTO exercise_catalog (id, name, muscle_group, equipment, default_sets, default_reps)
VALUES
    -- Chest
    (gen_random_uuid(), 'Barbell Bench Press', 'Chest', 'Barbell', 4, 8),
    (gen_random_uuid(), 'Incline Dumbbell Press', 'Chest', 'Dumbbell', 3, 10),
    (gen_random_uuid(), 'Weighted Chest Dips', 'Chest', 'Bodyweight', 3, 10),
    (gen_random_uuid(), 'Cable Chest Fly', 'Chest', 'Cable', 3, 12),
    (gen_random_uuid(), 'Machine Chest Press', 'Chest', 'Machine', 3, 10),

    -- Back
    (gen_random_uuid(), 'Conventional Deadlift', 'Back', 'Barbell', 3, 5),
    (gen_random_uuid(), 'Pendlay Barbell Row', 'Back', 'Barbell', 4, 8),
    (gen_random_uuid(), 'Weighted Pull-Ups', 'Back', 'Bodyweight', 4, 8),
    (gen_random_uuid(), 'Lat Pulldown', 'Back', 'Cable', 3, 10),
    (gen_random_uuid(), 'Chest-Supported Row', 'Back', 'Machine', 3, 10),
    (gen_random_uuid(), 'Seated Cable Row', 'Back', 'Cable', 3, 12),

    -- Shoulders
    (gen_random_uuid(), 'Overhead Barbell Press', 'Shoulders', 'Barbell', 4, 8),
    (gen_random_uuid(), 'Seated Dumbbell Shoulder Press', 'Shoulders', 'Dumbbell', 3, 10),
    (gen_random_uuid(), 'Cable Lateral Raises', 'Shoulders', 'Cable', 4, 15),
    (gen_random_uuid(), 'Dumbbell Lateral Raises', 'Shoulders', 'Dumbbell', 4, 15),
    (gen_random_uuid(), 'Rear Delt Rope Face Pulls', 'Shoulders', 'Cable', 3, 15),

    -- Legs
    (gen_random_uuid(), 'Barbell Back Squat', 'Legs', 'Barbell', 4, 6),
    (gen_random_uuid(), 'Romanian Deadlift', 'Legs', 'Barbell', 3, 8),
    (gen_random_uuid(), 'Hack Squat', 'Legs', 'Machine', 3, 10),
    (gen_random_uuid(), 'Leg Press', 'Legs', 'Machine', 3, 10),
    (gen_random_uuid(), 'Bulgarian Split Squat', 'Legs', 'Dumbbell', 3, 10),
    (gen_random_uuid(), 'Seated Hamstring Curl', 'Legs', 'Machine', 3, 12),
    (gen_random_uuid(), 'Leg Extension', 'Legs', 'Machine', 3, 12),
    (gen_random_uuid(), 'Standing Calf Raise', 'Legs', 'Machine', 4, 15),

    -- Arms & Core
    (gen_random_uuid(), 'EZ-Bar Bicep Curl', 'Arms', 'Barbell', 3, 10),
    (gen_random_uuid(), 'Incline Dumbbell Curl', 'Arms', 'Dumbbell', 3, 12),
    (gen_random_uuid(), 'Hammer Curls', 'Arms', 'Dumbbell', 3, 12),
    (gen_random_uuid(), 'Rope Tricep Pushdown', 'Arms', 'Cable', 3, 12),
    (gen_random_uuid(), 'Overhead Cable Tricep Extension', 'Arms', 'Cable', 3, 12),
    (gen_random_uuid(), 'Hanging Leg Raises', 'Core', 'Bodyweight', 3, 15),
    (gen_random_uuid(), 'Cable Crunch', 'Core', 'Cable', 3, 15);