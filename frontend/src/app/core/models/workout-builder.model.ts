export type WorkoutStartMode = 'empty' | 'routine';

export interface BuilderExerciseDraft {
    uid: string;
    name: string;
    sets: number;
    reps: number;
    weight: number;
}
