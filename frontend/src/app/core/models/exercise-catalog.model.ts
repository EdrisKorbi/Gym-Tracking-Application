// ==========================================================================
// BLOCK 1: Strict Domain Union Types
// ==========================================================================
export type MuscleGroup = 'Chest' | 'Back' | 'Shoulders' | 'Legs' | 'Arms' | 'Core';

export type EquipmentType = 'Barbell' | 'Dumbbell' | 'Machine' | 'Cable' | 'Bodyweight';

// ==========================================================================
// BLOCK 2: DTO Interface Mapping
// ==========================================================================
// Maps exactly to CatalogExerciseDTO.java
export interface CatalogExercise {
    readonly id: string;
    readonly name: string;
    readonly muscleGroup: MuscleGroup;
    readonly equipment: EquipmentType;
    readonly defaultSets: number;
    readonly defaultReps: number;
}