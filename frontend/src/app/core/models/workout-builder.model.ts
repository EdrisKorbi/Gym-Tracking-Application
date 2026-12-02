export type WorkoutCreationMode = 'routine' | 'adhoc' | 'offscript';

export interface BuilderExerciseDraft {
    uid: string;
    name: string;
    sets: number;
    reps: number;
    weight: number;
}

export interface RoutineBlueprintPreset {
    id: string;
    routineId: string;
    phaseId: string;
    name: string;
    focus: string;
    exercises: Omit<BuilderExerciseDraft, 'uid'>[];
}