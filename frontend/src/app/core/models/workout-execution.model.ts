export interface ExecutionSetRow {
    setNumber: number;
    ghostWeight: number;
    ghostReps: number;
    actualWeight: number | null;
    actualReps: number | null;
    completed: boolean;
}

export interface ExecutionExerciseBlock {
    id: string;
    name: string;
    targetSets: number;
    targetReps: number;
    targetWeight: number;
    exerciseOrder: number;
    sets: ExecutionSetRow[];
}